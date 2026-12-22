"""Build a fresh fictional collection outside the published tree."""
from pathlib import Path
import json, hashlib, math, sys
from PIL import Image, ImageDraw, ImageFont

books="""星轨与时间|Orbits and Time|天文学|天体力学
山川的褶皱|Folded Landscapes|地理学|地貌
潮汐手记|A Tidal Journal|海洋学|潮汐
曲面之上|Beyond Surfaces|数学|几何
林间物候|Forest Seasons|生态学|森林
微光的尺度|Measures of Light|物理学|光学
群星的距离|Stellar Distances|天文学|测距
墨色地图|Maps in Ink|地理学|制图
波与岸|Waves and Shores|海洋学|潮汐
对称的语言|Words of Symmetry|数学|代数
种子旅行记|Travelling Seeds|生态学|植物
薄膜里的彩虹|Thin Film Rainbows|物理学|光学
旧港测绘史|Surveying Old Ports|历史学|城市史
雨巷的结构|Lanes in Rain|建筑学|街区
纸上留白|Space on Paper|艺术学|版式
回声的语法|Grammar of Echoes|语言学|语音
诗与灯塔|Poems and Beacons|文学|诗歌
递归花园|Recursive Gardens|计算机科学|算法
双星的舞步|Binary Stars in Motion|天文学|天体力学
河谷写生|Valley Sketches|艺术学|绘画
木桥图录|Timber Bridges|建筑学|结构
北湾沿岸聚落的季节性迁移与口述史料整理方法研究|Seasonal Migration and Oral Histories of Northern Bay Communities|历史学|口述史
声音的边界|Edges of Sound|语言学|语音
航海札记|Notes at Sea|文学|散文
路径与树|Paths and Trees|计算机科学|算法
光栅习题|Grating Problems|物理学|光学
弧线练习册|Exercises on Arcs|数学|几何
远洋观测录|Offshore Observations|海洋学|洋流
落叶样方|Leaf Plots|生态学|森林
手绘等高线|Drawing Contours|地理学|制图"""
palette=['122940 f3d392 7aafbd','c25839 ffe4b4 702f24','f0e2c2 174c57 398e93','234e46 f2daac 81aea0','e5c887 263e2b 62774c','393346 f6dbb7 d87b60']
def paint(i,title,en,author):
    bg,ink,mid=['#'+s for s in palette[(i-1)%6].split()]
    im=Image.new('RGB',(480,700),bg)
    d=ImageDraw.Draw(im)
    def label(x,y,t,size,font='simsun.ttc'):
        d.text((x,y),t,ink,ImageFont.truetype('C:/Windows/Fonts/'+font,size))
    label(42,35,'FIELD  NOTES     /     %02d'%i,17,'georgia.ttf')
    d.line((42,78,438,78),ink,2)
    label(39,102,title,min(66,398//len(title)))
    label(42,191,en,24,'georgia.ttf')
    if i%3==1:
        for n in range(14):
            a=n*.19+i
            pts=[]
            for j in range(201):
                u,v=182*math.cos(j*math.pi/100),72*math.sin(j*math.pi/100)
                pts.append((240+u*math.cos(a)-v*math.sin(a),435+u*math.sin(a)+v*math.cos(a)))
            d.line(pts,mid if n%3 else ink,2)
        d.ellipse((215,410,265,460),ink)
        d.ellipse((357,302,376,321),ink)
    else:
        d.ellipse((260,270,390,400),ink)
        for n in range(38):
            pts=[(x,405+6*n+42*math.sin(x/78+i+n/8)+12*math.cos(x/33+n/12)) for x in range(480)]
            d.polygon(pts+[(480,700),(0,700)],bg)
            d.line(pts,ink if n%5==0 else mid,3)
    d.rectangle((0,631,480,700),bg)
    label(42,649,author,20)
    d.line((12,0,12,700),mid,3)
    return im

def build(root):
    for sub in ['files','assets/covers','data']:
        (root/sub).mkdir(parents=True)
    rows=[]
    for i,line in enumerate(books.splitlines(),1):
        zh,en,field,topic=line.split('|')
        author=['陆星澄','林屿川','沈听澜','Émile Rive','许枝南','顾遥森','陈知野'][(i-1)%7]
        kind=['书籍与教材','论文','讲义与笔记','习题与解答','资料汇编'][sum(i>x for x in (12,18,25,27))]
        fmt='TXT' if i in (3,16,24) else 'EPUB' if i in (8,10,17) else 'PDF'
        uid=f'b{i:06}'
        r=dict(id=uid,zh=zh,en=en,author=author,field=field,topic=topic,kind=kind,fmt=fmt,identifier=f'DEMO-{i:03}')
        if i not in (9,15,22,29):
            im=paint(i,zh,en,author)
            r['cover']=f'assets/covers/{uid}.webp'
            im.save(root/r['cover'],quality=91)
        if i<=3:
            if i==3:
                data='潮汐手记 · 虚构样章\n\n清晨五点，潮水越过第三道石阶。等雾散去，石缝里留下了一小片海。'.encode()
            else:
                from io import BytesIO
                buf=BytesIO()
                im.save(buf,'PDF',title=en,resolution=96)
                data=buf.getvalue()
            sha=hashlib.sha256(data).hexdigest()
            name=f'{uid}-{sha[:12]}.{fmt.lower()}'
            r.update(sha256=sha,bytes=len(data),downloadName=name,downloadUrl='files/'+name)
            (root/r['downloadUrl']).write_bytes(data)
        rows.append(r)
    (root/'data/catalog.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf8')

if __name__=='__main__':
    build(Path(sys.argv[1]))
