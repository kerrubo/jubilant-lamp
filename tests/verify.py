import re
from playwright.sync_api import sync_playwright
U='http://localhost:8773/'; R=[]
def ok(n,c,x=''): R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c or not x else '  -> '+str(x)))
with sync_playwright() as p:
    b=p.chromium.launch()
    def page(w,h=900):
        ctx=b.new_context(viewport={'width':w,'height':h}); pg=ctx.new_page(); log=[]
        pg.on('pageerror',lambda e:log.append('pageerror: '+str(e)))
        pg.on('console',lambda m: log.append(m.type+': '+m.text) if m.type in ('error','warning') else None)
        pg.on('requestfailed',lambda r: log.append('failed: '+r.url))
        pg.on('response',lambda r: log.append(f'{r.status}: {r.url}') if r.status>=400 else None)
        return pg,log
    # 1. sector boxes
    for w in (375,1280):
        pg,log=page(w); pg.goto(U+'index.html'); pg.wait_for_selector('#chips a'); pg.wait_for_timeout(500)
        boxes=pg.evaluate("""[...document.querySelectorAll('#chips a')].map(a=>{const r=a.getBoundingClientRect();
          return {t:a.firstChild.textContent, over:[...a.querySelectorAll('*')].concat([a]).some(e=>{const q=e.getBoundingClientRect();return q.right>r.right+0.5||q.left<r.left-0.5}),
            sw:a.scrollWidth, cw:a.clientWidth, right:r.right}})""")
        ok(f'1 [{w}px] 7 sector boxes shown', len(boxes)==7, len(boxes))
        ok(f'1 [{w}px] no text spills outside its box', not any(x['over'] or x['sw']>x['cw'] for x in boxes), [x['t'] for x in boxes if x['over'] or x['sw']>x['cw']])
        ok(f'1 [{w}px] boxes fit the screen', max(x['right'] for x in boxes)<=w and pg.evaluate('document.documentElement.scrollWidth')<=w)
        # count sits directly under the name, left-aligned
        al=pg.evaluate("""[...document.querySelectorAll('#chips a')].every(a=>{const s=a.querySelector('span').getBoundingClientRect(),r=a.getBoundingClientRect();return Math.abs(s.left-r.left-18)<2})""")
        ok(f'1 [{w}px] indicator counts left-aligned under names', al)
        pg.locator('.sect').screenshot(path=f'/tmp/v-sect-{w}.png')
        ok(f'1 [{w}px] no console errors', not log, log[:3])
    # 2. outcome levels
    pg,log=page(1280); pg.goto(U+'generator.html'); pg.wait_for_timeout(1500)
    pg.click('#pnew') if False else None
    ok('2 starts on "Outcomes only"', pg.evaluate("document.querySelector('input[name=olv-r]:checked').value")=='one' and not pg.is_visible('#ltobox'))
    pg.click('text=Long-term and short-term outcomes'); pg.wait_for_timeout(400)
    ok('2 choosing two levels shows the long-term outcomes box', pg.is_visible('#ltobox'))
    pg.fill('#ltos textarea >> nth=0','Communities resolve conflicts peacefully')
    pg.click('#addlto'); pg.fill('#ltos textarea >> nth=1','Women and youth shape local peace decisions'); pg.wait_for_timeout(300)
    ocid=pg.locator('[data-oc]:has(select[data-f="lto"])').nth(0).get_attribute('data-oc')
    sel=pg.locator(f'[data-oc="{ocid}"] select[data-f="lto"]')
    opts=sel.evaluate("s=>[...s.options].map(o=>[o.value,o.text])")
    ok('2 short-term outcome has "Contributes to" list with both long-term outcomes', len([o for o in opts if o[0]])>=2, opts)
    target=[o for o in opts if 'Women and youth' in o[1]][0][0]
    sel.select_option(target); pg.wait_for_timeout(1200)
    ok('2 matrix shows the second long-term outcome and links under it', 'Women and youth shape local peace decisions' in pg.inner_text('#mx'))
    num=pg.evaluate("[...document.querySelectorAll('#mx td.lv')].map(t=>t.innerText).filter(t=>/^Intermediate|^Short/.test(t))")
    ok('2 linked short-term outcome renumbered as 2.1', any('2.1' in t for t in num), num)
    pg.wait_for_timeout(1000); pg.reload(); pg.wait_for_timeout(1800)
    ok('2 after reload: two-level choice kept', pg.evaluate("document.querySelector('input[name=olv-r]:checked').value")=='two' and pg.is_visible('#ltobox'))
    ok('2 after reload: long-term outcomes kept', pg.locator('#ltos textarea').nth(1).input_value()=='Women and youth shape local peace decisions')
    ok('2 after reload: link kept', pg.locator(f'[data-oc="{ocid}"] select[data-f="lto"]').input_value()==target)
    pg.click('text=Outcomes only'); pg.wait_for_timeout(1200)
    ok('2 back to "Outcomes only" hides long-term box', not pg.is_visible('#ltobox') and 'Women and youth' not in pg.inner_text('#mx'))
    pg.reload(); pg.wait_for_timeout(1800)
    ok('2 after reload: "Outcomes only" kept', pg.evaluate("document.querySelector('input[name=olv-r]:checked').value")=='one')
    pg.click('text=Long-term and short-term outcomes'); pg.wait_for_timeout(600)
    ok('2 switching back restores the long-term outcomes and link', pg.locator('#ltos textarea').nth(1).input_value()=='Women and youth shape local peace decisions' and pg.locator(f'[data-oc="{ocid}"] select[data-f="lto"]').input_value()==target)
    ok('2 no console errors', not log, log[:3])
    # 3. footer links
    PH=re.compile(r'yourdomain|example\.com|lorem|TODO|TBD|XXX|\[your|placeholder',re.I)
    for w in (375,1280):
        pg,log=page(w); pg.goto(U+'index.html'); pg.wait_for_timeout(600)
        links=pg.evaluate("[...document.querySelectorAll('footer a')].map(a=>[a.textContent,a.getAttribute('href')])")
        for name in ('Privacy','Terms','Refunds'):
            href=[h for t,h in links if t==name]
            ok(f'3 [{w}px] footer has {name} link', bool(href), links)
            if not href: continue
            log.clear(); pg.click(f'footer a:text-is("{name}")'); pg.wait_for_load_state('load'); pg.wait_for_timeout(500)
            body=pg.inner_text('body')
            ok(f'3 [{w}px] {name} -> {href[0]} loads (h1: {pg.inner_text("h1")})', pg.url.endswith(href[0]) and len(body)>1500)
            ok(f'3 [{w}px] {name}: zero console errors', not log, log[:3])
            ph=sorted(set(m.group(0) for m in PH.finditer(pg.content())))
            ok(f'3 [{w}px] {name}: no placeholder text', not ph, ph)
            ok(f'3 [{w}px] {name}: fits the screen', pg.evaluate('document.documentElement.scrollWidth')<=w)
            pg.goto(U+'index.html'); pg.wait_for_timeout(400)
    b.close()
print(f'\n{sum(R)}/{len(R)} passed')
