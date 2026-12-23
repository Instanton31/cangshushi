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
            # Simulate a mobile engine missing newer Map methods in both contexts.
            if engine.name=='chromium':
                missing='delete Map.prototype.getOrInsertComputed;delete Map.prototype.getOrInsert;'
                p.add_init_script(missing)
                p.route('**/pdfjs/pdf.worker.min.mjs*',lambda route:route.fulfill(
                    body=missing+(ROOT/'assets/pdfjs/pdf.worker.min.mjs').read_text('utf8'),
                    content_type='text/javascript'))
            p.goto(url+'reader.html#b000001')
            p.wait_for_selector('#notice')
            p.wait_for_function("document.querySelector('#notice').textContent.includes('暂时没有')")
            from pypdf import PdfWriter
            from io import BytesIO
            for chapters in (True,False):
                doc=PdfWriter()
                for _ in range(43):
                    doc.add_blank_page(width=612,height=1100)
                if chapters:
                    parent=doc.add_outline_item('基础',0)
                    doc.add_outline_item('第二章',41,parent=parent)
                data=BytesIO()
                doc.write(data)
                p.route('**/read/b100174',lambda route:route.fulfill(
                    body=data.getvalue(),content_type='application/pdf',
                    headers={'Access-Control-Allow-Origin':'*'}))
                primary='https://books.instanton31.online/read/b100174'
                if not chapters:
                    p.route(primary,lambda route:route.abort())
                p.goto(url+'reader.html#b100174')
                p.wait_for_selector('.leaf .textLayer')
                assert not p.is_visible('#notice button')
                assert p.input_value('#layout')=='scroll'
                host='books.instanton31.online' if chapters else 'cangshushi-api.cangshushi.workers.dev'
                assert p.get_attribute('#save','href')=='https://'+host+'/download/b100174'
                if not chapters:
                    assert '备用' in p.inner_text('#source')
                    p.unroute(primary)
                p.click('#index')
                if chapters:
                    p.get_by_text('第二章',exact=True).click()
                else:
                    p.locator('summary').last.click()
                    p.get_by_text('第 42 页',exact=True).click()
                p.wait_for_function('document.querySelector("#track").value===42')
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
                if chapters:
                    p.evaluate('document.querySelector("main").scrollBy(0,150)')
                    probe='''() => {
                      const leaf=document.querySelector('[data-page="42"]').getBoundingClientRect()
                      return [(420-leaf.top)/leaf.height,(180-leaf.left)/leaf.width,
                              document.querySelector('nav').offsetHeight,innerWidth]
                    }'''
                    before=p.evaluate(probe)
                    assert p.evaluate('''() => !document.elementFromPoint(180,420).dispatchEvent(
                        new WheelEvent('wheel',{ctrlKey:true,deltaY:-100,bubbles:true,
                                                cancelable:true,clientX:180,clientY:420}))''')
                    p.wait_for_function("document.querySelector('#fit').textContent==='110%'")
                    p.wait_for_function('''!document.querySelector('[data-page="42"] .surface').style.transform''')
                    after=p.evaluate(probe)
                    assert before[2:]==after[2:] and max(abs(a-b) for a,b in zip(before,after))<.005,(before,after)
                    p.evaluate('''() => {
                      for(const deltaY of [-100,-100,-100,100,100])
                        document.querySelector('main').dispatchEvent(new WheelEvent('wheel',
                          {ctrlKey:true,deltaY,bubbles:true,cancelable:true,clientX:180,clientY:420}))
                    }''')
                    p.wait_for_function('''document.querySelector('#fit').textContent==='120%' &&
                        !document.querySelector('[data-page="42"] .surface').style.transform''')
                    p.keyboard.press('0')
                    if engine.name=='chromium' and p.is_visible('#full'):
                        p.click('#full')
                        p.wait_for_function("document.fullscreenElement && document.querySelector('main').clientHeight===innerHeight")
                        p.mouse.move(160,2)
                        p.wait_for_function("document.querySelector('nav').getBoundingClientRect().top>=0")
                        p.mouse.move(160,460)
                        p.wait_for_function("document.querySelector('nav').getBoundingClientRect().bottom<=0")
                        p.keyboard.press('f')
                        p.wait_for_function("!document.fullscreenElement")
                p.click('#plus')
                p.wait_for_function('document.querySelector("#fit").textContent==="120%"')
                p.select_option('#layout','scroll')
                p.wait_for_selector('.scroll canvas')
                assert p.locator('.scroll canvas').count()<12
                p.select_option('#layout','pair')
                p.wait_for_selector('.pair .leaf:nth-child(2) canvas')
                p.once('dialog',lambda d:d.accept('本地测试'))
                p.click('#mark')
                assert '本地测试' in p.inner_text('dialog')
                p.click('#close')
                p.goto(url)
                p.wait_for_selector('#resume a')
                assert '42' in p.inner_text('#resume')
                p.unroute('**/read/b100174')
                p.evaluate('localStorage.clear()')
        else:
            p.goto(url+'#book=b100541')
            p.click('.read')
            p.wait_for_selector('canvas')
            assert 'R2' in p.text_content('#source')
            with p.expect_download() as event:
                p.click('#save')
            r=next(row for row in rows if row['id']=='b100541')
            assert hashlib.sha256(event.value.path().read_bytes()).hexdigest()==r['sha256']
            p.goto(url+'reader.html#b100522')
            p.wait_for_selector('canvas')
            assert 'R2' in p.text_content('#source')
        assert not errors,errors
        print(engine.name,'reader OK',flush=True)
        b.close()
if not live:http.shutdown()
