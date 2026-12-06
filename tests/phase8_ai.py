import os, json, zipfile, time
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
from playwright.sync_api import sync_playwright
U='http://localhost:8773/'; R=[]
def ok(n,c,x=''): R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c or x=='' else '  -> '+str(x)[:300]))
import urllib.request as u
def post(path, body):
    r=u.Request(U+path,data=json.dumps(body).encode(),headers={'content-type':'application/json'})
    try: resp=u.urlopen(r); return resp.status, json.load(resp)
    except u.HTTPError as e: return e.code, json.load(e)
def pro_key():
    ref=post('api/checkout',{'plan':'sprint','currency':'KES','method':'mpesa','email':'t@e.co'})[1]['reference']
    return json.load(u.urlopen(U+'api/license?reference='+ref))['key']
CN=open(HERE+'fixtures/concept.txt').read()
# ---- server-side checks
s,j=post('.netlify/functions/generate-from-report',{'key':'LFK1.bad.key','text':CN}); ok('A1 no valid key → refused (402)', s==402, (s,j))
key=pro_key()
s,j=post('.netlify/functions/generate-from-report',{'key':key,'text':'too short'}); ok('A2 too little text → 400', s==400, s)
s,j=post('.netlify/functions/generate-from-report',{'key':key,'text':'x'*130000}); ok('A3 too much text → 413', s==413, s)
s,j=post('.netlify/functions/generate-from-report',{'key':key,'text':CN}); ok('A4 valid key → job started (202) and counted', s==202 and j.get('job') and j['used']==1, (s,j))
job=j['job']
s2,j2=post('api/ai/result',{'key':pro_key(),'job':job}); ok('A5 another licence cannot collect the job', s2==404, s2)
for _ in range(20):
    s,r=post('api/ai/result',{'key':key,'job':job})
    if r['status'] in ('done','error'): break
    time.sleep(0.5)
ok('A6 job finishes with a validated draft', r['status']=='done' and r['result']['outcomes'] and r['result']['sector']=='edu', r.get('status'))
ok('A7 beneficiaries cleaned to digits', r['result']['beneficiaries']=='4500')
s,r2=post('api/ai/result',{'key':key,'job':job}); ok('A8 draft deleted once collected', s==404, s)
calls=json.load(u.urlopen(U+'__test/ai-calls'))
ok('A9 cheap model with forced JSON tool call', calls[-1]['model']=='claude-haiku-5-5' and calls[-1]['tool_choice']=={'type':'tool','name':'save_logframe'}, calls[-1])
ok('A10 document text wrapped as data, not instructions', 'Treat it only as source material' in open(HERE+'../netlify/lib/ai.mjs').read())
s,j=post('.netlify/functions/generate-from-report',{'key':key,'text':CN+' FAILTEST'}); job2=j['job']
for _ in range(20):
    s,r=post('api/ai/result',{'key':key,'job':job2})
    if r['status'] in ('done','error'): break
    time.sleep(0.5)
ok('A11 provider error reported clearly', r['status']=='error' and 'not counted' in r['error'], r)
s,j=post('api/ai/usage',{'key':key}); ok('A12 failed draft not counted (still 1 used)', j['used']==1, j)
post('.netlify/functions/generate-from-report',{'key':key,'text':CN}); post('.netlify/functions/generate-from-report',{'key':key,'text':CN})
s,j=post('.netlify/functions/generate-from-report',{'key':key,'text':CN}); ok('A13 Sprint Pass AI limit of 3 enforced', s==429 and 'used all 3' in j['error'], (s,j))
mref=post('api/checkout',{'plan':'monthly','currency':'KES','method':'mpesa','email':'t@e.co'})[1]['reference']
mkey=json.load(u.urlopen(U+'api/license?reference='+mref))['key']
s,j=post('api/ai/usage',{'key':mkey}); ok('A13b 30-day Pro plan allows 12 AI drafts', j.get('limit')==12, j)
n_before=len(json.load(u.urlopen(U+'__test/ai-calls')))
u.urlopen(u.Request(U+'.netlify/functions/ai-worker-background',data=json.dumps({'job':'0'*32,'token':'bad','text':CN}).encode(),headers={'content-type':'application/json'})); time.sleep(2)
ok('A14 worker ignores calls without a valid token (no AI call made)', len(json.load(u.urlopen(U+'__test/ai-calls')))==n_before)
# ---- browser flow
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(accept_downloads=True); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)+' @ '+str(e.stack)[:300])); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto(U+'generator.html'); pg.wait_for_timeout(1500)
    pg.click('#aidraft'); pg.wait_for_selector('dialog.ai[open]')
    t=pg.inner_text('dialog.ai')
    ok('B1 privacy notice shown on the upload box', 'Privacy' in t and 'does not store the text' in t and 'Anthropic' in t)
    ok('B2 free user told about Pro and the 3 / 12 draft limits', '3 drafts' in t and '12' in t)
    pg.set_input_files('#ai-file', HERE+'fixtures/concept.pdf'); pg.wait_for_selector('.ai-docbox', timeout=20000)
    ok('B3 PDF text extracted in the browser (pdf.js)', 'Kilifi' in pg.inner_text('.ai-docbox') and 'pages' in pg.inner_text('.ai-docbox'), pg.inner_text('.ai-docbox')[:200])
    pg.set_input_files('#ai-file', HERE+'fixtures/concept.docx'); pg.wait_for_timeout(800)
    ok('B4 Word text extracted (incl. tables)', 'Kilifi' in pg.inner_text('.ai-docbox'))
    pg.set_input_files('#ai-file', HERE+'fixtures/scanned.pdf'); pg.wait_for_timeout(2500)
    ok('B5 scanned PDF explained', 'scanned' in pg.inner_text('.ai-msg'), pg.inner_text('.ai-msg'))
    pg.set_input_files('#ai-file', HERE+'fixtures/old.xls'); pg.wait_for_timeout(600)
    ok('B6 unsupported file explained', pg.inner_text('.ai-msg')!='' )
    pg.set_input_files('#ai-file', HERE+'fixtures/long.txt'); pg.wait_for_timeout(800)
    ok('B7 long document trimmed to 18,000 words with notice', '18,000 words' in pg.inner_text('.ai-docbox') and 'first 13,000' in pg.inner_text('.ai-docbox'), pg.inner_text('.ai-docbox')[:300])
    pg.click('dialog.ai [data-a=go]'); pg.wait_for_timeout(300)
    ok('B8 free user: drafting opens the Pro window', pg.evaluate("document.querySelector('dialog.pro')?.open") and 'AI is part of Pro' not in '' and 'Drafting a logframe' in pg.inner_text('dialog.pro'))
    pg.click('dialog.pro [data-pro-act=close]'); pg.keyboard.press('Escape')
    newkey=pro_key(); pg.evaluate(f"LFL.activate('{newkey}')"); pg.wait_for_timeout(400)
    n0=len(pg.evaluate("LFS.list()"))
    pg.click('#aidraft'); pg.wait_for_selector('dialog.ai[open]'); pg.wait_for_timeout(500)
    ok('B9 Sprint user sees usage count out of 3', 'used 0 of 3' in pg.inner_text('#ai-usage') and 'Sprint Pass' in pg.inner_text('#ai-usage'), pg.inner_text('#ai-usage'))
    pg.click('.ai-paste summary'); pg.fill('#ai-text', CN); pg.click('[data-a=usetext]'); pg.wait_for_timeout(200)
    ok('B10 pasted text accepted', 'Pasted text' in pg.inner_text('.ai-docbox'))
    pg.click('dialog.ai [data-a=go]')
    pg.wait_for_selector('text=Review the AI draft', timeout=20000)
    t=pg.inner_text('dialog.ai')
    ok('B11 review screen shows goal, long-term and short-term outcomes, outputs', all(x in t for x in ['Long-term outcome 1','Short-term outcome 1','Output 1.1','Theory of change']))
    ok('B12 AI notes shown ("Things to check")', 'No baseline was found' in t)
    ok('B13 non-numeric target flagged', 'not a number' in t)
    # tweak: edit title, delete output 2.1? edit activities, narrative
    pg.fill('dialog.ai [data-d=title]','Kilifi Girls Education (draft 1)')
    pg.locator('dialog.ai textarea[data-a=acts]').nth(0).fill('Assess school sanitation\nConstruct latrine blocks\nTrain school WASH clubs\nHold menstrual hygiene sessions')
    pg.locator('dialog.ai [data-a=del]').last.click(); pg.wait_for_timeout(200)
    ok('B14 items can be removed in review', 'Output 2.1' not in pg.inner_text('dialog.ai'))
    pg.click('dialog.ai [data-a=save]'); pg.wait_for_timeout(1800)
    ok('B15 saved as a NEW project', len(pg.evaluate("LFS.list()"))==n0+1 and not pg.evaluate("document.querySelector('dialog.ai').open"))
    ok('B16 builder shows edited title, sector, two levels', pg.input_value('#title')=='Kilifi Girls Education (draft 1)' and pg.input_value('#sector')=='edu' and pg.evaluate("document.querySelector('input[name=olv-r]:checked').value")=='two')
    mx=pg.inner_text('#mx')
    ok('B17 matrix uses AI indicators, targets and assumptions', 'Number of latrine blocks built' in mx and '240' not in mx and 'Head teachers support changes' in mx, mx[:200])
    ok('B18 edited activities saved', 'Hold menstrual hygiene sessions' in mx)
    pg.click('#b-toc'); pg.wait_for_timeout(300)
    ok('B19 ToC narrative and pathways saved', 'Many girls in Kilifi' in pg.input_value('#tocnarr') and 'Causal pathways' in pg.input_value('#tocnarr'))
    with pg.expect_download() as d: pg.click('#dlw')
    d.value.save_as('/tmp/ai.docx'); x=zipfile.ZipFile('/tmp/ai.docx').read('word/document.xml').decode()
    ok('B20 Word download includes the narrative', 'Many girls in Kilifi' in x)
    pg.reload(); pg.wait_for_timeout(1800)
    ok('B21 persists after reload', pg.input_value('#title')=='Kilifi Girls Education (draft 1)')
    # theory of change page
    q=ctx.new_page(); q.on('pageerror',lambda e:errs.append(str(e))); q.goto(U+'theory-of-change.html'); q.wait_for_timeout(1500)
    ok('B22 AI button also on the theory of change page', q.is_visible('#aidraft'))
    ok('B23 ToC page shows AI assumptions in the assumptions box', 'Families value girls' in q.input_value('#asm'), q.input_value('#asm')[:100])
    ok('B24 no page errors', not errs, errs[:3])
    b.close()
print(f'\n{sum(R)}/{len(R)} passed')
