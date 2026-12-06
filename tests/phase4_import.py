import os
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
# The 6 MB file is not committed: make it when missing.
if not os.path.exists(HERE+'fixtures/big.xlsx'): open(HERE+'fixtures/big.xlsx','wb').write(b'PK\x03\x04'+os.urandom(6*1024*1024))
import base64, json, re, zipfile, io, openpyxl
from playwright.sync_api import sync_playwright
U='http://localhost:8773/'; R=[]
def ok(n,c,x=''): R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c or x=='' else '  -> '+str(x)[:300]))
import urllib.request as u
def pro_key():
    r=u.Request(U+'api/checkout',data=json.dumps({'plan':'sprint','currency':'KES','method':'mpesa','email':'t@e.co'}).encode(),headers={'content-type':'application/json'})
    ref=json.load(u.urlopen(r))['reference']; return json.load(u.urlopen(U+'api/license?reference='+ref))['key']
with sync_playwright() as p:
    b=p.chromium.launch()
    # ---- unit checks on level detection
    pg=b.new_page(); pg.goto(U+'generator.html'); pg.wait_for_timeout(1200)
    pg.evaluate("LF.load('assets/importer.js')")
    cases=pg.evaluate("""()=>{const L=t=>{const r=LFI.levelOf(t,true);return r?r.lv+'|'+r.num+'|'+r.rest:null};
      return {a:L('Outputs delivered on time'),b:L('Output 1.2: Farmers trained'),c:L('Outcome (specific objective) 2 - Better yields'),
      d:L('Impact: Reduced poverty'),e:L('Results-based payments made'),f:L('A1.1.1 Hold meetings'),g:L('A 10 member committee formed'),
      h:LFI.items('50 households trained\\n2.5 km of road built\\n1. Number of farmers\\n• % of women\\n1.1 Number of boreholes\\nN/A'),
      i:L('IR 2: Improved services'),j:L('Irrigation expanded')}}""")
    ok('L1 "Outputs delivered on time" is not a level', cases['a'] is None, cases['a'])
    ok('L2 "Output 1.2: …" read with number', cases['b']=='out|1.2|Farmers trained', cases['b'])
    ok('L3 EU label with brackets', cases['c']=='oc|2|Better yields', cases['c'])
    ok('L4 Impact → goal', cases['d']=='goal||Reduced poverty', cases['d'])
    ok('L5 "Results-based…" is not a level', cases['e'] is None, cases['e'])
    ok('L6 code A1.1.1 → activity', cases['f']=='act|1.1.1|Hold meetings', cases['f'])
    ok('L7 "A 10 member committee" is not a code', cases['g'] is None, cases['g'])
    ok('L8 list items keep real numbers, drop numbering', cases['h']==['50 households trained','2.5 km of road built','Number of farmers','% of women','Number of boreholes'], cases['h'])
    ok('L9 IR 2 → intermediate result', (cases['i'] or '').startswith('ir|2'), cases['i'])
    ok('L10 "Irrigation expanded" is not IR', cases['j'] is None, cases['j'])
    pg.close()
    # ---- full flow, free user first
    ctx=b.new_context(accept_downloads=True); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto(U+'generator.html'); pg.wait_for_timeout(1500)
    before=pg.evaluate("LFS.list().then(l=>l.map(r=>[r.id,JSON.stringify(r.data)]))")
    # template download (free)
    with pg.expect_download() as d: pg.click('#ltpl')
    tpl='/tmp/tpl.xlsx'; d.value.save_as(tpl)
    ok('T1 template downloads as .xlsx', d.value.suggested_filename=='LogframeKit-import-template.xlsx')
    wb=openpyxl.load_workbook(tpl); ok('T2 template has Logframe and help sheets', wb.sheetnames==['Logframe','How to fill this in'])
    ok('T3 template header row', [c.value for c in wb['Logframe'][3]][:7]==['Level','Narrative summary','Indicators','Baseline','Target','Means of verification','Assumptions'])
    # import the template itself (round trip)
    pg.set_input_files('#lfile', tpl); pg.wait_for_selector('dialog.imp[open]', timeout=10000)
    txt=pg.inner_text('dialog.imp')
    ok('T4 template round-trips: preview shows its outcomes and outputs', 'Increased use of safe drinking water' in txt and 'Output 1.2' in txt and 'Outcome 2' in txt, txt[:400])
    ok('T5 sector guessed as WASH', pg.input_value('#imp-sector')=='wash', pg.input_value('#imp-sector'))
    pg.click('dialog.imp [data-a=close]')
    # import standard.xlsx as free user → preview, Pro gate
    pg.set_input_files('#lfile',HERE+'fixtures/standard.xlsx'); pg.wait_for_selector('dialog.imp[open]')
    txt=pg.inner_text('dialog.imp')
    ok('F1 preview shows counts', '2 Outcomes' in txt.replace('\n',' ') and '3 Outputs' in txt.replace('\n',' ') and '8 Indicators' in txt.replace('\n',' '), txt[:500])
    ok('F2 preview shows the tree', 'Dialogue forums held' in txt and 'Activity 1.1.2' in txt)
    ok('F3 title from "Project title:" cell', pg.input_value('#imp-title')=='Witu Peace and Cohesion Project')
    ok('F4 sector guessed as peace', pg.input_value('#imp-sector')=='peace', pg.input_value('#imp-sector'))
    pg.click('dialog.imp [data-a=go]'); pg.wait_for_timeout(500)
    ok('F5 free user: importing opens the Pro window', pg.evaluate("document.querySelector('dialog.pro')?.open") and 'Importing logframes' in pg.inner_text('dialog.pro'))
    pg.click('dialog.pro [data-pro-act=close]')
    after=pg.evaluate("LFS.list().then(l=>l.map(r=>[r.id,JSON.stringify(r.data)]))")
    ok('F6 nothing imported without Pro', len(after)==len(before))
    # error files
    for f,needle in [('noheader.xlsx','logframe columns'),('old.xls','.xls'),('fake.xlsx','Only Excel'),('bomb.docx','unusually large'),('notable.docx','No table')]:
        pg.keyboard.press('Escape'); pg.set_input_files('#lfile',HERE+'fixtures/'+f); pg.wait_for_selector('dialog.imp[open]')
        t=pg.inner_text('dialog.imp'); ok(f'E {f}: clear error', 'could not be imported' in t and needle in t, t[:200])
        ok(f'E {f}: offers the template', pg.is_visible('dialog.imp [data-a=tpl]'))
        pg.click('dialog.imp [data-a=close]')
    pg.set_input_files('#lfile',HERE+'fixtures/big.xlsx'); pg.wait_for_selector('dialog.imp[open]')
    t=pg.inner_text('dialog.imp'); ok('E big.xlsx (6 MB): refused with size message', '6.0 MB' in t and '5 MB' in t, t[:200]); pg.click('dialog.imp [data-a=close]')
    # ---- Pro user
    key=pro_key(); pg.evaluate(f"LFL.activate('{key}')"); pg.wait_for_timeout(500)
    n0=len(pg.evaluate("LFS.list()")); cur0=pg.evaluate("LFS.current()")
    pg.set_input_files('#lfile',HERE+'fixtures/standard.xlsx'); pg.wait_for_selector('dialog.imp[open]')
    pg.click('dialog.imp [data-a=go]'); pg.wait_for_timeout(1500)
    lst=pg.evaluate("LFS.list().then(l=>l.map(r=>[r.id,JSON.stringify(r.data)]))")
    ok('P1 import creates a new project', len(lst)==n0+1 and pg.evaluate("LFS.current()")!=cur0)
    ok('P2 existing projects unchanged', all(dict(lst).get(i)==d for i,d in before))
    ok('P3 builder shows imported title and goal', pg.input_value('#title')=='Witu Peace and Cohesion Project' and pg.input_value('#goal')=='Reduced inter-communal violence in Witu')
    mx=pg.inner_text('#mx')
    ok('P4 matrix uses imported indicators, not suggestions', 'Number of violent incidents per year' in mx and '% of residents who trust members of other communities' in mx and 'Number of joint community initiatives' in mx, mx[:300])
    ok('P5 baselines/targets/MoV/assumptions kept', all(x in mx for x in ['42','75%','Perception survey','Security situation remains stable','Leaders support dialogue']))
    ok('P6 activities numbered under outputs', '1.1.1 Hold monthly dialogue forums' in mx and '1.2.1 Train peace committees' in mx)
    tt=pg.inner_text('#tt'); ok('P7 tracking table lists imported indicators', 'Number of dialogue forums held' in tt and 'Percentage' in tt)
    # edit narrative: own indicators stay
    pg.fill('.oc textarea >> nth=0','Improved trust and cooperation between communities'); pg.wait_for_timeout(1200)
    ok('P8 editing a statement keeps imported indicators', '% of residents who trust members of other communities' in pg.inner_text('#mx'))
    pg.reload(); pg.wait_for_timeout(1800)
    ok('P9 imported content persists after reload', 'Number of joint community initiatives' in pg.inner_text('#mx') and pg.input_value('#title')=='Witu Peace and Cohesion Project')
    with pg.expect_download() as d: pg.click('#dlx')
    d.value.save_as('/tmp/imp.xlsx'); wbx=openpyxl.load_workbook('/tmp/imp.xlsx'); allt=' '.join(str(c.value) for r in wbx.worksheets[0].iter_rows() for c in r if c.value)
    ok('P10 Excel export contains imported indicators', 'Number of violent incidents per year' in allt)
    # use suggestions instead (with undo)
    ok('P11 "use suggested indicators" button visible', pg.is_visible('#resetrows'))
    pg.click('#resetrows'); pg.wait_for_timeout(600)
    ok('P12 suggestions replace own indicators', 'Number of joint community initiatives' not in pg.inner_text('#mx'))
    pg.click('#toast button'); pg.wait_for_timeout(800)
    ok('P13 undo brings them back', 'Number of joint community initiatives' in pg.inner_text('#mx'))
    # two-level & word & EU
    pg.set_input_files('#lfile',HERE+'fixtures/two-level.xlsx'); pg.wait_for_selector('dialog.imp[open]'); pg.click('dialog.imp [data-a=go]'); pg.wait_for_timeout(1500)
    ok('P14 two-level import sets long-term/short-term mode', pg.evaluate("document.querySelector('input[name=olv-r]:checked').value")=='two' and pg.locator('#ltos textarea').count()==2)
    ok('P15 FCDO milestones imported', '35%' in pg.inner_text('#mx') and pg.input_value('#fmt')=='fcdo', pg.input_value('#fmt'))
    pg.set_input_files('#lfile',HERE+'fixtures/purpose.docx'); pg.wait_for_selector('dialog.imp[open]'); pg.click('dialog.imp [data-a=go]'); pg.wait_for_timeout(1500)
    mx=pg.inner_text('#mx')
    ok('P16 Word logframe split over two tables imports with activities', 'Train community health volunteers' in mx and 'Mothers counselled on infant feeding' in mx)
    ok('P17 continuation row indicator kept', '% of counselled mothers who practise exclusive breastfeeding' in mx)
    ok('P18 no page errors', not errs, errs[:3])
    b.close()
print(f'\n{sum(R)}/{len(R)} passed')
