import os
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
import json, zipfile, re, subprocess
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
    n_tt=pg.locator('#tt tbody tr').count()
    pg.click('#b-pirs'); pg.wait_for_timeout(300)
    sheets=pg.locator('#pirsbox details')
    ok('S1 one sheet per indicator in the tracking table', sheets.count()==n_tt and n_tt>0, (sheets.count(),n_tt))
    first=sheets.nth(0); first.locator('summary').click(); pg.wait_for_timeout(200)
    v=lambda k,i=0: sheets.nth(i).locator(f'[data-p={k}]').input_value()
    ok('S2 goal indicator typed as Impact', v('type')=='Impact')
    ok('S3 definition suggested with numerator/denominator or count', 'Numerator' in v('def') or 'Count of' in v('def'), v('def')[:120])
    ok('S4 baseline and target taken from the logframe', v('tgt')!='' , (v('base'),v('tgt')))
    ok('S5 standard/source filled from library', v('std')!='', v('std'))
    ok('S6 rationale names the result', 'Goal' in v('why'), v('why'))
    # edit a field
    first.locator('[data-p=who]').fill('County M&E coordinator'); pg.wait_for_timeout(600)
    ok('S7 edited field marked and summary shows "edited"', 'edited' in first.locator('summary').inner_text() and 'pf-own' in (first.locator('label:has([data-p=who])').get_attribute('class') or ''))
    pg.wait_for_timeout(700); pg.reload(); pg.wait_for_timeout(1800); pg.click('#b-pirs'); pg.wait_for_timeout(300)
    sheets.nth(0).locator('summary').click(); pg.wait_for_timeout(200)
    ok('S8 edit persists after reload', v('who')=='County M&E coordinator')
    # edit indicator text in the matrix → PIRS follows
    pg.click('#b-lf'); cellsel='#mx tbody tr:first-child td[data-k$="|i"]'
    pg.click(cellsel); pg.keyboard.press('Control+A'); pg.keyboard.type('Number of violent incidents recorded\n% of people who feel safe at night'); pg.wait_for_timeout(1200)
    pg.click('#b-pirs'); pg.wait_for_timeout(300)
    ok('S9 PIRS uses indicator text edited in the table', 'Number of violent incidents recorded' in pg.inner_text('#pirsbox'), pg.inner_text('#pirsbox')[:200])
    ok('S10 edits to other fields kept for that indicator', sheets.nth(0).locator('[data-p=who]').input_value()=='County M&E coordinator')
    # reset
    sheets.nth(0).locator('summary').click() if not sheets.nth(0).get_attribute('open') is not None else None
    pg.wait_for_timeout(200)
    sheets.nth(0).locator('[data-p=reset]').click(); pg.wait_for_timeout(300)
    ok('S11 reset brings back the suggestion', sheets.nth(0).locator('[data-p=who]').input_value().startswith('M&E officer'))
    # output-level frequency default
    out_i=[i for i in range(sheets.count()) if 'Output' in sheets.nth(i).locator('.pf-lv').inner_text()]
    sheets.nth(out_i[0]).locator('summary').click(); pg.wait_for_timeout(200)
    ok('S12 output indicator typed Output', v('type',out_i[0])=='Output')
    # gating + downloads
    pg.click('#pirsbox [data-p=docx]'); pg.wait_for_timeout(300)
    ok('S13 free user: PIRS download opens Pro window', pg.evaluate("document.querySelector('dialog.pro').open")); pg.click('dialog.pro [data-pro-act=close]')
    pg.evaluate(f"LFL.activate('{pro_key()}')"); pg.wait_for_timeout(400)
    with pg.expect_download() as d: pg.click('#pirsbox [data-p=docx]')
    d.value.save_as('/tmp/pirs.docx'); x=zipfile.ZipFile('/tmp/pirs.docx').read('word/document.xml').decode()
    ok('S14 Word PIRS downloads', d.value.suggested_filename.endswith('-PIRS.docx'))
    ok('S15 Word has one page per indicator', x.count('w:pageBreakBefore')==n_tt, x.count('w:pageBreakBefore'))
    ok('S16 Word has the PIRS sections', all(s in x for s in ['Plan for data collection','Targets and baseline','Data quality','Precise definition','Responsible individual or office']))
    ok('S17 Word uses edited indicator text', 'Number of violent incidents recorded' in x)
    with pg.expect_download() as d: pg.click('#pirsbox [data-p=pdf]')
    d.value.save_as('/tmp/pirs.pdf')
    txt=subprocess.run(['python3','-c','import sys\nfrom pypdf import PdfReader\nr=PdfReader("/tmp/pirs.pdf");print(len(r.pages));print(" ".join(p.extract_text() for p in r.pages))'],capture_output=True,text=True).stdout
    pages=int(txt.split('\n')[0]) if txt else 0
    ok('S18 PDF PIRS: contents page plus one page per indicator', pages>=n_tt+1, pages)
    ok('S19 PDF contains sections', 'Plan for data collection' in txt and 'Precise definition' in txt)
    # imported project with own indicators
    pg.set_input_files('#lfile',HERE+'fixtures/standard.xlsx'); pg.wait_for_selector('dialog.imp[open]'); pg.click('dialog.imp [data-a=go]'); pg.wait_for_timeout(1500)
    pg.click('#b-pirs'); pg.wait_for_timeout(300)
    ok('S20 imported indicators get sheets (8)', sheets.count()==8, sheets.count())
    sheets.nth(0).locator('summary').click(); pg.wait_for_timeout(200)
    ok('S21 imported baseline/target/source used', v('base')=='42' and v('tgt')=='10' and v('src')=='Police records', (v('base'),v('tgt'),v('src')))
    ok('S22 imported "% of…" indicator unit is percentage', any(sheets.nth(i).locator('[data-p=unit]').input_value().startswith('Percentage') for i in range(2)))
    ok('S23 no page errors', not errs, errs[:3])
    b.close()
print(f'\n{sum(R)}/{len(R)} passed')
