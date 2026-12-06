import os
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
import base64, json, os, sys
from playwright.sync_api import sync_playwright
U='http://localhost:8773/'
files=sys.argv[1:] or sorted(os.listdir('fixtures'))
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(U+'generator.html'); pg.wait_for_timeout(1200)
    pg.evaluate("Promise.all([LF.load('assets/vendor/exceljs.min.js'),LF.load('assets/importer.js')])")
    for f in files:
        data=base64.b64encode(open(HERE+'fixtures/'+f,'rb').read()).decode()
        r=pg.evaluate("""async ([name,b64])=>{const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
          try{const {project:p,report:r}=await LFI.parse(new File([bin],name));
            const sum={olv:p.olv,fmt:p.fmt,title:p.title,goal:p.goal,ltos:p.ltos.map(l=>l.t),
              ocs:p.ocs.map(o=>({o:o.o,lto:(p.ltos.findIndex(l=>l.id===o.lto)),outs:o.outs.map(q=>({t:q.t,acts:q.acts}))})),
              rows:Object.fromEntries(Object.entries(p.rows).map(([k,v])=>[k.replace(/^[a-z][a-z0-9]+/,m=>m[0]),v]))};
            return {ok:true,sum,warn:r.warnings,skipped:r.skipped,counts:r.counts,where:r.where,cols:r.columns.map(c=>c.k+'='+c.h)}}
          catch(e){return {ok:false,err:e.name+': '+e.message}}}""",[f,data])
        print('=====',f)
        if not r['ok']: print('  ERROR', r['err']); continue
        S=r['sum']; print('  fmt',S['fmt'],'olv',S['olv'],'title',repr(S['title']),'| where',r['where'],'| cols',r['cols'])
        print('  G:',S['goal'][:70])
        for i,l in enumerate(S['ltos']): print('  LTO',i,l[:60])
        for o in S['ocs']:
            print('   OC[lto %s]: %s'%(o['lto'],o['o'][:70]))
            for q in o['outs']: print('      OUT:',q['t'][:60],'| ACTS:',q['acts'].replace(chr(10),' / ')[:120])
        print('  counts',r['counts']); print('  warn',r['warn'],'skipped',r['skipped'])
    print('pageerrors',errs); b.close()
