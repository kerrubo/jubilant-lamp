"""Builds one indicator page per sector from data/indicators.json, plus sitemap.xml.

Run from the repository root after changing data/indicators.json:
    python3 tools/build_pages.py

Set SITE_URL below once the domain is live (e.g. "https://logframekit.com")
so the sitemap and canonical links use it. Leave it empty to skip them.
"""
import html, json, pathlib

SITE_URL = ""  # e.g. "https://logframekit.com"

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "data" / "indicators.json").read_text(encoding="utf-8"))

PAGES = {
    "wash": ("wash-indicators.html", "WASH indicators",
             "Standard water, sanitation and hygiene indicators for logframes and M&E plans, based on the SDGs, the WHO/UNICEF Joint Monitoring Programme service ladders and US foreign assistance indicators. Use them for water supply, sanitation, CLTS, hygiene promotion and WASH in schools projects."),
    "edu": ("education-indicators.html", "Education indicators",
            "Standard education indicators for logframes, covering learning outcomes, completion, early childhood participation, attendance, teaching quality and school infrastructure, drawn from SDG 4, World Vision's child well-being compendium and US foreign assistance indicators."),
    "health": ("health-nutrition-indicators.html", "Health and nutrition indicators",
               "Standard health and nutrition indicators for logframes: child nutrition, immunisation, maternal health, infant and young child feeding, childhood illness and family planning, drawn from the SDGs, WHO/UNICEF, World Vision and DHS/MICS survey modules."),
    "liv": ("livelihoods-indicators.html", "Livelihoods and economic empowerment indicators",
            "Standard livelihoods indicators for logframes: income, enterprise, savings groups, youth employment, financial inclusion and women's economic empowerment, drawn from the SDGs, WFP and US foreign assistance gender indicators."),
    "peace": ("peacebuilding-indicators.html", "Peacebuilding and social cohesion indicators",
              "Standard peace, conflict and social cohesion indicators for logframes: safety, trust, dispute resolution, inclusive decision-making, discrimination and early warning, drawn from SDG 16, the CRS Social Cohesion Indicators Bank, Kenya's Social Cohesion Index and US foreign assistance peace and reconciliation indicators."),
    "cp": ("child-protection-indicators.html", "Child protection indicators",
           "Standard child protection indicators for logframes: violent discipline, child marriage, FGM, birth registration, case management, positive parenting and psychosocial support, drawn from the SDGs, the Child Protection Minimum Standards and World Vision's child well-being compendium."),
    "agri": ("agriculture-food-security-indicators.html", "Agriculture and food security indicators",
             "Standard agriculture and food security indicators for logframes: food insecurity (FIES), Food Consumption Score, dietary diversity, coping strategies, yields, adoption of improved practices and market access, drawn from the SDGs, WFP, FAO and US foreign assistance indicators."),
}
LEVELS = [("goal", "Goal / impact indicators"), ("outcome", "Outcome indicators"), ("output", "Output indicators")]
CP = "Common practice"
e = lambda s: html.escape(str(s or ""), quote=True)


def fx(t):
    return t.replace("{g}", "target group").replace("{l}", "the project area")


def nav(current=""):
    links = [("index.html", "Home"), ("generator.html", "Logframe builder"),
             ("theory-of-change.html", "Theory of change"),
             ("how-to-write-a-logframe.html", "How to write a logframe"),
             ("indicators.html", "Indicators"), ("index.html#pricing", "Pricing")]
    return "".join(f'<a href="{h}"{" aria-current=\"page\"" if h == current else ""}>{t}</a>' for h, t in links)


def page(key, fname, title, intro):
    lib = DATA["lib"][key]
    n = sum(len(lib[l]) for l, _ in LEVELS)
    canonical = f'<link rel="canonical" href="{SITE_URL}/{fname}">\n' if SITE_URL else ""
    tables = []
    for lv, heading in LEVELS:
        rows = "".join(
            f"<tr><td>{e(fx(it['t']))}</td><td>{'Percentage' if it['u'] == '%' else 'Number'}</td>"
            f"<td>{e(it.get('d'))}</td><td>{e(it.get('s'))}</td><td>{e(it.get('f'))}</td>"
            f"<td><span class=\"src\">{e(it.get('src'))}</span></td></tr>" for it in lib[lv])
        tables.append(f'<h2>{heading}</h2><div class="scroll"><table class="stack"><thead><tr><th>Indicator</th><th>Unit</th>'
                      f'<th>Disaggregation</th><th>Data source</th><th>Frequency</th><th>Standard / source</th></tr></thead>'
                      f'<tbody>{rows}</tbody></table></div>')
    others = "".join(f'<a href="{f}">{e(t)}</a>' for k, (f, t, _) in PAGES.items() if k != key)
    assume = "".join(f"<li>{e(a)}</li>" for a in lib["assume"])
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)} for logframes and M&amp;E plans | LogframeKit</title>
<meta name="description" content="{e(intro[:155])}">
{canonical}<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="assets/icon-192.png">
<meta name="theme-color" content="#00a862">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/site.css">
<style>
.head{{background:var(--mist);border-bottom:1px solid var(--line)}}
.head .in,.body .in{{display:grid;gap:14px}}
.head h1{{font-size:clamp(30px,4vw,46px)}}
.head p{{max-width:72ch}}
.body h2{{font-size:clamp(22px,2.6vw,28px);margin-top:18px}}
.body ul{{margin:0;padding-left:1.2em;display:grid;gap:6px}}
.others{{display:flex;flex-wrap:wrap;gap:10px}}
.others a{{border:1px solid var(--line);border-radius:999px;padding:8px 14px;text-decoration:none;font-weight:500;color:var(--ink)}}
</style>
</head>
<body>
<header class="top">
  <a class="brand" href="index.html"><i>LK</i>LogframeKit</a>
  <nav>{nav("indicators.html")}</nav>
</header>
<section class="band head"><div class="in">
  <p class="mute"><a href="indicators.html">Indicator bank</a> › {e(title)}</p>
  <h1>{e(title)} for your logframe</h1>
  <p>{e(intro)}</p>
  <div class="row"><a class="btn pri" href="generator.html#{key}">Start a logframe with these indicators</a><span class="mute">{n} indicators</span></div>
</div></section>
<main class="band body"><div class="in">
{''.join(tables)}
<h2>Common assumptions</h2>
<ul>{assume}</ul>
<p class="note">Indicator names are shortened or adapted from their sources. "{CP}" marks widely used indicators with no single owner. Check each indicator against your donor's required list and the source's own definition. See <a href="indicators.html#sources">all sources</a>.</p>
<h2>Other sectors</h2>
<div class="others">{others}</div>
</div></main>
<footer class="band foot">
  <span>© <span id="yr"></span> LogframeKit</span>
  <span><a href="privacy.html">Privacy</a> · <a href="how-to-write-a-logframe.html">How to write a logframe</a> · <a href="generator.html">Logframe builder</a></span>
</footer>
<script src="assets/common.js"></script>
<script>document.getElementById('yr').textContent=new Date().getFullYear();</script>
</body>
</html>
"""


for key, (fname, title, intro) in PAGES.items():
    (ROOT / fname).write_text(page(key, fname, title, intro), encoding="utf-8")
    print("wrote", fname)

if SITE_URL:
    urls = ["", "generator.html", "theory-of-change.html", "how-to-write-a-logframe.html", "indicators.html", "privacy.html"] + [p[0] for p in PAGES.values()]
    body = "".join(f"<url><loc>{SITE_URL}/{u}</loc></url>" for u in urls)
    (ROOT / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>\n', encoding="utf-8")
    print("wrote sitemap.xml")
else:
    print("SITE_URL not set: sitemap.xml skipped")
