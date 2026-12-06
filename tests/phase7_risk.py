import os
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
import json, zipfile, openpyxl
from playwright.sync_api import sync_playwright
U='http://localhost:8773/'; R=[]
def ok(n,c,x=''): R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c or x=='' else '  -> '+str(x)[:300]))
import urllib.request as u
def pro_key():
    r=u.Request(U+'api/checkout',data=json.dumps({'plan':'sprint','currency':'KES','method':'mpesa','email':'t@e.co'}).encode(),headers={'content-type':'application/json'})
    ref=json.load(u.urlopen(r))['reference']; return json.load(u.urlopen(U+'api/license?reference='+ref))['key']
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(accept_downloads=True); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)+' @ '+str(e.stack)[:300])); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto(U+'generator.html'); pg.wait_for_timeout(1500)
    n_rows=pg.locator('#mx tbody tr').count()
    pg.click('#b-risk'); pg.wait_for_timeout(300)
    rows=pg.locator('#riskbox tbody tr')
    ok('K1 one risk per logframe assumption', rows.count()==n_rows, (rows.count(), n_rows))
    ok('K2 assumption text shown with its level', 'Political and security situation' in pg.inner_text('#riskbox') and 'Goal' in rows.nth(0).inner_text())
    ok('K3 all start "Not rated"', '0 of %d rated'%n_rows in pg.inner_text('#riskbox'))
    r=rows.nth(0); r.locator('[data-r=l]').select_option('3'); r.locator('[data-r=i]').select_option('2'); pg.wait_for_timeout(200)
    ok('K4 High × Medium = High', rows.nth(0).locator('.rk-rate').inner_text()=='High')
    r=rows.nth(1); r.locator('[data-r=l]').select_option('1'); r.locator('[data-r=i]').select_option('3'); pg.wait_for_timeout(200)
    ok('K5 Low × High = Medium', rows.nth(1).locator('.rk-rate').inner_text()=='Medium')
    r=rows.nth(2); r.locator('[data-r=l]').select_option('1'); r.locator('[data-r=i]').select_option('2'); pg.wait_for_timeout(200)
    ok('K6 Low × Medium = Low', rows.nth(2).locator('.rk-rate').inner_text()=='Low')
    rows.nth(0).locator('[data-r=mit]').fill('Conflict-sensitive programming; monthly context monitoring'); rows.nth(0).locator('[data-r=own]').fill('Project manager')
    rows.nth(0).locator('[data-r=cat]').select_option('Contextual'); pg.wait_for_timeout(500)
    pg.click('[data-r=add]'); pg.wait_for_timeout(200)
    rows.last.locator('[data-r=t]').fill('Staff turnover delays activities'); rows.last.locator('[data-r=l]').select_option('2'); rows.last.locator('[data-r=i]').select_option('2'); pg.wait_for_timeout(500)
    ok('K7 extra risk added and rated (Medium)', rows.count()==n_rows+1 and rows.last.locator('.rk-rate').inner_text()=='Medium')
    pg.wait_for_timeout(600); pg.reload(); pg.wait_for_timeout(1800); pg.click('#b-risk'); pg.wait_for_timeout(300)
    ok('K8 ratings, mitigation, owner, category, extra risk persist', rows.nth(0).locator('.rk-rate').inner_text()=='High' and rows.nth(0).locator('[data-r=mit]').input_value().startswith('Conflict-sensitive')
       and rows.nth(0).locator('[data-r=own]').input_value()=='Project manager' and rows.nth(0).locator('[data-r=cat]').input_value()=='Contextual'
       and rows.last.locator('[data-r=t]').input_value()=='Staff turnover delays activities', rows.count())
    # edit assumption in matrix → rating follows (reworded in place)
    pg.click('#b-lf'); cell='#mx tbody tr:first-child td[data-k$="|a"]'
    pg.click(cell); pg.keyboard.press('Control+A'); pg.keyboard.type('Security in Witu remains stable during the project'); pg.wait_for_timeout(1000)
    pg.click('#b-risk'); pg.wait_for_timeout(300)
    ok('K9 rewording an assumption in the table keeps its rating', 'Security in Witu remains stable' in rows.nth(0).inner_text() and rows.nth(0).locator('.rk-rate').inner_text()=='High')
    # remove extra
    rows.last.locator('[data-r=del]').click(); pg.wait_for_timeout(200)
    ok('K10 extra risk can be removed', rows.count()==n_rows)
    pg.click('[data-r=xlsx]'); pg.wait_for_timeout(300)
    ok('K11 free user: download opens Pro window', pg.evaluate("document.querySelector('dialog.pro').open")); pg.click('dialog.pro [data-pro-act=close]')
    pg.evaluate(f"LFL.activate('{pro_key()}')"); pg.wait_for_timeout(400)
    with pg.expect_download() as d: pg.click('[data-r=xlsx]')
    d.value.save_as('/tmp/rk.xlsx'); ws=openpyxl.load_workbook('/tmp/rk.xlsx')['Risk register']
    hdr=[c.value for c in ws[4]]
    ok('K12 Excel risk register columns', hdr==['No.','Level','Assumption / risk','Category','Likelihood','Impact','Rating','Mitigation','Owner'], hdr)
    r5=[c.value for c in ws[5]]
    ok('K13 Excel first row content', r5[2].startswith('Security in Witu') and r5[4]=='High' and r5[5]=='Medium' and r5[6]=='High' and r5[3]=='Contextual', r5)
    ok('K14 Excel rating colour (High = red)', ws.cell(5,7).fill.fgColor.rgb=='FFF8D7D5', ws.cell(5,7).fill.fgColor.rgb)
    ok('K15 Excel has filters', ws.auto_filter.ref is not None)
    with pg.expect_download() as d: pg.click('[data-r=docx]')
    d.value.save_as('/tmp/rk.docx'); x=zipfile.ZipFile('/tmp/rk.docx').read('word/document.xml').decode()
    ok('K16 Word risk register with mitigation and colours', 'Conflict-sensitive programming' in x and 'F8D7D5' in x and 'w:orient="landscape"' in x)
    # imported project with own assumptions incl. multiline
    pg.set_input_files('#lfile',HERE+'fixtures/standard.xlsx'); pg.wait_for_selector('dialog.imp[open]'); pg.click('dialog.imp [data-a=go]'); pg.wait_for_timeout(1500)
    pg.click('#b-risk'); pg.wait_for_timeout(300)
    t=pg.inner_text('#riskbox')
    ok('K17 imported assumptions listed', 'Security situation remains stable' in t and 'Leaders support dialogue' in t and 'Communities attend' in t)
    ok('K18 new project starts unrated (no carry-over)', '0 of' in t)
    pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(300)
    ok('K19 phone: table scrolls inside its box', pg.evaluate('document.documentElement.scrollWidth')<=390, pg.evaluate('document.documentElement.scrollWidth'))
    ok('K20 no page errors', not errs, errs[:3])
    b.close()
print(f'\n{sum(R)}/{len(R)} passed')
