import os, re, json, glob, html
HERE=os.path.dirname(os.path.abspath(__file__))+'/'; ROOT=HERE+'../'
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,x=''): R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c or x=='' else '  -> '+str(x)[:300]))
SITE=json.load(open(ROOT+'tools/site_config.json'))['site_url'].rstrip('/')
pages={os.path.basename(f):open(f).read() for f in glob.glob(ROOT+'*.html')}
idx=[f for f,s in pages.items() if 'noindex' not in s]
titles={f:html.unescape(re.search(r'<title>(.*?)</title>',s,re.S).group(1)) for f,s in pages.items()}
descs={f:(re.search(r'<meta name="description" content="([^"]*)"',s) or [None,''])[1] for f,s in pages.items()}
ok('S1 every indexable page has a unique title', len({titles[f] for f in idx})==len(idx))
ok('S2 every indexable page has a unique description', all(descs[f] for f in idx) and len({descs[f] for f in idx})==len(idx), [f for f in idx if not descs[f]])
ok('S3 titles 20–95 characters', all(20<=len(titles[f])<=95 for f in idx), [(f,len(titles[f])) for f in idx if not 20<=len(titles[f])<=95])
ok('S4 descriptions 100–260 characters', all(100<=len(html.unescape(descs[f]))<=260 for f in idx), [(f,len(descs[f])) for f in idx if not 100<=len(html.unescape(descs[f]))<=260])
ok('S5 exactly one <h1> per indexable page', all(len(re.findall(r'<h1[\s>]',pages[f]))==1 for f in idx), [f for f in idx if len(re.findall(r'<h1[\s>]',pages[f]))!=1])
clean=lambda f: SITE+'/' if f=='index.html' else SITE+'/'+f[:-5]
ok('S6 one canonical per page, absolute, clean address (no .html)', all(pages[f].count('rel="canonical"')==1 and f'href="{clean(f)}"' in pages[f] for f in idx), [f for f in idx if f'href="{clean(f)}"' not in pages[f]])
need=['og:title','og:description','og:image','og:url','twitter:card']
ok('S7 share-card tags on every indexable page', all(all(t in pages[f] for t in need) for f in idx), [f for f in idx if not all(t in pages[f] for t in need)])
ok('S8 noindex pages excluded from tags', all('seo:start' not in pages[f] for f in pages if f not in idx))
lds=[]
for f in idx:
    for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>',pages[f],re.S): lds.append((f,json.loads(m)))
ok('S9 all JSON-LD is valid JSON', True)
home=[j for f,j in lds if f=='index.html'][0]['@graph']; T={g['@type']:g for g in home}
ok('S10 home: SoftwareApplication, FAQPage, WebSite, Organization', set(T)>= {'SoftwareApplication','FAQPage','WebSite','Organization'})
offers={(o['name'],o['price'],o['priceCurrency']) for o in T['SoftwareApplication']['offers']}
ok('S11 offers: Free, Sprint 350 KES / $5, Pro 750 KES / $9 a month, Team 3000 KES / $35', {('Free','0','KES'),('48-Hour Proposal Sprint Pass','350','KES'),('48-Hour Proposal Sprint Pass','5','USD'),('30-Day Continuous Pro Plan','750','KES'),('30-Day Continuous Pro Plan','9','USD'),('NGO Team / Organization','3000','KES'),('NGO Team / Organization','35','USD')}<=offers, offers)
ok('S11b offer descriptions state 48 hours / 30 days and 3 / 12 AI drafts', any('48 hours' in o.get('description','') and 'up to 3 AI' in o.get('description','') for o in T['SoftwareApplication']['offers']) and any('30 days' in o.get('description','') and 'up to 12 AI' in o.get('description','') for o in T['SoftwareApplication']['offers']))
ok('S11c no old prices left on any page', not [f for f,s_ in pages.items() if re.search(r'KSh 500|Proposal Pass \(|Early Bird|30-Day Proposal Pass|up to 10 AI', s_)], [f for f,s_ in pages.items() if re.search(r'KSh 500|Early Bird|30-Day Proposal Pass|up to 10 AI', s_)])
fl=' '.join(T['SoftwareApplication']['featureList'])
ok('S12 feature list covers AI, SMART, Gantt, PIRS, risk, EU/FCDO/USAID, Word/Excel/PDF', all(k in fl for k in ['AI','SMART','Gantt','PIRS','risk register','EU, FCDO and USAID','Word, Excel and PDF']))
vis=re.findall(r'<details><summary>(.*?)</summary>',re.search(r'<div data-faq>(.*?)</div>',pages['index.html'],re.S).group(1))
ok('S13 FAQPage matches the visible questions', [q['name'] for q in T['FAQPage']['mainEntity']]==[html.unescape(re.sub('<[^>]+>','',v)) for v in vis])
ok('S14 FAQ includes the PDF concept note and EU/USAID/FCDO questions', any('PDF concept note' in q['name'] for q in T['FAQPage']['mainEntity']) and any('FCDO' in q['name'] for q in T['FAQPage']['mainEntity']))
ok('S15 no fake ratings or reviews in structured data', 'aggregateRating' not in pages['index.html'] and '"review"' not in pages['index.html'])
sm=open(ROOT+'sitemap.xml').read(); locs=re.findall(r'<loc>(.*?)</loc>',sm)
ok('S16 sitemap lists every indexable page (clean addresses) and nothing else', sorted(locs)==sorted(clean(f) for f in idx))
rb=open(ROOT+'robots.txt').read(); ok('S17 robots.txt points to the sitemap and hides private paths', f'Sitemap: {SITE}/sitemap.xml' in rb and 'Disallow: /tools/' in rb and 'Disallow: /api/' in rb)
from PIL import Image
ok('S18 share image is 1200×630', Image.open(ROOT+'assets/og-image.png').size==(1200,630))
h=' '.join(re.findall(r'<h[23][^>]*>(.*?)</h[23]>',pages['index.html']))
ok('S19 home headings name the key features', all(k in h for k in ['AI drafts','Gantt work plan','PIRS','Risk register','Import from Excel or Word','EU, FCDO and USAID','Word, Excel and PDF']), h[:300])
ok('S20 home title mentions AI logframe builder and theory of change', 'AI Logframe Builder' in titles['index.html'] and 'Theory of Change' in titles['index.html'])
# ---- dedicated landing pages
L={'theory-of-change.html':['Theory of Change'],'pirs-generator.html':['PIRS'],'report-to-logframe.html':['AI','Logframe']}
for f,words in L.items():
    ok(f'L1 {f}: title targets its search words', all(w.lower() in titles[f].lower() for w in words), titles[f])
    s_=pages[f]; ld=[json.loads(m) for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>',s_,re.S)]
    g=[x for l in ld for x in l.get('@graph',[l])]
    fq=[x for x in g if x['@type']=='FAQPage']
    vis=re.findall(r'<details><summary>(.*?)</summary>',re.search(r'<div data-faq>(.*?)</div>',s_,re.S).group(1))
    ok(f'L2 {f}: FAQPage matches its visible questions ({len(vis)})', fq and [q['name'] for q in fq[0]['mainEntity']]==[html.unescape(re.sub('<[^>]+>','',v)) for v in vis] and len(vis)>=5)
    ok(f'L3 {f}: SoftwareApplication with offers', any(x['@type']=='SoftwareApplication' and x['offers'] for x in g))
    links=set(re.findall(r'href="([a-z0-9\-]+\.html)(#[a-z]+)?"',s_))
    ok(f'L4 {f}: links into the app', any(l[0] in ('generator.html','theory-of-change.html') and l[1] for l in links) or f=='theory-of-change.html', links)
for f in ['pirs-generator.html','report-to-logframe.html']:
    linked_from=[g for g,s_ in pages.items() if g!=f and f'href="{f}"' in s_]
    ok(f'L5 {f} linked from home, guides, ToC page and footers ({len(linked_from)} pages)', {'index.html','guides.html','theory-of-change.html'}<=set(linked_from) and len(linked_from)>=20)
broken=sorted({(f,h) for f,s_ in pages.items() for h in re.findall(r'href="([a-z0-9\-]+\.html)',s_) if not os.path.exists(ROOT+h)})
ok('L6 no broken internal links on any page', not broken, broken[:5])
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8773/index.html'); pg.wait_for_timeout(500)
    pg.click('text=Draft from a report (AI)'); pg.wait_for_selector('dialog.ai[open]', timeout=8000)
    ok('S21 home "Draft from a report (AI)" opens the AI window in the builder', pg.evaluate("document.querySelector('dialog.ai').open"))
    for path in ['pirs-generator','report-to-logframe','theory-of-change']:
        pg.goto('http://localhost:8773/'+path); ok(f'L7 /{path} (no .html) loads', pg.locator('h1').count()==1)
    pg.goto('http://localhost:8773/pirs-generator'); pg.click('.lhero a.dark'); pg.wait_for_timeout(2500)
    ok('L8 PIRS page button opens the builder on the PIRS tab', pg.get_attribute('#b-pirs','aria-selected')=='true' and pg.locator('#pirsbox details').count()>0)
    pg.goto('http://localhost:8773/report-to-logframe'); pg.click('text=Draft my theory of change'); pg.wait_for_selector('dialog.ai[open]', timeout=8000)
    ok('L9 report page opens the AI window on the theory of change page', 'theory-of-change' in pg.url)
    pg.set_viewport_size({'width':375,'height':800})
    for path in ['pirs-generator','report-to-logframe']:
        pg.goto('http://localhost:8773/'+path); pg.wait_for_timeout(300)
        ok(f'L10 /{path} fits a phone screen', pg.evaluate('document.documentElement.scrollWidth')<=375)
    ok('S22 no page errors', not errs, errs[:3]); b.close()
print(f'\n{sum(R)}/{len(R)} passed')
