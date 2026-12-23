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
        def order():
            return p.locator('.item').evaluate_all('items=>items.map(b=>b.dataset.id)')
        def covers():
            return p.locator('#fan img').evaluate_all('items=>items.map(b=>b.src)')
        first,featured=order(),covers()
        assert len(set(featured))==3
        p.click('#pages button:last-child')
        assert set(first).isdisjoint(order())
        p.click('#pages button:first-child')
        assert first==order() and featured==covers()
        p.select_option('#sort','shelf')
        assert order()==[r['id'] for r in rows[:24]]
        p.select_option('#sort','random')
        assert order()==first
        p.reload()
        p.wait_for_selector('.item')
        assert order()!=first and covers()!=featured
        for width in (1440,768,390,360):
            p.set_viewport_size({'width':width,'height':850})
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            if engine==pw.chromium and width in (1440,360):
                p.evaluate('document.activeElement.blur();window.scrollTo(0,0)'); p.mouse.move(0,0); p.wait_for_timeout(200)
                p.screenshot(path=f'../view{width}.png')
            p.locator('.item').first.focus()
            p.keyboard.press('Enter')
            p.wait_for_selector('dialog[open]')
            assert p.evaluate('details.scrollWidth<=details.clientWidth')
            p.keyboard.press('Escape')
            p.wait_for_selector('dialog',state='hidden')
            assert p.evaluate('document.activeElement.matches(".item")')
        for q,expected in [('Kritik der reinen Vernunft',3),('Norman Kemp Smith',1),('Critique of Pure Reason',2),('b100231',1)]:
            p.fill('#query',q)
            assert p.locator('.item').count()==expected
        p.locator('.item').first.click()
        assert '待核实' in p.inner_text('#facts')
        p.keyboard.press('Escape')
        p.wait_for_selector('dialog',state='hidden')
        p.fill('#query','')
        p.click('#pages button:last-child')
        assert p.locator('.item').count()==24
        p.keyboard.press('/')
        p.fill('#query','微分几何')
        p.locator('.item').first.click()
        p.go_back()
        p.wait_for_selector('dialog',state='hidden')
        assert p.input_value('#query')=='微分几何'
        p.fill('#query','')
        assert p.locator('#subjects button:visible').count()==6
        assert not p.locator('#kinds,#field,#topic').count()
        p.click('#subjects [data-field="物理学"]')
        p.click('#levels [data-topic="四大力学"]')
        child='#levels [data-topic="四大力学 / 电磁学"]'
        p.click(child)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if engine==pw.chromium:
            p.locator('#browse').screenshot(path='../physics-mobile.png')
        p.go_back()
        p.wait_for_selector(child+'[aria-pressed=false]')
        p.click(child)
        assert p.locator('.item').count()==3
        p.reload()
        p.wait_for_selector(child+'[aria-pressed=true]')
        p.click('#allFields')
        assert not p.locator('#levels button').count()
        p.check('#available')
        assert p.locator('.item').count()==24
        p.click('#toggle')
        p.get_by_text('物理学 · 203',exact=True).click()
        p.get_by_text('四大力学 · 31',exact=True).click()
        p.get_by_text('电磁学 · 3',exact=True).click()
        assert p.locator(child).get_attribute('aria-pressed')=='true'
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
            sample=[rows[i%len(rows)] for i in range(n)]
            p.route('**/catalog.json',lambda route:route.fulfill(json=sample))
            p.goto(url)
            p.reload()
            p.wait_for_function("document.querySelector('#summary').textContent.startsWith('"+str(n)+" 条')")
            assert p.locator('.item').count()==min(n,24)
            assert p.locator('#fan img').count()==min(3,sum('cover' in r for r in sample))
            assert p.locator('#pages button').count()==(2 if n>24 else 0)
            p.unroute('**/catalog.json')
        assert not errors,errors
        print(engine.name,'OK',flush=True)
        browser.close()
http.shutdown()
