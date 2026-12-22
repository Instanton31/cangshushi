"""Exercise local reader or check actual remote sources with --live."""
from pathlib import Path
import hashlib, json, sys, threading, os
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from tools.preview import server,ROOT
from playwright.sync_api import sync_playwright
out=ROOT.parent.parent/'cangshushi-preview'
out.mkdir(exist_ok=True)
live='--live' in sys.argv
if live:
    url='https://instanton31.github.io/cangshushi/'
else:
    http=server(0)
    threading.Thread(target=http.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{http.server_port}/cangshushi/'
rows=json.loads((ROOT/'data/catalog.json').read_text(encoding='utf8'))
with sync_playwright() as pw:
    for engine in ([pw.chromium] if live else [pw.chromium,pw.firefox,pw.webkit]):
        opts={}
        if live and os.getenv('HTTPS_PROXY'):
            opts['proxy']={'server':os.environ['HTTPS_PROXY']}
        b=engine.launch(**opts)
        p=b.new_page(viewport={'width':390,'height':844})
        p.set_default_timeout(30000 if live else 7500)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:print(m.text[:160]) if m.type=='error' else None)
        if not live:
            p.goto(url+'reader.html#b000001')
            p.wait_for_selector('#notice')
            p.wait_for_function("document.querySelector('#notice').textContent.includes('暂时没有')")
        else:
            p.goto(url+'#book=b100591')
            p.click('.read')
            p.wait_for_selector('canvas')
            assert 'R2' in p.text_content('#source')
            with p.expect_download() as event:
                p.click('#save')
            r=next(row for row in rows if row['id']=='b100591')
            assert hashlib.sha256(event.value.path().read_bytes()).hexdigest()==r['sha256']
            p.goto(url+'reader.html#b100269')
            p.wait_for_selector('article')
            assert len(p.text_content('article'))>100
        assert not errors,errors
        print(engine.name,'reader OK',flush=True)
        b.close()
if not live:http.shutdown()
