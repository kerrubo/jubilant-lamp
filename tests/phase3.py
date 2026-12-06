import json, re, time
from playwright.sync_api import sync_playwright
U='http://localhost:8773/'
R=[]
def ok(n,c,x=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if x and not c else ''))
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1280,'height':900},accept_downloads=True)
    errs=[]; csp=[]; ext=[]
    ctx.on('request', lambda r: ext.append(r.url) if not r.url.startswith(U) and not r.url.startswith('data:') and not r.url.startswith('blob:') else None)
    def watch(pg):
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.on('console',lambda m: csp.append(m.text) if 'Content Security Policy' in m.text or 'Refused' in m.text else None)
        return pg
    pg=watch(ctx.new_page())
    pg.goto(U+'generator.html'); pg.wait_for_timeout(1500)
    ok('1 free: badge says Unlock Pro', pg.inner_text('#probadge')=='Unlock Pro')
    ok('2 free: not paid', pg.evaluate('LF.paid()')==False)
    pg.click('#dlw'); pg.wait_for_timeout(400)
    ok('3 Word download opens the Pro window instead', pg.evaluate("document.querySelector('dialog.pro').open") and 'Word, Excel and PDF' in pg.inner_text('dialog.pro'))
    ok('4 launch prices shown, struck-through regular prices, founder badge, team card', all(x in pg.inner_text('dialog.pro') for x in ['KSh 350','KSh 800','KSh 750','KSh 1,800','KSh 3,000',"First 25 Buyers Only",'Contact us for a team pack']), pg.inner_text('dialog.pro')[:400])
    pg.click('[data-pro-act=cur][data-cur=USD]'); ok('5 USD prices $5 and $9 (regular $12, $22), team $35', all(x in pg.inner_text('dialog.pro') for x in ['$5','$12','$9','$22','$35']))
    pg.click('[data-pro-act=cur][data-cur=KES]')
    pg.click('[data-pro-act=close]')
    # old spoof no longer works
    pg.evaluate("localStorage.setItem('lfk-plan','paid')"); pg.reload(); pg.wait_for_timeout(1200)
    ok('6 old localStorage flag does not unlock Pro', pg.evaluate('LF.paid()')==False)
    # forged key
    pg.click('#probadge'); pg.click('[data-pro-act=tab][data-tab=key]')
    pg.fill('#pro-key','LFK1.'+ 'eyJ2IjoxLCJyZWYiOiJ4IiwicGxhbiI6InBhc3MiLCJleHAiOjQxMDI0NDQ4MDB9' + '.AAAA'); pg.click('[data-pro-act=activate]'); pg.wait_for_timeout(600)
    ok('7 made-up key refused', 'not valid' in pg.inner_text('.pro-msg') and not pg.evaluate('LF.paid()'), pg.inner_text('.pro-msg'))
    pg.click('[data-pro-act=close]')
    # copy gated
    pg.click('#cpy'); pg.wait_for_timeout(300)
    ok('8 copy table gated', 'Copying the finished table' in pg.inner_text('dialog.pro')); pg.click('[data-pro-act=close]')
    # format gated
    pg.select_option('#fmt','eu'); pg.wait_for_timeout(300)
    ok('9 EU format gated and reverted', pg.input_value('#fmt')=='std' and 'EU, FCDO' in pg.inner_text('dialog.pro')); pg.click('[data-pro-act=close]')
    # project limit
    n0=pg.evaluate("document.querySelectorAll('#plist option').length")
    pg.click('#pnew'); pg.wait_for_timeout(400)
    ok('10 second project gated on free plan', 'one project' in pg.inner_text('dialog.pro') and pg.evaluate("document.querySelectorAll('#plist option').length")==n0)
    t0=pg.input_value('#title')
    pg.click('[data-pro-act=extra]'); pg.wait_for_timeout(500)
    ok('11 "use in current project" replaces with undo', pg.input_value('#title')!=t0 or pg.input_value('#title')=='' ) 
    ok('12 undo offered', pg.is_visible('#toast'))
    pg.click('#toast button'); pg.wait_for_timeout(600)
    ok('13 undo restores the project', pg.input_value('#title')==t0, pg.input_value('#title'))
    ok('14 credit checkbox locked on free', pg.is_disabled('#credit'))
    # buy
    pg.click('#probadge'); pg.click('[data-pro-act=buy][data-plan=sprint]'); pg.wait_for_timeout(300)
    ok('15 email required before paying', 'email' in pg.inner_text('.pro-msg').lower())
    pg.fill('#pro-email','kerubo@example.org'); pg.click('[data-pro-act=buy][data-plan=sprint]')
    pg.wait_for_url('**/pass-success.html*'); pg.wait_for_selector('#key', timeout=15000)
    key=pg.inner_text('#key')
    ok('16 success page shows key', key.startswith('LFK1.'))
    ok('17 success page names plan and date', '48-Hour Proposal Sprint Pass' in pg.inner_text('#out') and '48 hours' in pg.inner_text('#out'))
    ok('18 activated automatically', pg.evaluate('LF.paid()'))
    pg.click('text=Back to my project'); pg.wait_for_timeout(1500)
    ok('19 back to builder', pg.url.endswith('generator.html'))
    ok('20 badge shows hours left for a Sprint Pass', re.match(r'Pro · 4[78]h left', pg.inner_text('#probadge')) is not None, pg.inner_text('#probadge'))
    ok('21 credit can be removed', not pg.is_disabled('#credit'))
    with pg.expect_download() as d: pg.click('#dlw')
    ok('22 Word downloads with Pro', d.value.suggested_filename.endswith('.docx'))
    with pg.expect_download() as d: pg.click('#dlx')
    ok('23 Excel downloads under the security policy', d.value.suggested_filename.endswith('.xlsx'))
    with pg.expect_download() as d: pg.click('#dlp')
    ok('24 PDF downloads', d.value.suggested_filename.endswith('.pdf'))
    pg.click('#pnew'); pg.wait_for_timeout(600)
    ok('25 more projects with Pro', pg.evaluate("document.querySelectorAll('#plist option').length")==n0+1)
    pg.select_option('#fmt','eu'); pg.wait_for_timeout(300); ok('26 EU format allowed with Pro', pg.input_value('#fmt')=='eu')
    ref=json.loads(pg.evaluate("atob(LFL.status().key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))"))['ref']
    # tampered key
    t=pg.evaluate("""k=>{const [a,b,c]=k.split('.');const p=JSON.parse(atob(b.replace(/-/g,'+').replace(/_/g,'/')));p.exp+=86400*365;
      return a+'.'+btoa(JSON.stringify(p)).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'')+'.'+c}""", key)
    r=pg.evaluate("k=>LFL.check(k)", t); ok('27 key with edited expiry refused', r['ok']==False and r['reason']=='signature')
    # recover in a fresh browser
    c2=b.new_context(); q=watch(c2.new_page()); q.goto(U+'generator.html#recover'); q.wait_for_timeout(1500)
    ok('28 #recover opens the recover tab', q.is_visible('#pro-ref'))
    q.fill('#pro-ref','lfk_doesnotexist'); q.click('[data-pro-act=recover]'); q.wait_for_timeout(600)
    ok('29 wrong reference explained', 'No payment' in q.inner_text('.pro-msg'), q.inner_text('.pro-msg'))
    q.fill('#pro-ref',ref); q.click('[data-pro-act=recover]'); q.wait_for_timeout(1200)
    ok('30 recover by reference switches Pro on', q.evaluate('LF.paid()') and 'recovered' in q.inner_text('.pro-msg'))
    # paste key on another device
    c3=b.new_context(); w=watch(c3.new_page()); w.goto(U+'theory-of-change.html'); w.wait_for_timeout(1200)
    w.click('#probadge'); w.click('[data-pro-act=tab][data-tab=key]'); w.fill('#pro-key', key); w.click('[data-pro-act=activate]'); w.wait_for_timeout(800)
    ok('31 pasting key activates on ToC page', w.evaluate('LF.paid()') and not w.is_disabled('#credit'))
    w.click('[data-pro-act=close]'); w.uncheck('#credit'); w.wait_for_timeout(300)
    ok('32 credit removed from diagram', 'Made with LogframeKit' not in w.inner_html('#tocsvg'))
    # expiry: simulate later date
    c4=b.new_context(); c4.add_init_script("try{localStorage.setItem('lfk-license','"+key+"')}catch(e){}; const _n=Date.now; Date.now=()=>_n()+3*86400e3;")
    x=watch(c4.new_page()); x.goto(U+'generator.html'); x.wait_for_timeout(1500)
    ok('33 Sprint key expired after 48 hours turns Pro off, projects kept', not x.evaluate('LF.paid()') and 'Renew' in x.inner_text('#probadge'))
    # pages
    pg.goto(U+'index.html'); pg.wait_for_timeout(800)
    pr=pg.inner_text('#pricing')
    ok('34 pricing: Free, Sprint KSh 350/$5, Pro KSh 750/$9, Team KSh 3,000/$35, founder badge', all(s in pr for s in ['KSh 0','KSh 350','KSh 800','$5','$12','KSh 750','KSh 1,800','$9/mo','$22/mo','KSh 3,000','$35/mo','48-Hour Proposal Sprint Pass','30-Day Continuous Pro Plan','NGO Team / Organization','Contact Us for Team Pack',"Founder's Launch Offer — First 25 Buyers Only"]), pr[:500])
    ok('34b team card has no checkout, only an email link', 'mailto:' in pg.get_attribute('[data-contact-team]','href') and pg.locator('.plan.team [data-unlock]').count()==0)
    pg.click('#pricing [data-unlock] >> nth=0'); pg.wait_for_timeout(400); ok('35 pricing button opens Pro window', pg.evaluate("document.querySelector('dialog.pro').open"))
    for u in ['terms.html','refund-policy.html','privacy.html','404.html']:
        pg.goto(U+u); ok('36 page loads: '+u, pg.inner_text('h1')!='')
    pg.goto(U+'privacy.html'); t=pg.inner_text('main')
    ok('37 privacy covers Paystack, browser storage and the DPA', 'Paystack' in t and 'IndexedDB' in t and 'Data Protection Act, 2019' in t and 'odpc' in t.lower())
    pg.goto(U+'wash-indicators.html'); f=pg.inner_text('footer')
    ok('38 footers link terms and refunds', 'Terms' in f and 'Refunds' in f and 'support@' in f)
    fam=pg.evaluate("document.fonts.check('600 20px \"Space Grotesk\"')")
    ok('39 fonts self-hosted', fam)
    ok('40 no requests to other sites (no Google Fonts)', not ext, ext[:3])
    ok('41 no security-policy violations', not csp, csp[:3])
    ok('42 no page errors', not errs, errs[:3])
    b.close()
print(f'\n{sum(R)}/{len(R)} passed')
