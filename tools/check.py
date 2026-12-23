"""Verify exact public file inventory and staged paths."""
from pathlib import Path
import subprocess, re, sys
from catalog import read,check,validate,digest,REPO,STATIC,CMAPS

# pdfjs-dist 5.7.284 contains literal file:// URL handling. Pin exact upstream bytes.
PDFJS={'assets/pdfjs/LICENSE': '0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594', 'assets/pdfjs/pdf.min.mjs': 'b0fc97331dc1fc03c4a381ebdd88f751a4d12de4ec97fa1faf18bb37721a4b5b', 'assets/pdfjs/pdf.worker.min.mjs': '52fadd5b81b6abd1eb665bab0c3749a8ad6a293fcb6ee9d9e0309f29d4f82619'}

def verify(root):
    expected=set(STATIC)|{'data/catalog.json'}
    rows=read(root/'data/catalog.json')
    seen=set()
    for row in rows:
        uid=row['id']
        check(uid not in seen and re.fullmatch(r'b\d{6}',uid),'编号异常')
        seen.add(uid)
        check(set(row)<=set('id zh en author role translator credit parallel titleType field topic kind fmt identifier cover sourceUrl downloadUrl downloadName sha256 bytes'.split()),'非公开字段')
        for key in ('role','translator','credit','parallel','titleType'):
            if key in row:
                value=row[key]
                check(isinstance(value,str) and 0<len(value)<=500 and not re.search(r'[@\\<>]|https?://',value),'书目附注异常')
        if 'sourceUrl' in row:
            check(re.fullmatch(r'https://arxiv\.org/abs/(?:\d{4}\.\d{4,5}|(?:hep-th|math|alg-geom)/\d{7})(v\d+)?',row['sourceUrl']),'来源异常')
        if 'cover' in row:
            check(row['cover']==f'assets/covers/{uid}.webp','图片位置异常')
            expected.add(row['cover'])
            raw=(root/row['cover']).read_bytes()
            check(raw[8:12]==b'WEBP' and not any(x in raw for x in (b'EXIF',b'XMP ')),'封面异常')
        if row.get('downloadUrl','').startswith('https:'):
            check(re.fullmatch(r'b1\d{5}',uid) and row['downloadUrl']=='https://cangshushi-api.cangshushi.workers.dev/download/'+uid,'云端地址异常')
            check(row['fmt'] in 'PDF TXT MD TEX DOCX EPUB DJVU HTML ZIP'.split() and row['bytes']>0 and re.fullmatch(r'[a-f0-9]{64}',row['sha256']),'云端文件异常')
            check(row['downloadName']==uid+'.'+row['fmt'].lower(),'文件名异常')
        elif 'downloadUrl' in row:
            name=f"{uid}-{row['sha256'][:12]}.{row['fmt'].lower()}"
            check(row['downloadUrl']=='files/'+name and row['downloadName']==name,'下载名异常')
            expected.add(row['downloadUrl'])
            data=(root/row['downloadUrl']).read_bytes()
            validate(data,row['fmt'])
            check(len(data)==row['bytes'] and digest(data)==row['sha256'],'下载摘要异常')
    check({p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file()}==expected,'发布目录文件不一致')
    check(digest(b''.join(Path(name).name.encode()+bytes.fromhex(digest((root/name).read_bytes()))
                          for name in CMAPS))=='b28108b72a98aa66e06e19a0f3612e6521946f67602f512c2998589b1f78815e','PDF.js CMap 资源异常')
    for name in expected:
        p=root/name
        check(p.resolve().is_relative_to(root.resolve()) and not p.is_symlink(),'非法链接')
        data=p.read_bytes()
        if name in PDFJS:
            check(digest(data)==PDFJS[name],name)
            continue
        check(not any(token in data for token in (b'PRIVATE_MARK',b'file://',b'-----BEGIN PRIVATE KEY')),name)
    return {'docs/'+f for f in expected}

if __name__=='__main__':
    allowed=verify(Path(sys.argv[1]) if len(sys.argv)>1 else REPO/'docs')
    if len(sys.argv)==1:
        allowed.update('README.md .gitignore .gitattributes .github/workflows/check.yml tools/catalog.py tools/demo.py tools/check.py tools/preview.py tests/test_catalog.py tests/browser.py tests/search.cjs guides/review.example.json guides/acceptance.md worker/index.mjs worker/wrangler.toml tests/worker.mjs tests/reader.py guides/cloud.md'.split())
        files=subprocess.check_output(['git','ls-files','-z'],cwd=REPO).decode().split('\0')
        for path in filter(None,files):
            check(path in allowed,'提交内容超出清单 '+path)
        check(subprocess.call(['git','diff','--quiet','--'],cwd=REPO)==0,'索引与工作区不符')
    print('检查通过')
