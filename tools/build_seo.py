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
# Netlify serves page.html at /page, so canonical and sitemap addresses drop ".html".
def clean(name): return (SITE + "/") if name == "index.html" else f"{SITE}/{name[:-5]}"
SKIP = {"404.html", "pass-success.html"}       # not for search engines (they carry noindex)
BLOCK = re.compile(r"\n?<!-- seo:start.*?<!-- seo:end -->\n?", re.S)
OLD = re.compile(r'\n?<(?:meta (?:property="og:[^"]+"|name="twitter:[^"]+")[^>]*|link rel="canonical"[^>]*)>', re.I)
a = lambda s: html.escape(s, quote=True)

def text(s):
    s = re.sub(r"<[^>]+>", " ", s)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()

def prices():
    """Prices, names, AI limits and team price read from netlify/lib/plans.mjs (what Paystack charges)."""
    js = (ROOT / "netlify" / "lib" / "plans.mjs").read_text(encoding="utf-8")
    out = {}
    for plan in ("sprint", "monthly"):
        line = re.search(r"^\s*" + plan + r":\s*\{.*$", js, re.M).group(0)
        g = lambda pat: re.search(pat, line).group(1)
        out[plan] = {"name": g(r"name:\s*'([^']+)'"), "ai": int(g(r"ai:\s*(\d+)")),
                     "KES": int(g(r"\bKES:\s*(\d+)")) // 100, "USD": int(g(r"\bUSD:\s*(\d+)")) // 100,
                     "regular": {"KES": int(g(r"regular:\s*\{KES:\s*(\d+)")) // 100, "USD": int(g(r"regular:\s*\{KES:\s*\d+,\s*USD:\s*(\d+)")) // 100}}
    t = re.search(r"TEAM\s*=\s*\{name:\s*'([^']+)',\s*KES:\s*(\d+),\s*USD:\s*(\d+)", js)
    out["team"] = {"name": t.group(1), "KES": int(t.group(2)), "USD": int(t.group(3))}
    return out

FEATURES = [
    "Online logframe builder (works in the browser and offline)",
    "Free tier: unlimited in-browser drafting, matrix view, quality check, 1 saved project and theory of change preview",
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

# Tool pages get their own SoftwareApplication entry (name, features) besides the home page's.
TOOLS = {
    "generator.html": ("LogframeKit Logframe Builder", ["Logframe builder with standard, EU, FCDO and USAID formats", "SMART indicator suggestions with baselines and numeric targets", "Quality check", "Gantt work plan, PIRS and risk register", "Word, Excel and PDF downloads"]),
    "theory-of-change.html": ("LogframeKit Theory of Change Maker", ["Theory of change diagrams: results chain, outcome tree, logic model and staircase pathway", "PNG and SVG downloads", "Theory of change narrative and if-then statement", "AI draft from a concept note", "One or two outcome levels"]),
    "pirs-generator.html": ("LogframeKit PIRS Generator", ["USAID-style Performance Indicator Reference Sheets for every indicator", "Definitions, data collection plan, baselines, targets and data quality", "Editable fields saved with the project", "Word and PDF downloads"]),
    "report-to-logframe.html": ("LogframeKit AI Report to Logframe", ["AI draft of a logframe and theory of change from a PDF, Word or text concept note or report", "SMART indicators, assumptions, causal pathways and narrative", "Review and edit before saving", "Up to 3 AI drafts with the 48-hour Sprint Pass, 12 per 30-day Pro month"]),
}

def offers():
    p = prices()
    if not CFG.get("launch_offer", True):
        # Founder's offer over: search engines get the regular prices.
        for k in ("sprint", "monthly"):
            p[k]["KES"], p[k]["USD"] = p[k]["regular"]["KES"], p[k]["regular"]["USD"]
    out = [{"@type": "Offer", "name": "Free", "price": "0", "priceCurrency": "KES", "description": "Build and edit logframes and theories of change in the browser."}]
    for cur in ("KES", "USD"):
        out.append({"@type": "Offer", "name": p["sprint"]["name"], "price": str(p["sprint"][cur]), "priceCurrency": cur,
                    "description": f"One payment for 48 hours of Pro: Word, Excel and PDF exports, EU/FCDO/USAID templates, unlimited projects, Gantt work plan, PIRS, risk register and up to {p['sprint']['ai']} AI report-to-logframe drafts. " + (f"Founder's launch offer for the first 25 buyers (regular price {p['sprint']['regular'][cur]} {cur})." if CFG.get("launch_offer", True) else "")})
    for cur in ("KES", "USD"):
        out.append({"@type": "Offer", "name": p["monthly"]["name"], "price": str(p["monthly"][cur]), "priceCurrency": cur,
                    "description": f"All Pro features for 30 days with up to {p['monthly']['ai']} AI report-to-logframe drafts; renews automatically on cards, manually on M-Pesa. " + (f"Founder's launch offer for the first 25 buyers (regular price {p['monthly']['regular'][cur]} {cur} per month)." if CFG.get("launch_offer", True) else ""),
                    "priceSpecification": {"@type": "UnitPriceSpecification", "price": str(p["monthly"][cur]), "priceCurrency": cur, "billingDuration": "P1M"}})
    for cur in ("KES", "USD"):
        out.append({"@type": "Offer", "name": p["team"]["name"], "price": str(p["team"][cur]), "priceCurrency": cur,
                    "description": "Multi-user team packs and custom donor templates for organisations. Contact us to order.",
                    "priceSpecification": {"@type": "UnitPriceSpecification", "price": str(p["team"][cur]), "priceCurrency": cur, "billingDuration": "P1M"}})
    return out

def faq(page_html):
    """FAQPage from the questions visible in a data-faq block (skipped if the page already has its own)."""
    if '"FAQPage"' in page_html:
        return None
    m = re.search(r"<div data-faq>(.*?)</div>\s*(?:<h2|</div>|</section>)", page_html, re.S)
    qa = re.findall(r"<details><summary>(.*?)</summary>(.*?)</details>", m.group(1), re.S) if m else []
    return {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": text(q), "acceptedAnswer": {"@type": "Answer", "text": text(a_)}} for q, a_ in qa]} if qa else None

def page_jsonld(fname, page_html, desc):
    graph = []
    if fname in TOOLS:
        name, feats = TOOLS[fname]
        graph.append({"@type": "SoftwareApplication", "name": name, "url": clean(fname), "applicationCategory": "BusinessApplication",
                      "operatingSystem": "Web browser", "description": desc, "featureList": feats, "offers": offers(),
                      "publisher": {"@type": "Organization", "name": "LogframeKit", "url": SITE + "/"}})
    f = faq(page_html)
    if f:
        f["@id"] = clean(fname) + "#faq"; graph.append(f)
    return ('<script type="application/ld+json">\n' + json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, indent=1) + "\n</script>") if graph else ""

def home_jsonld(page_html, desc):
    org = {"@type": "Organization", "@id": SITE + "/#org", "name": "LogframeKit", "url": SITE + "/", "logo": SITE + "/assets/icon-512.png"}
    if CFG.get("email") and "yourdomain" not in CFG["email"]:
        org["email"] = CFG["email"]
    app = {"@type": "SoftwareApplication", "@id": SITE + "/#app", "name": "LogframeKit", "url": SITE + "/",
           "applicationCategory": "BusinessApplication", "applicationSubCategory": "Monitoring and evaluation (M&E) software",
           "operatingSystem": "Web browser (Windows, macOS, Linux, Android, iOS)", "image": OG_IMAGE, "description": desc,
           "featureList": FEATURES, "offers": offers(), "publisher": {"@id": SITE + "/#org"}, "inLanguage": "en"}
    site = {"@type": "WebSite", "@id": SITE + "/#site", "name": "LogframeKit", "url": SITE + "/", "publisher": {"@id": SITE + "/#org"}}
    graph = [org, site, app]
    f = faq(page_html)
    if f:
        f["@id"] = SITE + "/#faq"; graph.append(f)
    return '<script type="application/ld+json">\n' + json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, indent=1) + "\n</script>"

def block(fname, s):
    title = text(re.search(r"<title>(.*?)</title>", s, re.S).group(1))
    m = re.search(r'<meta name="description" content="([^"]*)"', s)
    desc = html.unescape(m.group(1)) if m else ""
    url = clean(fname)
    share_title = re.sub(r"\s*\|\s*LogframeKit$", "", title)
    img = re.search(r'<img[^>]+src="(assets/examples/[^"]+\.png)"', s)
    image, alt = (f"{SITE}/{img.group(1)}", share_title) if img else (OG_IMAGE, "LogframeKit: logframes and theories of change, with AI")
    kind = "website" if fname == "index.html" or fname in TOOLS else "article"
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
    else:
        ld = page_jsonld(fname, s, desc)
        if ld: tags.append(ld)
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

urls = "\n".join(f"  <url><loc>{clean(p.name)}</loc><lastmod>{lastmod(p)}</lastmod></url>" for p in pages)
(ROOT / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}\n</urlset>\n', encoding="utf-8")
(ROOT / "robots.txt").write_text("User-agent: *\nAllow: /\nDisallow: /pass-success.html\nDisallow: /tools/\nDisallow: /tests/\nDisallow: /api/\n\n" + f"Sitemap: {SITE}/sitemap.xml\n", encoding="utf-8")
print(f"SEO tags written to {len(pages)} pages; sitemap.xml has {len(pages)} URLs; site: {SITE}")
