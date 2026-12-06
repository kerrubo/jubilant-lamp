import os
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
import json, zipfile, re, openpyxl
from playwright.sync_api import sync_playwright
U='http://localhost:8773/'; R=[]
def ok(n,c,x=''): R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c or x=='' else '  -> '+str(x)[:300]))
import urllib.request as u
def pro_key():
    r=u.Request(U+'api/checkout',data=json.dumps({'plan':'sprint','currency':'KES','method':'mpesa','email':'t@e.co'}).encode(),headers={'content-type':'application/json'})
    ref=json.load(u.urlopen(r))['reference']; return json.load(u.urlopen(U+'api/license?reference='+ref))['key']
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(accept_downloads=True); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)+' @ '+str(e.stack)[:400])); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto(U+'generator.html'); pg.wait_for_timeout(1500); pg.click('#b-wp'); pg.wait_for_timeout(300)
    rows=lambda: pg.locator('#wpbox tbody tr[data-o]')
    ok('W1 one row per activity (sample has 6)', rows().count()==6, rows().count())
    ok('W2 length defaults from duration "2 years" = 24 months', pg.input_value('[data-w=months]')=='24' and pg.locator('.wp-h').count()==24)
    ok('W3 outputs shown as group rows with numbering', 'Output 1.1:' in pg.inner_text('#wpbox') and '1.1.1' in pg.inner_text('#wpbox'))
    # set start/end with selects
    r0=rows().nth(0); r0.locator('[data-w=s]').select_option('3'); pg.wait_for_timeout(200)
    r0=rows().nth(0); r0.locator('[data-w=e]').select_option('6'); pg.wait_for_timeout(200)
    on=lambda i: [k for k in range(pg.locator('.wp-h').count()) if 'on' in (rows().nth(i).locator('.wp-c').nth(k).get_attribute('class') or '')]
    ok('W4 start M3 to end M6 fills 4 cells', on(0)==[2,3,4,5], on(0))
    # click grid on row 2
    rows().nth(1).locator('.wp-c').nth(9).click(); pg.wait_for_timeout(150)
    rows().nth(1).locator('.wp-c').nth(13).click(); pg.wait_for_timeout(150)
    ok('W5 grid clicks set M10–M14', on(1)==list(range(9,14)), on(1))
    rows().nth(1).locator('.wp-c').nth(7).click(); pg.wait_for_timeout(150)
    ok('W6 clicking before the start extends the start', on(1)==list(range(7,14)), on(1))
    ok('W7 count of scheduled shown', '2 of 6 activities scheduled' in pg.inner_text('#wpbox'))
    # quarter view
    pg.select_option('[data-w=unit]','quarter'); pg.wait_for_timeout(200)
    ok('W8 quarter view has 8 quarters', pg.locator('.wp-h').count()==8)
    ok('W9 M3–M6 shows in Q1 and Q2', on(0)==[0,1], on(0))
    pg.fill('[data-w=start]','2027-01'); pg.locator('[data-w=start]').dispatch_event('change'); pg.wait_for_timeout(200)
    ok('W10 start date labels quarters with months', 'Jan–Mar 27' in pg.inner_text('.wp thead'), pg.inner_text('.wp thead')[:200])
    pg.select_option('[data-w=unit]','month'); pg.wait_for_timeout(200)
    ok('W11 month view shows calendar months', 'Jan' in pg.inner_text('.wp thead') and '2027' in pg.inner_text('.wp thead'))
    # rename activity keeps its timing; reorder keeps timing
    ta=pg.locator('textarea[data-f=acts]').nth(0); v=ta.input_value()
    ta.fill(v.replace('Hold monthly inter-community dialogue forums','Hold monthly dialogue forums with elders')); pg.wait_for_timeout(1000)
    ok('W12 rewording an activity keeps its timing', on(0)==[2,3,4,5] and 'with elders' in pg.inner_text('#wpbox'), on(0))
    lines=ta.input_value().split('\n'); ta.fill('\n'.join(lines[::-1])); pg.wait_for_timeout(1000)
    ok('W13 reordering activities moves timings with them', on(1)==[2,3,4,5] and on(0)==list(range(7,14)), (on(0),on(1)))
    # length change clamps
    pg.select_option('[data-w=months]','12'); pg.wait_for_timeout(200)
    ok('W14 shortening to 12 months clamps later bars', on(0)==list(range(7,12)), on(0))
    pg.select_option('[data-w=months]','24'); pg.wait_for_timeout(200)
    # draft fills only unscheduled
    pg.click('[data-w=draft]'); pg.wait_for_timeout(200)
    ok('W15 draft fills the rest, keeps existing', '6 of 6' in pg.inner_text('#wpbox') and on(1)==[2,3,4,5])
    pg.wait_for_timeout(800); pg.reload(); pg.wait_for_timeout(1800); pg.click('#b-wp'); pg.wait_for_timeout(300)
    ok('W16 timings, start and length persist after reload', on(1)==[2,3,4,5] and pg.input_value('[data-w=start]')=='2027-01' and '6 of 6' in pg.inner_text('#wpbox'))
    # free gating
    pg.click('[data-w=xlsx]'); pg.wait_for_timeout(300)
    ok('W17 free user: download opens Pro window', pg.evaluate("document.querySelector('dialog.pro').open")); pg.click('dialog.pro [data-pro-act=close]')
    pg.evaluate(f"LFL.activate('{pro_key()}')"); pg.wait_for_timeout(400)
    with pg.expect_download() as d: pg.click('[data-w=xlsx]')
    d.value.save_as('/tmp/wp.xlsx'); ok('W18 Excel work plan downloads', d.value.suggested_filename.endswith('-work-plan.xlsx'))
    wb=openpyxl.load_workbook('/tmp/wp.xlsx'); ws=wb['Work plan']
    hdr=[c.value for c in ws[4]]
    ok('W19 Excel header: No., Activity, Start, End + 24 months', hdr[:4]==['No.','Activity','Start','End'] and len(hdr)==28 and hdr[4].startswith('Jan'), hdr[:6])
    act=[r for r in ws.iter_rows(min_row=5) if r[0].value=='1.1.2']
    filled=[i for i,c in enumerate(act[0][4:]) if c.fill and c.fill.fgColor and c.fill.fgColor.rgb=='FF00A862'] if act else []
    ok('W20 Excel bars coloured in the right months (1.1.2 = M3–M6)', filled==[2,3,4,5], filled)
    ok('W21 Excel start/end written as dates', act and act[0][2].value=='Mar 2027' and act[0][3].value=='Jun 2027', act and (act[0][2].value, act[0][3].value))
    ok('W22 Excel frozen panes', ws.freeze_panes=='E5', ws.freeze_panes)
    with pg.expect_download() as d: pg.click('[data-w=docx]')
    d.value.save_as('/tmp/wp.docx'); x=zipfile.ZipFile('/tmp/wp.docx').read('word/document.xml').decode()
    ok('W23 Word work plan downloads with activities', 'Hold monthly dialogue forums with elders' in x and 'w:orient="landscape"' in x)
    ok('W24 Word bars shaded green', x.count('w:fill="00A862"')>=4, x.count('w:fill="00A862"'))
    # 36 months → Word uses quarters
    pg.select_option('[data-w=months]','36'); pg.wait_for_timeout(300)
    with pg.expect_download() as d: pg.click('[data-w=docx]')
    d.value.save_as('/tmp/wp36.docx'); x=zipfile.ZipFile('/tmp/wp36.docx').read('word/document.xml').decode()
    ok('W25 Word switches to quarters beyond 24 months', 'shown by quarter' in x and '>Q12<' in x)
    # import a two-level logframe then work plan numbering
    pg.set_input_files('#lfile',HERE+'fixtures/two-level.xlsx'); pg.wait_for_selector('dialog.imp[open]'); pg.click('dialog.imp [data-a=go]'); pg.wait_for_timeout(1500)
    pg.click('#b-wp'); pg.wait_for_timeout(300)
    ok('W26 two-level project: activities numbered 2.1.1.x', '2.1.1.1' in pg.inner_text('#wpbox') and 'Construct latrine blocks' in pg.inner_text('#wpbox'))
    ok('W27 duration unknown → 12 months default', pg.input_value('[data-w=months]')=='12')
    # phone layout
    pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(300)
    ok('W28 phone: page does not scroll sideways (table scrolls inside its box)', pg.evaluate('document.documentElement.scrollWidth')<=390, pg.evaluate('document.documentElement.scrollWidth'))
    ok('W29 no page errors', not errs, errs[:3])
    b.close()
print(f'\n{sum(R)}/{len(R)} passed')
