"""Search and sharing tags for every page, plus sitemap.xml and robots.txt.

    python3 tools/build_seo.py          (run after build_pages.py and build_legal.py)

For each page it writes one managed block in <head> (between <!-- seo:start --> and <!-- seo:end -->):
canonical URL, Open Graph and Twitter/X card tags (used by WhatsApp, LinkedIn, Facebook, X and email
previews) built from the page's own <title> and meta description. The home page also gets JSON-LD:
SoftwareApplication (features and prices, read from netlify/lib/plans.mjs), WebSite, Organization and an
FAQPage built from the questions visible on the page, so the markup always matches what visitors see.
The site address comes from "site_url" in tools/site_config.json.
"""
import datetime, html, json, pathlib, re, subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "tools" / "site_config.json").read_text(encoding="utf-8"))
SITE = CFG["site_url"].rstrip("/")
OG_IMAGE = SITE + "/assets/og-image.png"
SKIP = {"404.html", "pass-success.html"}       # not for search engines (they carry noindex)
BLOCK = re.compile(r"\n?<!-- seo:start.*?<!-- seo:end -->\n?", re.S)
OLD = re.compile(r'\n?<(?:meta (?:property="og:[^"]+"|name="twitter:[^"]+")[^>]*|link rel="canonical"[^>]*)>', re.I)
a = lambda s: html.escape(s, quote=True)

def text(s):
    s = re.sub(r"<[^>]+>", " ", s)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()

def prices():
    js = (ROOT / "netlify" / "lib" / "plans.mjs").read_text(encoding="utf-8")
    out = {}
    for plan in ("pass", "monthly"):
        m = re.search(plan + r":\s*\{[^}]*?KES:\s*(\d+),\s*USD:\s*(\d+)", js)
        out[plan] = {"KES": int(m.group(1)) // 100, "USD": int(m.group(2)) // 100}
    return out

FEATURES = [
    "Online logframe builder (works in the browser and offline)",
    "AI drafts of a logframe and theory of change from a PDF or Word concept note, proposal or report",
    "SMART indicator suggestions from SDG, WHO/UNICEF, World Vision, USAID and CRS sources, with baselines and numeric targets",
    "Theory of change diagrams in four templates (PNG and SVG)",
    "Gantt chart activity work plan (Excel and Word)",
    "USAID-style Performance Indicator Reference Sheets (PIRS) in Word and PDF",
    "Donor risk register with likelihood, impact and mitigation (Excel and Word)",
    "Import existing logframes from Excel and Word",
    "EU, FCDO and USAID logframe formats",
    "Word, Excel and PDF downloads",
    "Quality check for logframe logic",
]

def home_jsonld(page_html, desc):
    p = prices()
    offers = [{"@type": "Offer", "name": "Free", "price": "0", "priceCurrency": "KES", "description": "Build and edit logframes and theories of change in the browser."}]
    for cur in ("KES", "USD"):
        offers.append({"@type": "Offer", "name": "30-Day Proposal Pass", "price": str(p["pass"][cur]), "priceCurrency": cur,
                       "description": "One payment for 30 days of Pro: Word, Excel and PDF downloads, AI drafts, work plan, PIRS and risk register."})
    for cur in ("KES", "USD"):
        offers.append({"@type": "Offer", "name": "Early Bird Monthly", "price": str(p["monthly"][cur]), "priceCurrency": cur,
                       "priceSpecification": {"@type": "UnitPriceSpecification", "price": str(p["monthly"][cur]), "priceCurrency": cur, "billingDuration": "P1M"}})
    org = {"@type": "Organization", "@id": SITE + "/#org", "name": "LogframeKit", "url": SITE + "/", "logo": SITE + "/assets/icon-512.png"}
    if CFG.get("email") and "yourdomain" not in CFG["email"]:
        org["email"] = CFG["email"]
    app = {"@type": "SoftwareApplication", "@id": SITE + "/#app", "name": "LogframeKit", "url": SITE + "/",
           "applicationCategory": "BusinessApplication", "applicationSubCategory": "Monitoring and evaluation (M&E) software",
           "operatingSystem": "Web browser (Windows, macOS, Linux, Android, iOS)", "image": OG_IMAGE, "description": desc,
           "featureList": FEATURES, "offers": offers, "publisher": {"@id": SITE + "/#org"}, "inLanguage": "en"}
    site = {"@type": "WebSite", "@id": SITE + "/#site", "name": "LogframeKit", "url": SITE + "/", "publisher": {"@id": SITE + "/#org"}}
    graph = [org, site, app]
    # FAQPage from the visible questions in the "Questions" section.
    sec = re.search(r"<h2>Questions</h2>(.*?)</section>", page_html, re.S)
    qa = re.findall(r"<details><summary>(.*?)</summary>(.*?)</details>", sec.group(1), re.S) if sec else []
    if qa:
        graph.append({"@type": "FAQPage", "@id": SITE + "/#faq", "mainEntity": [
            {"@type": "Question", "name": text(q), "acceptedAnswer": {"@type": "Answer", "text": text(ans)}} for q, ans in qa]})
    return '<script type="application/ld+json">\n' + json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, indent=1) + "\n</script>"

def block(fname, s):
    title = text(re.search(r"<title>(.*?)</title>", s, re.S).group(1))
    m = re.search(r'<meta name="description" content="([^"]*)"', s)
    desc = html.unescape(m.group(1)) if m else ""
    url = SITE + "/" if fname == "index.html" else f"{SITE}/{fname}"
    share_title = re.sub(r"\s*\|\s*LogframeKit$", "", title)
    img = re.search(r'<img[^>]+src="(assets/examples/[^"]+\.png)"', s)
    image, alt = (f"{SITE}/{img.group(1)}", share_title) if img else (OG_IMAGE, "LogframeKit: logframes and theories of change, with AI")
    kind = "website" if fname in ("index.html", "generator.html", "theory-of-change.html") else "article"
    tags = [f'<link rel="canonical" href="{a(url)}">',
            f'<meta property="og:type" content="{kind}">', '<meta property="og:site_name" content="LogframeKit">',
            f'<meta property="og:title" content="{a(share_title)}">', f'<meta property="og:description" content="{a(desc)}">',
            f'<meta property="og:url" content="{a(url)}">', f'<meta property="og:image" content="{a(image)}">',
            f'<meta property="og:image:alt" content="{a(alt)}">']
    if image == OG_IMAGE:
        tags += ['<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">']
    tags += ['<meta name="twitter:card" content="summary_large_image">', f'<meta name="twitter:title" content="{a(share_title)}">',
             f'<meta name="twitter:description" content="{a(desc)}">', f'<meta name="twitter:image" content="{a(image)}">']
    if fname == "index.html":
        tags.append(home_jsonld(s, desc))
    return "<!-- seo:start (generated by tools/build_seo.py; do not edit by hand) -->\n" + "\n".join(tags) + "\n<!-- seo:end -->\n"

def lastmod(p):
    try:
        out = subprocess.run(["git", "log", "-1", "--format=%cs", "--", p.name], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        return out or datetime.date.today().isoformat()
    except Exception:
        return datetime.date.today().isoformat()

pages = []
for p in sorted(ROOT.glob("*.html")):
    s = p.read_text(encoding="utf-8")
    if p.name in SKIP or 'name="robots" content="noindex' in s:
        continue
    s = BLOCK.sub("\n", s)
    s = OLD.sub("", s)
    s = s.replace("</head>", block(p.name, s) + "</head>", 1)
    s = re.sub(r"\n{3,}(<!-- seo:start)", r"\n\1", s)
    p.write_text(s, encoding="utf-8")
    pages.append(p)

urls = "\n".join(f"  <url><loc>{SITE + '/' if p.name == 'index.html' else SITE + '/' + p.name}</loc><lastmod>{lastmod(p)}</lastmod></url>" for p in pages)
(ROOT / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}\n</urlset>\n', encoding="utf-8")
(ROOT / "robots.txt").write_text("User-agent: *\nAllow: /\nDisallow: /pass-success.html\nDisallow: /tools/\nDisallow: /tests/\nDisallow: /api/\n\n" + f"Sitemap: {SITE}/sitemap.xml\n", encoding="utf-8")
print(f"SEO tags written to {len(pages)} pages; sitemap.xml has {len(pages)} URLs; site: {SITE}")
