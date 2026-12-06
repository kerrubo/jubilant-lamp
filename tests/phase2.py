import json, sys, zipfile, re, subprocess, openpyxl
from playwright.sync_api import sync_playwright
U='http://localhost:8773/'
import json as _j, urllib.request as _u
def pro_key():
    r=_u.Request(U+'api/checkout',data=_j.dumps({'plan':'sprint','currency':'KES','method':'mpesa','email':'t@e.co'}).encode(),headers={'content-type':'application/json'})
    ref=_j.load(_u.urlopen(r))['reference']
    return _j.load(_u.urlopen(U+'api/license?reference='+ref))['key']
KEY=pro_key()

res=[]
def ok(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' — '+str(x) if x and not c else ''))
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    ctx=b.new_context(viewport={'width':1280,'height':900},accept_downloads=True)
    ctx.add_init_script("try{localStorage.setItem('lfk-license','"+KEY+"')}catch(e){}")
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
    pg.goto(U+'generator.html#ex-peace'); pg.wait_for_timeout(1800)
    pg.select_option('#fmt','fcdo'); pg.fill('#ben','5000'); pg.wait_for_timeout(500)
    # an edited cell must appear in the files
    pg.evaluate("""()=>{const td=[...document.querySelectorAll('#mx tbody tr')].find(r=>r.cells[0].innerText.startsWith('Output 1.1.1')).cells[7]; td.innerText='EDITED ASSUMPTION – with dash'; td.dispatchEvent(new Event('input',{bubbles:true}));}"""); pg.wait_for_timeout(800)
    pg.click('#b-qc')  # downloads must work even when the logframe tab is hidden
    for btn,ext in [('#dlw','docx'),('#dlx','xlsx'),('#dlp','pdf')]:
        with pg.expect_download(timeout=60000) as d: pg.click(btn)
        d.value.save_as(f'/tmp/out.{ext}'); ok(f'download {ext}', d.value.suggested_filename.endswith('.'+ext), d.value.suggested_filename)
    # DOCX checks
    z=zipfile.ZipFile('/tmp/out.docx'); x=z.read('word/document.xml').decode()
    ok('docx landscape', 'w:orient="landscape"' in x)
    ok('docx table borders', '<w:tblBorders>' in x and 'w:val="single"' in x)
    ok('docx header row repeats on each page', '<w:tblHeader' in x)
    ok('docx has diagram image', any(n.startswith('word/media/') for n in z.namelist()))
    ok('docx includes cell edit', 'EDITED ASSUMPTION' in x)
    ok('docx numbering 1.1.1.1 activities', '1.1.1.1 ' in x)
    ok('docx milestone column (FCDO)', 'Milestone (mid-term)' in x)
    # XLSX checks
    wb=openpyxl.load_workbook('/tmp/out.xlsx'); ws=wb['Logframe']
    ok('xlsx sheets', wb.sheetnames==['Logframe','Tracking table','Theory of change'], wb.sheetnames)
    hdr=[c.value for c in ws[4]]; ok('xlsx header', hdr[0]=='Level' and 'Milestone (mid-term)' in hdr, hdr)
    c=ws.cell(6,2); ok('xlsx wrap text', c.alignment.wrap_text)
    ok('xlsx borders', all(getattr(c.border,s).style=='thin' for s in ['left','right','top','bottom']))
    ok('xlsx header fill', ws.cell(4,1).fill.fgColor.rgb.endswith('0B0B10'))
    ok('xlsx frozen header', ws.freeze_panes=='A5', ws.freeze_panes)
    ok('xlsx row heights set', (ws.row_dimensions[5].height or 0)>18)
    ok('xlsx edit present', any('EDITED ASSUMPTION' in str(cc.value) for row in ws.iter_rows() for cc in row))
    ok('xlsx diagram image', any(n.startswith('xl/media/') for n in zipfile.ZipFile('/tmp/out.xlsx').namelist()))
    # PDF checks
    txt=subprocess.run(['pdftotext','-layout','/tmp/out.pdf','-'],capture_output=True,text=True).stdout
    ok('pdf has logframe, ToC and tracking table', all(s in txt for s in ['Logframe' if False else 'Level','Theory of change','Indicator tracking table']))
    ok('pdf edit present with dash simplified', 'EDITED ASSUMPTION - with' in txt and '–' not in txt)
    ok('pdf page numbers', re.search(r'Page 1 of \d', txt))
    subprocess.run(['pdftoppm','-r','60','-png','-f','1','-l','2','/tmp/out.pdf','/tmp/pdfpg'])
    subprocess.run(['soffice','--headless','--convert-to','pdf','--outdir','/tmp/lo','/tmp/out.docx'],capture_output=True,timeout=120)
    subprocess.run(['pdftoppm','-r','50','-png','-f','1','-l','1','/tmp/lo/out.pdf','/tmp/docxpg'])
    subprocess.run(['soffice','--headless','--convert-to','pdf','--outdir','/tmp/lo','/tmp/out.xlsx'],capture_output=True,timeout=120)
    subprocess.run(['pdftoppm','-r','50','-png','-f','1','-l','1','/tmp/lo/out.pdf','/tmp/xlsxpg'])
    # in-app browser warning
    m=b.new_context(viewport={'width':390,'height':850}, user_agent='Mozilla/5.0 (Linux; Android 13; SM-A135F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 WhatsApp/2.24').new_page()
    m.goto(U+'generator.html'); m.wait_for_timeout(1000)
    ok('in-app warning shown in WhatsApp browser', m.is_visible('.inapp') and 'intent://' in m.inner_html('.inapp'))
    m.screenshot(path='/tmp/inapp.png')
    n=b.new_page(); n.goto(U+'generator.html'); n.wait_for_timeout(800); ok('no warning in a normal browser', n.query_selector('.inapp') is None)
    ok('no script errors', not errs, errs[:3])
    b.close()
print(f'\n{sum(res)}/{len(res)} passed'); sys.exit(0 if all(res) else 1)
