from pathlib import Path
import hashlib, json, sys, threading
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from tools.preview import server,ROOT
from playwright.sync_api import sync_playwright
http=server(0)
threading.Thread(target=http.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{http.server_port}/cangshushi/'
rows=json.loads((ROOT/'data/catalog.json').read_text(encoding='utf8'))
with sync_playwright() as pw:
    for engine in [pw.chromium,pw.firefox,pw.webkit]:
        browser=engine.launch()
        p=browser.new_page()
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(4000)
        p.goto(url)
        p.wait_for_selector('.item')
        assert p.locator('.item').count()==24
        for width in (1440,768,390,360):
            p.set_viewport_size({'width':width,'height':850})
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            if engine==pw.chromium and width in (1440,360):
                p.evaluate('document.activeElement.blur()'); p.mouse.move(0,0); p.wait_for_timeout(200)
                p.screenshot(path=f'../view{width}.png')
            p.locator('.item').first.focus()
            p.keyboard.press('Enter')
            p.wait_for_selector('dialog[open]')
            assert p.evaluate('details.scrollWidth<=details.clientWidth')
            p.keyboard.press('Escape')
            p.wait_for_selector('dialog',state='hidden')
            assert p.evaluate('document.activeElement.matches(".item")')
        p.click('#pages button:last-child')
        assert p.locator('.item').count()==6
        p.keyboard.press('/')
        p.keyboard.type('emile')
        p.locator('.item').first.click()
        p.go_back()
        p.wait_for_selector('dialog',state='hidden')
        assert p.input_value('#query')=='emile'
        p.fill('#query','')
        p.click('#mobile')
        p.check('#available')
        assert p.locator('.item').count()==3
        for i in range(3):
            p.locator('.item').nth(i).click()
            with p.expect_download() as event:
                p.click('#openFile')
            f=event.value
            data=f.path().read_bytes()
            assert f.suggested_filename==rows[i]['downloadName']
            assert len(data)==rows[i]['bytes'] and hashlib.sha256(data).hexdigest()==rows[i]['sha256']
            p.click('#close')
            p.wait_for_selector('dialog',state='hidden')
        p.click('#toggle')
        p.locator('summary').first.click()
        p.locator('#tree p button').nth(1).click()
        assert p.input_value('#topic')
        p.click('#list')
        assert p.locator('.cards.rows').count()==1
        p.fill('#query','PRIVATE_MARK')
        p.click('#reset')
        assert p.locator('.item').count()==24
        p.goto(url+'#book=wrong')
        p.wait_for_selector('dialog[open]')
        assert '不存在' in p.text_content('#detailTitle')
        p.keyboard.press('Escape')
        p.wait_for_selector('dialog',state='hidden')
        p.route('**/catalog.json',lambda route:route.abort())
        p.reload()
        p.wait_for_selector('#summary button')
        p.unroute('**/catalog.json')
        p.click('#summary button')
        p.wait_for_selector('.item')
        for n in (0,1,2,24,25,30,700):
            sample=[dict(rows[i%30],id=f'b{i+1:06}') for i in range(n)]
            p.route('**/catalog.json',lambda route:route.fulfill(json=sample))
            p.goto(url)
            p.reload()
            p.wait_for_function("document.querySelector('#summary').textContent.startsWith('"+str(n)+" 条')")
            assert p.locator('.item').count()==min(n,24)
            assert p.locator('#fan img').count()==min(n,3)
            assert p.locator('#pages button').count()==(2 if n>24 else 0)
            p.unroute('**/catalog.json')
        assert not errors,errors
        print(engine.name,'OK',flush=True)
        browser.close()
http.shutdown()
