# Founder's offer switch and "all downloads are Pro", in the browser.
import os, json, re, urllib.request as u
from playwright.sync_api import sync_playwright
U='http://localhost:8773/'; R=[]
def ok(n,c,x=''): R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c or x=='' else '  -> '+str(x)[:300]))
env=lambda **kw: u.urlopen(U+'__test/env?'+'&'.join(f'{k}={v}' for k,v in kw.items()))
def post(path, body):
    r=u.Request(U+path,data=json.dumps(body).encode(),headers={'content-type':'application/json'}); return json.load(u.urlopen(r))
def pro_key():
    ref=post('api/checkout',{'plan':'sprint','currency':'KES','method':'mpesa','email':'t@e.co'})['reference']
    return json.load(u.urlopen(U+'api/license?reference='+ref))['key']
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(accept_downloads=True); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    # free user: every download and copy asks for Pro
    pg.goto(U+'theory-of-change.html'); pg.wait_for_timeout(1500)
    for sel,word in [('#tocpng','diagrams'),('#tocsvgdl','diagrams'),('#cpys','statements')]:
        pg.click(sel); pg.wait_for_timeout(300)
        ok(f'D1 free user: {sel} opens the Pro window', pg.evaluate("document.querySelector('dialog.pro')?.open") and word in pg.inner_text('dialog.pro'))
        pg.click('dialog.pro [data-pro-act=close]')
    ok('D2 ToC page no longer promises free downloads', 'downloading the diagram as PNG or SVG are free' not in pg.content() and 'Free theory of change maker' not in pg.content())
    pg.goto(U+'generator.html'); pg.wait_for_timeout(1500)
    for sel in ['#dlw','#dlx','#dlp','#cpy','#tocpng']:
        if sel=='#tocpng': pg.click('#b-toc'); pg.wait_for_timeout(200)
        pg.click(sel); pg.wait_for_timeout(300)
        ok(f'D3 logframe page: {sel} needs Pro', pg.evaluate("document.querySelector('dialog.pro')?.open")); pg.click('dialog.pro [data-pro-act=close]')
    pg.click('#b-wp'); pg.click('[data-w=xlsx]'); pg.wait_for_timeout(300); ok('D4 work plan download needs Pro', pg.evaluate("document.querySelector('dialog.pro')?.open")); pg.click('dialog.pro [data-pro-act=close]')
    with pg.expect_download() as d: pg.click('#pexp')
    ok('D5 project backup (.json) stays free so users can always take their data', d.value.suggested_filename.endswith('.json'))
    ex=open(os.path.dirname(os.path.abspath(__file__))+'/../theory-of-change-example-wash.html').read() if os.path.exists(os.path.dirname(os.path.abspath(__file__))+'/../theory-of-change-example-wash.html') else ''
    ok('D6 example pages no longer offer a free diagram download', 'download=' not in ex)
    pg.evaluate(f"LFL.activate('{pro_key()}')"); pg.wait_for_timeout(400)
    pg.click('#b-toc'); pg.wait_for_timeout(200)
    with pg.expect_download() as d: pg.click('#tocpng')
    ok('D7 Pro user can download the diagram', d.value.suggested_filename.endswith('.png'))
    # launch offer active: places left shown
    pg.goto(U+'index.html'); pg.wait_for_timeout(1200)
    t=pg.inner_text('#pricing')
    ok('F1 pricing shows founder badge with places left', re.search(r'First 25 Buyers Only · \d+ of 25 places left', t) is not None, t[:200])
    ok('F2 launch prices shown with regular struck through', 'KSh 350' in t and 'KSh 800' in t and 'KSh 750' in t)
    # offer ended
    env(LAUNCH_OFFER='off')
    c2=b.new_context(); q=c2.new_page(); q.on('pageerror',lambda e:errs.append(str(e)))
    q.goto(U+'index.html'); q.wait_for_timeout(1500)
    t=q.inner_text('#pricing')
    ok('F3 after the offer: regular prices KSh 800 / $12 and KSh 1,800 / $22', all(x in t for x in ['KSh 800','$12','KSh 1,800','$22']) and 'KSh 350' not in t and 'KSh 750' not in t, t[:400])
    ok('F4 after the offer: badge says it has ended, no struck prices', 'launch offer has ended' in t and q.locator('#pricing s').count()==0)
    q.click('#probadge'); q.wait_for_timeout(1200)
    m=q.inner_text('dialog.pro')
    ok('F5 Pro window shows regular prices and the founder note', 'KSh 800' in m and 'KSh 1,800' in m and 'Founders keep their launch price' in m and 'First 25 Buyers Only' not in m, m[:300])
    env(LAUNCH_OFFER='')
    ok('F6 no page errors', not errs, errs[:3]); b.close()
print(f'\n{sum(R)}/{len(R)} passed')
