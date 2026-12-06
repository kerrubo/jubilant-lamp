import json, sys
from playwright.sync_api import sync_playwright
U='http://localhost:8773/'
import json as _j, urllib.request as _u
def pro_key():
    r=_u.Request(U+'api/checkout',data=_j.dumps({'plan':'sprint','currency':'KES','method':'mpesa','email':'t@e.co'}).encode(),headers={'content-type':'application/json'})
    ref=_j.load(_u.urlopen(r))['reference']
    return _j.load(_u.urlopen(U+'api/license?reference='+ref))['key']
KEY=pro_key()

V1={'p1':{'data':{'title':'Old one-level','sector':'wash','fmt':'std','ben':'1000','goal':'Improved health of households in Nyakach area','ocs':[{'o':'Increased access to water','p':'Water points built\nCommittees trained','a':'Drill boreholes\nTrain committees'}]},'updated':1},
    'p2':{'data':{'title':'Old two-level','sector':'peace','olv':'two','lto':'LTO A\nLTO B\nLTO C','goal':'Peace in Witu for all communities','ocs':[{'o':'IO for C','p':'Out C','a':'Act C','l':'2'},{'o':'IO for A','p':'Out A','a':'','l':'0'}]},'updated':2},
    'p3':{'data':{'title':'Third','ocs':[]},'updated':3}}
res=[]
def ok(name, cond, extra=''):
    res.append((name, bool(cond))); print(('PASS ' if cond else 'FAIL ')+name+(' — '+str(extra) if extra and not cond else ''))
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    ctx=b.new_context(viewport={'width':1280,'height':900},accept_downloads=True)
    ctx.add_init_script("try{localStorage.setItem('lfk-license','"+KEY+"')}catch(e){}")
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(U+'privacy.html'); pg.evaluate("v=>localStorage.setItem('lfk-projects',JSON.stringify(v))", V1)
    pg.goto(U+'generator.html'); pg.wait_for_timeout(1500)
    names=pg.evaluate("[...document.querySelectorAll('#plist option')].map(o=>o.textContent)")
    ok('1 migration keeps all 3 old projects', set(['Old one-level','Old two-level','Third'])<=set(names), names)
    ok('1b old data left in place as a safety copy', pg.evaluate("!!localStorage.getItem('lfk-projects')"))
    # open two-level
    val=pg.evaluate("[...document.querySelectorAll('#plist option')].find(o=>o.textContent==='Old two-level').value")
    pg.select_option('#plist',val); pg.wait_for_timeout(600)
    links=pg.evaluate("[...document.querySelectorAll('#ocs .oc')].map(c=>[c.querySelector('textarea[data-f=o]').value, c.querySelector('select[data-f=lto]').selectedOptions[0].textContent])")
    ok('2 migrated links use the right long-term outcome', any(a=='IO for C' and 'LTO C' in l for a,l in links) and any(a=='IO for A' and 'LTO A' in l for a,l in links), links)
    # delete LTO A -> IO for C must still be linked to C
    pg.click('[data-lto] >> nth=0 >> [data-act="lto-del"]'); pg.wait_for_timeout(300)
    links=pg.evaluate("[...document.querySelectorAll('#ocs .oc')].map(c=>[c.querySelector('textarea[data-f=o]').value, c.querySelector('select[data-f=lto]').selectedOptions[0].textContent])")
    ok('3 deleting a long-term outcome keeps other links (stable IDs)', any(a=='IO for C' and 'LTO C' in l for a,l in links), links)
    ok('3b undo toast offered', pg.is_visible('#toast') and 'Undo' in pg.inner_text('#toast'))
    pg.click('#toast button'); pg.wait_for_timeout(300)
    ok('3c undo restores the long-term outcome', pg.evaluate("document.querySelectorAll('#ltos .lto').length")==3)
    lv=pg.evaluate("[...document.querySelectorAll('#mx td.lv')].map(t=>t.textContent)")
    ok('4 two-level numbering goes to activities x.x.x', 'Output 1.1.1' in lv and 'Activities 3.1.1' in lv and 'Intermediate outcome 3.1' in lv, lv)
    # one-level project: activities nested under output with 1.1 numbering
    val=pg.evaluate("[...document.querySelectorAll('#plist option')].find(o=>o.textContent==='Old one-level').value")
    pg.select_option('#plist',val); pg.wait_for_timeout(600)
    ok('5 migrated activities sit under the first output', pg.evaluate("document.querySelector('[data-out] textarea[data-f=acts]').value")=='Drill boreholes\nTrain committees')
    acts=pg.evaluate("[...document.querySelectorAll('#mx tr.act td:nth-child(2)')].map(t=>t.innerText)")
    ok('5b activity numbering 1.1.1', any('1.1.1 Drill boreholes' in a for a in acts), acts)
    # reorder outputs
    pg.click('[data-out] >> nth=1 >> [data-act="out-up"]'); pg.wait_for_timeout(300)
    first=pg.evaluate("document.querySelector('[data-out] textarea[data-f=t]').value")
    ok('6 move output up', first=='Committees trained', first)
    lvrows=pg.evaluate("[...document.querySelectorAll('#mx tbody tr')].map(r=>r.cells[0].innerText+'='+r.cells[1].innerText)")
    ok('6b logframe follows new order', lvrows[2].startswith('Output 1.1=Committees trained'), lvrows[:4])
    # add second outcome and reorder outcomes
    pg.click('#addoc'); pg.fill('[data-oc] >> nth=1 >> textarea[data-f=o]','Improved hygiene practices'); pg.fill('[data-oc] >> nth=1 >> [data-out] >> nth=0 >> textarea[data-f=t]','Households reached with hygiene promotion'); pg.wait_for_timeout(300)
    ind2=pg.evaluate("[...document.querySelectorAll('#mx tbody tr')].find(r=>r.cells[0].innerText==='Outcome 2').cells[2].innerText")
    pg.fill('[data-oc] >> nth=0 >> textarea[data-f=o]','Increased use of safe drinking water and latrines by households'); pg.wait_for_timeout(300)
    ind2b=pg.evaluate("[...document.querySelectorAll('#mx tbody tr')].find(r=>r.cells[0].innerText==='Outcome 2').cells[2].innerText")
    ok('7 editing outcome 1 leaves outcome 2 indicators unchanged', ind2==ind2b, (ind2,ind2b))
    pg.click('[data-oc] >> nth=1 >> [data-act="oc-up"]'); pg.wait_for_timeout(300)
    ind2c=pg.evaluate("[...document.querySelectorAll('#mx tbody tr')].find(r=>r.cells[0].innerText==='Outcome 1').cells[2].innerText")
    ok('7b reordering outcomes keeps their indicators', ind2c==ind2b, (ind2c, ind2b))
    # table edit persists
    pg.evaluate("""()=>{const td=[...document.querySelectorAll('#mx tbody tr')].find(r=>r.cells[0].innerText==='Outcome 2').cells[6]; td.focus(); td.innerText='MY OWN ASSUMPTION'; td.dispatchEvent(new Event('input',{bubbles:true}));}"""); pg.wait_for_timeout(900)
    pg.fill('#loc','Kisumu'); pg.wait_for_timeout(700)
    ok('8 table edit survives unrelated form changes', 'MY OWN ASSUMPTION' in pg.inner_text('#mx'))
    pg.reload(); pg.wait_for_timeout(1500)
    ok('8b table edit survives reload', 'MY OWN ASSUMPTION' in pg.inner_text('#mx'))
    ok('8c undo-all-edits button shown', pg.is_visible('#resetedits'))
    # beneficiaries empty -> dash, not 1
    pg.fill('#ben',''); pg.wait_for_timeout(400)
    tg=pg.evaluate("[...document.querySelectorAll('#mx tbody tr')].filter(r=>r.cells[0].innerText.startsWith('Output')).map(r=>r.cells[4].innerText.trim())")
    ok('9 empty beneficiaries never shows target 1', '1' not in tg and any('—' in t for t in tg), tg)
    pg.click('#b-qc'); ok('9b quality check asks for beneficiaries', 'Add the number of beneficiaries' in pg.inner_text('#qlist')); pg.click('#b-lf')
    pg.fill('#ben','2000'); pg.wait_for_timeout(400)
    # backup export / import
    with pg.expect_download() as d: pg.click('#pexp')
    d.value.save_as('/tmp/bk.json'); bk=json.load(open('/tmp/bk.json'))
    ok('10 backup file has schema 2', bk.get('schema')==2 and len(bk['projects'])==1)
    n0=pg.evaluate("document.querySelectorAll('#plist option').length")
    pg.set_input_files('#pfile','/tmp/bk.json'); pg.wait_for_timeout(900)
    ok('10b import adds a new project, others unchanged', pg.evaluate("document.querySelectorAll('#plist option').length")==n0+1)
    json.dump({'app':'LogframeKit','version':1,'project':V1['p2']['data']},open('/tmp/v1.json','w'))
    pg.set_input_files('#pfile','/tmp/v1.json'); pg.wait_for_timeout(900)
    ok('10c old version-1 backup imports and migrates', pg.input_value('#olv')=='two' and pg.evaluate("document.querySelectorAll('#ltos .lto').length")==3)
    open('/tmp/bad.json','w').write('{not json')
    pg.set_input_files('#pfile','/tmp/bad.json'); pg.wait_for_timeout(500)
    ok('10d broken file gives a clear message', 'could not be read' in pg.inner_text('#toast'))
    with pg.expect_download() as d: pg.click('#pexpall')
    d.value.save_as('/tmp/all.json'); ok('10e back up all projects', len(json.load(open('/tmp/all.json'))['projects'])==n0+2)
    # delete + undo
    t=pg.input_value('#title'); pg.click('#pdel'); pg.wait_for_timeout(600)
    ok('11 delete offers undo', 'Undo' in pg.inner_text('#toast'))
    pg.click('#toast button'); pg.wait_for_timeout(800)
    ok('11b undo brings the project back', pg.input_value('#title')==t)
    # sample makes new project, not overwrite
    n1=pg.evaluate("document.querySelectorAll('#plist option').length"); pg.click('#sample'); pg.wait_for_timeout(700)
    ok('12 sample opens as a new project', pg.evaluate("document.querySelectorAll('#plist option').length")==n1+1)
    # clear + undo
    pg.click('#clear'); pg.wait_for_timeout(300); ok('12b clear form offers undo', pg.input_value('#goal')=='' and 'Undo' in pg.inner_text('#toast'))
    pg.click('#toast button'); pg.wait_for_timeout(300); ok('12c undo restores cleared form', pg.input_value('#goal')!='')
    # two tabs conflict
    pg.wait_for_timeout(600)
    pg2=ctx.new_page(); pg2.on('pageerror',lambda e:errs.append(str(e))); pg2.goto(U+'generator.html'); pg2.wait_for_timeout(1500)
    pg2.fill('#org','Tab two org'); pg2.wait_for_timeout(900)
    ok('13 other tab sees conflict banner', 'changed in another tab' in pg.inner_text('#savebar'), pg.inner_text('#savebar'))
    pg.click('[data-act="load-latest"]'); pg.wait_for_timeout(700)
    ok('13b load latest picks up the other tab', pg.input_value('#org')=='Tab two org')
    pg2.close()
    # storage full
    pg.evaluate("""()=>{const o=IDBObjectStore.prototype.put; IDBObjectStore.prototype.put=function(){throw new DOMException('full','QuotaExceededError')}}""")
    pg.fill('#title','Will not save'); pg.wait_for_timeout(900)
    ok('14 storage full shows a red warning with backup button', 'storage is full' in pg.inner_text('#savebar') and 'bad' in pg.get_attribute('#savebar','class'), pg.inner_text('#savebar'))
    # theory of change page + example
    t2=ctx.new_page(); t2.on('pageerror',lambda e:errs.append(str(e))); t2.goto(U+'theory-of-change.html#ex-peace'); t2.wait_for_timeout(1500)
    ok('15 example opens on the theory of change page', t2.input_value('#title')=='Amani Witu Peace Project' and t2.evaluate("document.querySelectorAll('#ltos .lto').length")==2)
    ok('15b diagram drawn', '<svg' in t2.inner_html('#tocsvg'))
    m=b.new_page(viewport={'width':390,'height':900}); m.on('pageerror',lambda e:errs.append(str(e)))
    for u in ['generator.html','theory-of-change.html']:
        m.goto(U+u); m.wait_for_timeout(1200); ok('16 no sideways scroll on phone: '+u, m.evaluate('document.documentElement.scrollWidth')<=390)
    m.screenshot(path='/tmp/p1_m.png')
    pg.screenshot(path='/tmp/p1_d.png')
    ok('17 no script errors', not errs, errs[:3])
    b.close()
print(f"\n{sum(r for _,r in res)}/{len(res)} passed")
sys.exit(0 if all(r for _,r in res) else 1)
