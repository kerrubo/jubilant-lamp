"""Builds one indicator page per sector from data/indicators.json, plus sitemap.xml.

Run from the repository root after changing data/indicators.json:
    python3 tools/build_pages.py

Set SITE_URL below once the domain is live (e.g. "https://logframekit.com")
so the sitemap and canonical links use it. Leave it empty to skip them.
"""
import html, json, pathlib

SITE_URL = ""  # canonical links and sitemap.xml are now written by tools/build_seo.py

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "data" / "indicators.json").read_text(encoding="utf-8"))
EXAMPLES = json.loads((ROOT / "data" / "toc-examples.json").read_text(encoding="utf-8"))
EMAIL = json.loads((ROOT / "tools" / "site_config.json").read_text(encoding="utf-8"))["email"]


def out(fname, text):
    (ROOT / fname).write_text(text.replace("__EMAIL__", EMAIL), encoding="utf-8")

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
             ("theory-of-change.html", "Theory of change"), ("guides.html", "Guides"),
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
  <a class="brand" href="index.html"><i>LK</i>LogframeKit<small>Logframes and theories of change</small></a>
  <nav>{nav("indicators.html")}</nav>
</header>
<section class="band head"><div class="in">
  <p class="mute"><a href="indicators.html">Indicator bank</a> › {e(title)}</p>
  <h1>{e(title)} for your logframe</h1>
  <p>{e(intro)}</p>
  <div class="row"><a class="btn pri" href="generator.html#{key}">Start a logframe with these indicators</a><a class="btn" href="{EXAMPLES[key]['page']}">See a theory of change example</a><span class="mute">{n} indicators</span></div>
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
  <span><a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a> · <a href="refund-policy.html">Refunds</a> · <a href="report-to-logframe.html">AI report to logframe</a> · <a href="pirs-generator.html">PIRS generator</a> · <a href="guides.html">Guides</a> · <a href="generator.html">Logframe builder</a> · <a href="theory-of-change.html">Theory of change</a> · Contact: <a href="mailto:__EMAIL__" data-contact>__EMAIL__</a></span>
</footer>
<script src="assets/common.js"></script>
<script>document.getElementById('yr').textContent=new Date().getFullYear();</script>
</body>
</html>
"""



# ---------- theory of change example pages ----------
def head(title, desc, fname, extra=""):
    canonical = f'<link rel="canonical" href="{SITE_URL}/{fname}">\n' if SITE_URL else ""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc[:158])}">
{canonical}<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="assets/icon-192.png">
<meta name="theme-color" content="#00a862">
<link rel="stylesheet" href="assets/site.css">
{extra}</head>
<body>
<header class="top">
  <a class="brand" href="index.html"><i>LK</i>LogframeKit<small>Logframes and theories of change</small></a>
  <nav>{nav("guides.html")}</nav>
</header>
"""


FOOT = """<footer class="band foot">
  <span>© <span id="yr"></span> LogframeKit</span>
  <span><a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a> · <a href="refund-policy.html">Refunds</a> · <a href="report-to-logframe.html">AI report to logframe</a> · <a href="pirs-generator.html">PIRS generator</a> · <a href="guides.html">Guides</a> · <a href="generator.html">Logframe builder</a> · <a href="theory-of-change.html">Theory of change</a> · Contact: <a href="mailto:__EMAIL__" data-contact>__EMAIL__</a></span>
</footer>
<script src="assets/common.js"></script>
<script>document.getElementById('yr').textContent=new Date().getFullYear();</script>
</body>
</html>
"""
EX_CSS = """<style>
.head{background:var(--mist);border-bottom:1px solid var(--line)}
.head .in,.body .in{display:grid;gap:14px}
.head h1{font-size:clamp(30px,4vw,46px)}
.head p{max-width:72ch}
.body h2{font-size:clamp(22px,2.6vw,28px);margin-top:18px}
.body ul,.body ol{margin:0;padding-left:1.3em;display:grid;gap:6px}
figure{margin:0;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#fff}
figure img{display:block;width:100%;height:auto}
figcaption{font-size:13px;color:var(--mute);padding:10px 14px;border-top:1px solid var(--line);background:var(--bg)}
.path{display:grid;gap:14px}
.path section{border:1px solid var(--line);border-radius:12px;padding:16px;display:grid;gap:8px}
.path h3{font-size:18px}
.others{display:flex;flex-wrap:wrap;gap:10px}
.others a{border:1px solid var(--line);border-radius:999px;padding:8px 14px;text-decoration:none;font-weight:500;color:var(--ink)}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px}
.cards a{display:grid;gap:8px;border:1px solid var(--line);border-radius:12px;overflow:hidden;text-decoration:none;color:var(--ink);background:var(--bg)}
.cards img{width:100%;height:190px;object-fit:cover;object-position:top left;background:#fff;border-bottom:1px solid var(--line)}
.cards div{padding:4px 16px 16px;display:grid;gap:6px}
.cards strong{font:600 18px "Space Grotesk",sans-serif}
</style>
"""
TPLN = {"chain": "results chain", "tree": "outcome tree", "logic": "logic model", "stairs": "staircase pathway"}


def lines(s):
    return [x.strip() for x in str(s or "").split("\n") if x.strip()]


def lc(s):
    return s[:1].lower() + s[1:] if s else s


def joinl(a):
    return a[0] if len(a) == 1 else ", ".join(a[:-1]) + " and " + a[-1] if a else ""


def example_page(key, ex):
    p = ex["project"]; two = p.get("olv") == "two"
    ltos = lines(p.get("lto")); asm = lines(p.get("asm"))
    oc_word = "Intermediate outcome" if two else "Outcome"
    groups = [[] for _ in (ltos if two else [0])]
    for i, o in enumerate(p["ocs"]):
        k = int(o.get("l") or 0) if two else 0
        groups[k if k < len(groups) else 0].append(i)
    nums = {}
    for k, g in enumerate(groups):
        for m, i in enumerate(g):
            nums[i] = f"{k+1}.{m+1}" if two else str(i + 1)
    blocks = []
    for k, g in enumerate(groups):
        inner = ""
        for i in g:
            o = p["ocs"][i]
            inner += (f'<section><h3>{oc_word} {nums[i]}: {e(o["o"])}</h3>'
                      f'<p class="mute">Outputs</p><ul>{"".join(f"<li>{e(x)}</li>" for x in lines(o["p"]))}</ul>'
                      f'<p class="mute">Activities</p><ul>{"".join(f"<li>{e(x)}</li>" for x in lines(o["a"]))}</ul></section>')
        if two:
            blocks.append(f'<section style="border-color:var(--g)"><h3>Long-term outcome {k+1}: {e(ltos[k])}</h3><div class="path">{inner}</div></section>')
        else:
            blocks.append(inner)
    stmt = []
    for k, g in enumerate(groups):
        for i in g:
            o = p["ocs"][i]
            stmt.append(f"<p><strong>{oc_word} {nums[i]}.</strong> If we {e(lc(joinl([lc(x) for x in lines(o['a'])])))}, then {e(joinl([lc(x) for x in lines(o['p'])]))}. If these outputs are delivered, then we expect {e(lc(o['o']))}.</p>")
        if two:
            stmt.append(f"<p><strong>Long-term outcome {k+1}.</strong> If {e(joinl([lc(p['ocs'][i]['o']) for i in g]))} {'are' if len(g) > 1 else 'is'} achieved, then over time we expect {e(lc(ltos[k]))}.</p>")
    stmt.append(f"<p><strong>Overall.</strong> If these {'long-term outcomes' if two else 'outcomes'} are achieved, they will contribute to {e(lc(p['goal']))}, provided that {e(lc(joinl([lc(a) for a in asm[-2:]])))}.</p>")
    others = "".join(f'<a href="{x["page"]}">{e(x["name"])}</a>' for k2, x in EXAMPLES.items() if k2 != key)
    sector_page = PAGES[key][0]
    title = f'{ex["name"]} theory of change example (with diagram) | LogframeKit'
    desc = f'Theory of change example for a {ex["name"].lower()} project: {ex["intro"]}'
    alt = f'Theory of change diagram ({TPLN[ex["tpl"]]}) for {p["title"]}: activities lead to outputs, {"intermediate and long-term outcomes" if two else "outcomes"} and the goal, {lc(p["goal"])}.'
    body = f"""<section class="band head"><div class="in">
  <p class="mute"><a href="guides.html">Guides</a> › <a href="theory-of-change-examples.html">Theory of change examples</a> › {e(ex["name"])}</p>
  <h1>{e(ex["name"])} theory of change example</h1>
  <p>{e(ex["intro"])}</p>
  <p class="note">Illustrative example: a fictional project written to show the method. Adapt it to your own context and evidence.</p>
  <div class="row"><a class="btn pri" href="theory-of-change.html#ex-{key}">Open this example in the theory of change maker</a><a class="btn" href="assets/examples/{key}.png" download="{key}-theory-of-change-example.png">Download the diagram (PNG)</a></div>
</div></section>
<main class="band body"><div class="in">
<figure><img src="assets/examples/{key}.png" alt="{e(alt)}" width="1200" loading="eager"><figcaption>{e(p["title"])}, drawn as a {TPLN[ex["tpl"]]}. Other styles are available in the maker.</figcaption></figure>
<h2>The pathway, step by step</h2>
<p><strong>Goal:</strong> {e(p["goal"])}</p>
<div class="path">{"".join(blocks)}</div>
<h2>Assumptions</h2>
<ul>{"".join(f"<li>{e(a)}</li>" for a in asm)}</ul>
<h2>Theory of change statement</h2>
{"".join(stmt)}
<h2>Turn it into a logframe</h2>
<p>A theory of change explains why change happens; a logframe adds indicators, targets and means of verification. Open this example in the <a href="generator.html#ex-{key}">logframe builder</a> to get standard indicators for each level, or browse the <a href="{sector_page}">{e(PAGES[key][1].lower())}</a>. Not sure which you need? Read <a href="theory-of-change-vs-logframe.html">theory of change vs logframe</a>.</p>
<h2>More theory of change examples</h2>
<div class="others">{others}</div>
<p class="note">New to theories of change? Start with <a href="how-to-write-a-theory-of-change.html">how to write a theory of change</a>.</p>
</div></main>
"""
    return head(title, desc, ex["page"], EX_CSS) + body + FOOT


def examples_index():
    cards = "".join(f'<a href="{x["page"]}"><img src="assets/examples/{k}.png" alt="{e(x["name"])} theory of change diagram example" loading="lazy" width="1200"><div><strong>{e(x["name"])}</strong><span class="mute">{e(x["intro"])}</span></div></a>' for k, x in EXAMPLES.items())
    body = f"""<section class="band head"><div class="in">
  <p class="mute"><a href="guides.html">Guides</a> › Theory of change examples</p>
  <h1>Theory of change examples</h1>
  <p>Seven worked theory of change examples for development projects, each with a diagram, the full pathway, assumptions and an "if… then…" statement. Open any example in the theory of change maker and adapt it to your project.</p>
  <p class="note">These are illustrative, fictional projects written to show the method.</p>
  <div class="row"><a class="btn pri" href="theory-of-change.html">Make your own theory of change</a><a class="btn" href="how-to-write-a-theory-of-change.html">How to write a theory of change</a></div>
</div></section>
<main class="band body"><div class="in"><div class="cards">{cards}</div></div></main>
"""
    return head("Theory of change examples with diagrams (7 sectors) | LogframeKit",
                "Theory of change examples with diagrams for WASH, education, health, livelihoods, peacebuilding, child protection and agriculture projects.",
                "theory-of-change-examples.html", EX_CSS) + body + FOOT


for key, (fname, title, intro) in PAGES.items():
    out(fname, page(key, fname, title, intro))
    print("wrote", fname)

for key, ex in EXAMPLES.items():
    out(ex["page"], example_page(key, ex))
    print("wrote", ex["page"])
out("theory-of-change-examples.html", examples_index())
print("wrote theory-of-change-examples.html")

if SITE_URL:
    urls = ["", "generator.html", "theory-of-change.html", "terms.html", "refund-policy.html", "privacy.html", "guides.html", "how-to-write-a-logframe.html", "how-to-write-a-theory-of-change.html",
            "theory-of-change-vs-logframe.html", "theory-of-change-examples.html", "indicators.html", "privacy.html"] + [p[0] for p in PAGES.values()] + [x["page"] for x in EXAMPLES.values()]
    body = "".join(f"<url><loc>{SITE_URL}/{u}</loc></url>" for u in urls)
    (ROOT / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>\n', encoding="utf-8")
    print("wrote sitemap.xml")
else:
    print("SITE_URL not set: sitemap.xml skipped")
