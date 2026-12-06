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
ok('S6 one canonical per page, absolute, matching its address', all(pages[f].count('rel="canonical"')==1 and (f'href="{SITE}/{f}"' in pages[f] or (f=='index.html' and f'href="{SITE}/"' in pages[f])) for f in idx))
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
ok('S11 offers: Free, Pass 500 KES / $7, Monthly 500 KES / $9', {('Free','0','KES'),('30-Day Proposal Pass','500','KES'),('30-Day Proposal Pass','7','USD'),('Early Bird Monthly','500','KES'),('Early Bird Monthly','9','USD')}<=offers, offers)
fl=' '.join(T['SoftwareApplication']['featureList'])
ok('S12 feature list covers AI, SMART, Gantt, PIRS, risk, EU/FCDO/USAID, Word/Excel/PDF', all(k in fl for k in ['AI','SMART','Gantt','PIRS','risk register','EU, FCDO and USAID','Word, Excel and PDF']))
vis=re.findall(r'<details><summary>(.*?)</summary>',re.search(r'<h2>Questions</h2>(.*?)</section>',pages['index.html'],re.S).group(1))
ok('S13 FAQPage matches the visible questions', [q['name'] for q in T['FAQPage']['mainEntity']]==[html.unescape(re.sub('<[^>]+>','',v)) for v in vis])
ok('S14 FAQ includes the PDF concept note and EU/USAID/FCDO questions', any('PDF concept note' in q['name'] for q in T['FAQPage']['mainEntity']) and any('FCDO' in q['name'] for q in T['FAQPage']['mainEntity']))
ok('S15 no fake ratings or reviews in structured data', 'aggregateRating' not in pages['index.html'] and '"review"' not in pages['index.html'])
sm=open(ROOT+'sitemap.xml').read(); locs=re.findall(r'<loc>(.*?)</loc>',sm)
ok('S16 sitemap lists every indexable page and nothing else', len(locs)==len(idx) and all(any(l.endswith('/'+f) or (f=='index.html' and l==SITE+'/') for l in locs) for f in idx))
rb=open(ROOT+'robots.txt').read(); ok('S17 robots.txt points to the sitemap and hides private paths', f'Sitemap: {SITE}/sitemap.xml' in rb and 'Disallow: /tools/' in rb and 'Disallow: /api/' in rb)
from PIL import Image
ok('S18 share image is 1200×630', Image.open(ROOT+'assets/og-image.png').size==(1200,630))
h=' '.join(re.findall(r'<h[23][^>]*>(.*?)</h[23]>',pages['index.html']))
ok('S19 home headings name the key features', all(k in h for k in ['AI drafts','Gantt work plan','PIRS','Risk register','Import from Excel or Word','EU, FCDO and USAID','Word, Excel and PDF']), h[:300])
ok('S20 home title mentions AI logframe builder and theory of change', 'AI Logframe Builder' in titles['index.html'] and 'Theory of Change' in titles['index.html'])
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8773/index.html'); pg.wait_for_timeout(500)
    pg.click('text=Draft from a report (AI)'); pg.wait_for_selector('dialog.ai[open]', timeout=8000)
    ok('S21 home "Draft from a report (AI)" opens the AI window in the builder', pg.evaluate("document.querySelector('dialog.ai').open"))
    ok('S22 no page errors', not errs, errs[:3]); b.close()
print(f'\n{sum(R)}/{len(R)} passed')
