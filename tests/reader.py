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
        p.goto(url+'#book=b000001')
        p.click('.read')
        p.wait_for_selector('canvas')
        assert p.text_content('#total')=='4'
        assert not live or 'R2' in p.text_content('#source'),p.text_content('#source')
        p.click('#next')
        p.wait_for_function("document.querySelector('#num').value==='2'")
        for w in (360,390,768,1440):
            p.set_viewport_size({'width':w,'height':850})
            p.wait_for_timeout(350)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert p.evaluate('document.querySelector("main").scrollWidth<=innerWidth')
            if engine==pw.chromium and w in (360,1440):
                p.screenshot(path=out/f'reader{w}.png')
        p.click('#find')
        p.fill('#term','天极')
        p.press('#term','Enter')
        p.wait_for_function("document.querySelector('#num').value==='3'")
        p.reload()
        p.wait_for_selector('canvas')
        assert p.input_value('#num')=='3'
        p.click('#index')
        p.locator('dialog section button').nth(3).click()
        p.wait_for_function("document.querySelector('#num').value==='4'")
        p.click('#plus')
        p.click('#dark')
        assert p.get_attribute('#dark','aria-pressed')=='true'
        with p.expect_download() as event:
            p.click('#save')
        assert hashlib.sha256(event.value.path().read_bytes()).hexdigest()==rows[0]['sha256']
        p.click('#back')
        p.wait_for_selector('#details[open]')
        for i in [1,2]:
            p.goto(url+'reader.html#'+rows[i]['id'])
            p.wait_for_selector('canvas' if i==1 else 'article')
            if live:assert 'R2' in p.text_content('#source')
        assert '潮汐手记' in p.text_content('article')
        assert not errors,errors
        if live:
            p.route('https://*.workers.dev/**',lambda route:route.abort())
            p.goto(url+'reader.html#b000001')
            p.wait_for_selector('canvas')
            assert '备用' in p.text_content('#source')
        print(engine.name,'reader OK',flush=True)
        b.close()
if not live:http.shutdown()
