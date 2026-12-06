"""Draws the social share image (assets/og-image.png, 1200x630) used by WhatsApp, LinkedIn, X and email previews.
    python3 tools/render_og.py        (needs Playwright with Chromium)"""
import pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
HTML = """<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="stylesheet" href="assets/site.css"><style>
body{margin:0;width:1200px;height:630px;background:#00a862;color:#04170d;font-family:Inter,sans-serif;overflow:hidden}
.w{display:grid;grid-template-columns:600px 1fr;gap:40px;padding:56px 60px;height:100%;box-sizing:border-box}
.brand{display:flex;align-items:center;gap:14px;font:600 34px "Space Grotesk",sans-serif}
.brand i{font-style:normal;background:#04170d;color:#eafaf2;border-radius:10px;width:54px;height:54px;display:grid;place-items:center;font-size:24px}
h1{font:600 54px/1.05 "Space Grotesk",sans-serif;margin:34px 0 18px;letter-spacing:-.01em}
p{font-size:23px;line-height:1.35;margin:0 0 26px;max-width:30ch}
.chips{display:flex;flex-wrap:wrap;gap:10px}
.chips span{background:#04170d;color:#eafaf2;border-radius:999px;padding:8px 16px;font-size:18px;font-weight:600}
.card{align-self:center;background:#fff;border-radius:18px;box-shadow:0 30px 60px -25px rgba(0,40,20,.6);overflow:hidden;font-size:15px}
.bar{background:#0b0b10;padding:12px 14px;display:flex;gap:7px}.bar b{width:11px;height:11px;border-radius:50%;background:#3a3f45}
table{border-collapse:collapse;width:100%}th{background:#0b0b10;color:#fff;text-align:left;padding:9px 10px;font-size:13px}
td{border-top:1px solid #e6e6e6;padding:10px;vertical-align:top;line-height:1.3}td.l{font-weight:700;width:90px}
tr.g td{background:#eafaf2}.s{color:#00824c;font-weight:700;font-size:12px}
.ai{display:inline-block;background:#04170d;color:#eafaf2;font-size:16px;font-weight:700;border-radius:6px;padding:2px 8px;vertical-align:8px}
</style></head><body><div class="w"><div>
<div class="brand"><i>LK</i>LogframeKit</div>
<h1>Logframes and theories of change, with AI</h1>
<p>Build a donor-ready logframe, or draft it from your concept note.</p>
<div class="chips"><span>SMART indicators</span><span>Gantt work plan</span><span>USAID PIRS</span><span>Risk register</span><span>EU · FCDO · USAID</span><span>Word · Excel · PDF</span></div>
</div><div class="card"><div class="bar"><b></b><b></b><b></b></div><table>
<tr><th>Level</th><th>Narrative</th><th>Indicator</th><th>Target</th></tr>
<tr class="g"><td class="l">Goal</td><td>Reduced violence in Witu</td><td>% of residents who feel safe <span class="s">[SDG 16.1.4]</span></td><td>75%</td></tr>
<tr><td class="l">Outcome 1</td><td>Improved trust between communities</td><td>% reporting trust in other groups</td><td>60%</td></tr>
<tr><td class="l">Output 1.1</td><td>Dialogue forums held</td><td># of people in peace events</td><td>1,500</td></tr>
<tr><td class="l">Activities</td><td colspan="3">1.1.1 Hold monthly forums · 1.1.2 Peace tournaments</td></tr>
</table></div></div></body></html>"""
(ROOT / "_og.html").write_text(HTML, encoding="utf-8")
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1200, "height": 630})
    pg.goto((ROOT / "_og.html").as_uri()); pg.wait_for_timeout(600)
    pg.screenshot(path=str(ROOT / "assets" / "og-image.png")); b.close()
(ROOT / "_og.html").unlink()
print("wrote assets/og-image.png")
