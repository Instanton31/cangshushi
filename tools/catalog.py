"""Offline catalog review. All private files live beside the external config."""
import hashlib, json, re, shutil, sys, tempfile, zipfile, io
from pathlib import Path

REPO=Path(__file__).resolve().parents[1]
STATIC=['site.webmanifest','assets/icon.svg','assets/icon-32.png','assets/apple-touch-icon.png',
        'assets/icon-192.png','assets/icon-512.png',
        'index.html','.nojekyll','assets/library.css','assets/library.js','assets/search.js',
        'reader.html','assets/reader.css','assets/reader.js','assets/pdfjs/LICENSE',
        'assets/pdfjs/pdf.min.mjs','assets/pdfjs/pdf.worker.min.mjs']
CMAPS=['assets/pdfjs/cmaps/'+p.name for p in sorted((REPO/'docs/assets/pdfjs/cmaps').iterdir(),key=lambda p:p.name)]
STATIC.extend(CMAPS)
KEYS='zh en author kind field topic fmt'.split()
MB=1024**2

def check(ok,msg):
    if not ok:
        raise ValueError(msg)

def read(p):
    return json.loads(p.read_text(encoding='utf-8-sig'))

def save(p,obj):
    tmp=p.with_suffix('.tmp')
    tmp.write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf8')
    tmp.replace(p)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def inside(root,name):
    p=(root/name).resolve()
    check(p.is_relative_to(root.resolve()),'路径越界')
    return p

def fingerprint(p):
    if p.is_file():
        with p.open('rb') as f:
            return hashlib.file_digest(f,'sha256').hexdigest()
    return ''

def validate(data,fmt):
    check(bool(data),'空文件')
    if fmt=='PDF':
        check(data.startswith(b'%PDF-') and data.rstrip().endswith(b'%%EOF'),'PDF 格式异常')
    elif fmt=='TXT':
        check('\0' not in data.decode('utf-8-sig'),'文本格式异常')
    elif fmt=='EPUB':
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            check(z.read('mimetype')==b'application/epub+zip','EPUB 格式异常')
    else:
        raise ValueError('不支持的下载格式')

def load_source(root):
    assets=inside(root,'馆藏网页资源')
    js=inside(assets,'catalog.js').read_text(encoding='utf-8-sig')
    prefix=re.match(r'\s*window\.catalog\s*=\s*',js)
    check(prefix,'第 1 行应为 window.catalog =')
    data,end=json.JSONDecoder().raw_decode(js,prefix.end())
    check(js[end:].strip() in ('',';'),'多余脚本，行 '+str(js.count('\n',0,end)+1))
    check(isinstance(data,list),'需要数组')
    return data,assets

def scan(root,old):
    source,assets=load_source(root)
    ids=[r['id'] for r in old]
    check(len(ids)==len(set(ids)) and all(re.fullmatch(r'b\d{6}',i) for i in ids),'编号重复或无效')
    next_id=max([int(i[1:]) for i in ids]+[0])+1
    records=[]
    paths=set()
    for row in source:
        name=row['path']
        path=inside(root,name)
        check(name and path not in paths,'重复或空路径，请核对')
        paths.add(path)
        sha=fingerprint(path)
        prev=next((o for o in old if o['path']==name),None)
        if not prev and sha:
            found=[o for o in old if o['sha']==sha and not inside(root,o['path']).is_file()]
            check(len(found)<=1,'摘要匹配不唯一，请核对原路径')
            if found:
                prev=found[0]
        if not prev:
            prev=dict(id=f'b{next_id:06}',public=False,cover=False,approved='',checked=False,
                      sourceUrl='',identifier='',link='none')
            next_id+=1
        meta={k:row.get(k) or '' for k in KEYS}
        check(all(type(v)==str for v in meta.values()) and meta['zh'],'题名或字段格式异常')
        meta['fmt']=meta['fmt'].upper()
        img=row.get('img') or ''
        photo=fingerprint(inside(assets,img)) if img else ''
        record=dict(prev,path=name,sha=sha,img=img,photo=photo,meta=meta)
        if prev.get('meta')!=meta or prev.get('photo')!=photo:
            record['checked']=False
        record.pop('absent',None)
        records.append(record)
    used={r['id'] for r in records}
    check(len(used)==len(records),'同一编号匹配多条，请核对')
    return records+[dict(o,absent=True) for o in old if o['id'] not in used],assets

def export(root,review,out,baseline):
    current,assets=scan(root,review)
    check(current==review,'数据已变化，请重新 scan 并核对')
    check(not out.exists(),'请使用新的候选目录')
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        stage=Path(tmp)
        for name in STATIC:
            target=stage/name
            target.parent.mkdir(exist_ok=True)
            shutil.copyfile(REPO/'docs'/name,target)
        for folder in ['data','files','assets/covers']:
            (stage/folder).mkdir()
        result=[]
        for row in current:
            uid=row['id']
            check(all(type(row[k])==bool for k in ('public','cover','checked')),uid+' 必须填写布尔值')
            check(row['link'] in ('none','local'),uid+' 链接类型不支持')
            if not row['public']:
                check(not (row['cover'] or row['link']!='none' or row['sourceUrl'] or row['approved']),uid+' 公开选择冲突')
                continue
            check(row['checked'] and not row.get('absent'),uid+' 未核对或已移除')
            r=dict(id=uid,**{k:row['meta'][k] for k in KEYS})
            if row['identifier']:
                check(re.fullmatch(r'[\w.:-]{1,60}',row['identifier']),uid+' 编号异常')
                r['identifier']=row['identifier']
            if row['sourceUrl']:
                check(re.fullmatch(r'https://arxiv\.org/abs/\d{4}\.\d{4,5}(v\d+)?',row['sourceUrl']),uid+' 来源不允许')
                r['sourceUrl']=row['sourceUrl']
            if row['cover'] and row['photo']:
                from PIL import Image, ImageOps
                raw=inside(assets,row['img']).read_bytes()
                check(digest(raw)==row['photo'],uid+' 封面变化')
                with Image.open(io.BytesIO(raw)) as im:
                    image=ImageOps.pad(im.convert('RGB'),(480,700),color='#eeeae1')
                    image.info.clear()
                    r['cover']='assets/covers/'+uid+'.webp'
                    image.save(stage/r['cover'],quality=88)
            if row['link']=='local':
                path=inside(root,row['path'])
                check(path.is_file() and row['approved']==row['sha'] and row['sha'],uid+' 缺失或摘要未批准')
                check(path.stat().st_size<=25*MB,uid+' 超过 25 MiB，字节数 '+str(path.stat().st_size))
                data=path.read_bytes()
                check(path.suffix.lower()=='.'+r['fmt'].lower() and digest(data)==row['approved'],uid+' 后缀或内容变化')
                validate(data,r['fmt'])
                name=uid+'-'+row['sha'][:12]+path.suffix.lower()
                r.update(downloadUrl='files/'+name,downloadName=name,sha256=row['sha'],bytes=len(data))
                (stage/r['downloadUrl']).write_bytes(data)
            result.append(r)
        html=stage/'index.html'
        html.write_text(html.read_text(encoding='utf8').replace(' · 虚构书目演示版',''),encoding='utf8')
        save(stage/'data/catalog.json',result)
        size=sum(p.stat().st_size for p in stage.rglob('*') if p.is_file())
        check(size<=300*MB,'站点超过 300 MiB，字节数 '+str(size))
        def manifest(folder):
            return {p.relative_to(folder).as_posix():fingerprint(p) for p in folder.rglob('*') if p.is_file()}
        old={r['id']:r for r in read(baseline/'data/catalog.json')}
        new={r['id']:r for r in result}
        files=manifest(stage)
        before=manifest(baseline)
        report=dict(added=sorted(new.keys()-old.keys()),removed=sorted(old.keys()-new.keys()),
                    changed=sorted(k for k in new.keys()&old.keys() if new[k]!=old[k] or
                                   files.get(new[k].get('cover'))!=before.get(old[k].get('cover'))),
                    downloads=[r['id'] for r in result if 'downloadUrl' in r],
                    covers=sum('cover' in r for r in result),bytes=size,files=files)
        stage.rename(out)
        return report

def main(command,config,*args):
    cfg=Path(config).resolve()
    home=cfg.parent
    root=Path(read(cfg)['root']).resolve(strict=True)
    check(not home.is_relative_to(REPO) and not home.is_relative_to(root),'审核目录必须独立')
    review=inside(home,'review.json')
    old=read(review) if review.exists() else []
    if command=='scan':
        records,_=scan(root,old)
        save(review,records)
        print('审核记录',len(records),'缺文件',sum(not r['sha'] for r in records))
    elif command=='build':
        check(review.exists() and len(args)==1 and re.fullmatch(r'[\w-]+',args[0]),'需要审核表和新版本名')
        target=inside(home,args[0])
        report_path=inside(home,args[0]+'.report.json')
        check(not target.exists() and not report_path.exists(),'版本已存在')
        report=export(root,old,target,REPO/'docs')
        save(report_path,report)
        print('候选目录已生成',report['bytes'],'bytes')
    else:
        raise ValueError('使用 scan 或 build')

if __name__=='__main__':
    main(*sys.argv[1:])
