"""Draws the theory of change example diagrams with the site's own drawing code (assets/toc.js).

Writes assets/examples/<key>.svg and <key>.png for every example in data/toc-examples.json.
Needs Playwright with Chromium and Pillow:  pip install playwright pillow && playwright install chromium
Run from the repository root:     python3 tools/render_examples.py
Then run tools/build_pages.py to rebuild the example pages.
"""
import base64, io, json, pathlib
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
EX = json.loads((ROOT / "data" / "toc-examples.json").read_text(encoding="utf-8"))
OUT = ROOT / "assets" / "examples"
OUT.mkdir(parents=True, exist_ok=True)

# Builds the same diagram data as assets/generator.js (standard wording).
BUILD = r"""
(p) => {
  const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);
  const two = p.olv === 'two';
  const LV = two ? {g:'Goal', lto:'Long-term outcome', oc:'Intermediate outcome', out:'Output'} : {g:'Goal', oc:'Outcome', out:'Output'};
  const ltos = lines(p.lto);
  const groups = (two ? (ltos.length ? ltos : ['']) : ['']).map(t => ({t, ios: []}));
  p.ocs.forEach((o, i) => { let k = parseInt(o.l); if (!(k >= 0 && k < groups.length)) k = 0; groups[two ? k : 0].ios.push(i); });
  const nums = [];
  if (two) groups.forEach((g, k) => g.ios.forEach((i, m) => nums[i] = `${k+1}.${m+1}`)); else p.ocs.forEach((_, i) => nums[i] = String(i + 1));
  const order = two ? groups.flatMap(g => g.ios) : p.ocs.map((_, i) => i);
  let pos = 0;
  return {title: p.title, goal: p.goal, custom: lines(p.asm), labels: [LV.g, LV.lto || LV.oc, LV.oc, LV.out],
    assume: {act: '', out: '', goal: ''},
    ocs: order.map(i => ({label: `${LV.oc} ${nums[i]}`, text: p.ocs[i].o, assume: '',
      outs: lines(p.ocs[i].p).map((x, j) => ({label: `${LV.out} ${nums[i]}.${j+1}`, text: x})),
      acts: lines(p.ocs[i].a).map((x, k) => ({label: `${nums[i]}.${k+1}`, text: x}))})),
    ltos: two ? groups.map((g, k) => ({label: `${LV.lto} ${k+1}`, text: g.t, assume: '', ios: g.ios.map(() => pos++)})) : []};
}
"""

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page()
    page.set_content("<!DOCTYPE html><html><body></body></html>")
    page.add_script_tag(path=str(ROOT / "assets" / "toc.js"))
    for key, ex in EX.items():
        data = page.evaluate(BUILD, ex["project"])
        svg = page.evaluate("([d, t, p]) => TOC.draw(d, t, p, {credit: true})", [data, ex["tpl"], ex["pal"]])
        (OUT / f"{key}.svg").write_text(svg, encoding="utf-8")
        b64 = page.evaluate("async (svg) => { const b = await TOC.png(svg); const buf = new Uint8Array(await b.arrayBuffer()); let s = ''; for (const c of buf) s += String.fromCharCode(c); return btoa(s); }", svg)
        im = Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGB").quantize(colors=128, method=Image.Quantize.MEDIANCUT)
        im.save(OUT / f"{key}.png", optimize=True)  # smaller file, same look
        print("drew", key)
    browser.close()
