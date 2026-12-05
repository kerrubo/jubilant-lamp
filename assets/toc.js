// Theory of change graphics: four templates drawn as SVG, four colour schemes, PNG/SVG export.
// Text is measured with Arial so the downloaded image matches what is shown on screen.
window.TOC = (() => {
const W = 1200, M = 40, FONT = 'Arial, Helvetica, sans-serif';

const PAL = {
  green: {name:'LogframeKit green', goal:'#00a862', goalInk:'#04170d', oc:'#d9f4e6', ocLine:'#7fd3a8', out:'#ffffff', outLine:'#b9c9c0', act:'#f1f5f3', actLine:'#dfe6e2', ink:'#0b0b10', mute:'#5b5f66', arrow:'#00824c', band:'#f7f9f8',
          steps:['#e3f6ec','#b8e9cf','#5fcf98','#00a862'], stepInk:['#0b0b10','#0b0b10','#04170d','#04170d']},
  navy:  {name:'Donor blue', goal:'#1f3a5f', goalInk:'#ffffff', oc:'#dbe6f3', ocLine:'#8fb0d6', out:'#ffffff', outLine:'#c3ccd8', act:'#f3f5f8', actLine:'#e0e5ec', ink:'#101828', mute:'#55606f', arrow:'#1f3a5f', band:'#f5f7fa',
          steps:['#e7eef7','#bcd0e8','#6f96c7','#1f3a5f'], stepInk:['#101828','#101828','#ffffff','#ffffff']},
  earth: {name:'Warm earth', goal:'#b4532a', goalInk:'#ffffff', oc:'#f6e3d3', ocLine:'#e0b48f', out:'#ffffff', outLine:'#e3d3c4', act:'#faf5ef', actLine:'#efe4d8', ink:'#231a14', mute:'#6b5d52', arrow:'#8a3d1c', band:'#fbf7f2',
          steps:['#f8ebdf','#efc9a6','#d98a57','#b4532a'], stepInk:['#231a14','#231a14','#231a14','#ffffff']},
  mono:  {name:'Black and white (print)', goal:'#222222', goalInk:'#ffffff', oc:'#e8e8e8', ocLine:'#9a9a9a', out:'#ffffff', outLine:'#b5b5b5', act:'#f6f6f6', actLine:'#dddddd', ink:'#111111', mute:'#555555', arrow:'#222222', band:'#f6f6f6',
          steps:['#f2f2f2','#d6d6d6','#9a9a9a','#222222'], stepInk:['#111111','#111111','#111111','#ffffff']}
};
const TPL = {chain:'Results chain', tree:'Outcome tree', logic:'Logic model', stairs:'Staircase pathway'};

const cv = document.createElement('canvas').getContext('2d');
const x = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function wrap(t, w, size, bold) {
  cv.font = `${bold ? 'bold ' : ''}${size}px Arial`;
  const out = []; let cur = '';
  for (const wd of String(t ?? '').split(/\s+/).filter(Boolean)) {
    const test = cur ? cur + ' ' + wd : wd;
    if (!cur || cv.measureText(test).width <= w) cur = test; else { out.push(cur); cur = wd; }
  }
  if (cur) out.push(cur);
  return out.length ? out : [''];
}
const lh = size => Math.round(size * 1.32);
// Draws wrapped lines; returns {s, h}.
function txt(lines, x0, y0, size, color, bold, anchor) {
  const L = lh(size);
  const s = `<text x="${x0}" y="${y0 + size}" font-family="${FONT}" font-size="${size}" fill="${color}"${bold ? ' font-weight="bold"' : ''}${anchor ? ` text-anchor="${anchor}"` : ''}>` +
    lines.map((l, i) => `<tspan x="${x0}" dy="${i ? L : 0}">${x(l)}</tspan>`).join('') + '</text>';
  return {s, h: lines.length * L};
}
// Measures a box without drawing it.
function boxH(w, o) {
  const pad = o.pad ?? 12, size = o.size ?? 14;
  return pad * 2 + (o.label ? 17 : 0) + wrap(o.body, w - pad * 2, size, o.bold).length * lh(size);
}
function box(x0, y0, w, o) {
  const pad = o.pad ?? 12, size = o.size ?? 14, h = o.h ?? boxH(w, o);
  let s = `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="${o.r ?? 10}" fill="${o.fill}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="1.5"` : ''}/>`;
  let y = y0 + pad;
  if (o.label) { s += txt([o.label], x0 + pad, y - 2, 12, o.labelInk || o.ink, true).s; y += 17; }
  s += txt(wrap(o.body, w - pad * 2, size, o.bold), x0 + pad, y, size, o.ink, o.bold).s;
  return {s, h};
}
const arrowDef = c => `<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker></defs>`;
const line = (x1, y1, x2, y2, c, arrow, wd = 2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${wd}"${arrow ? ' marker-end="url(#ah)"' : ''}/>`;

function header(d, p) {
  const t = txt(wrap(d.title || 'Theory of change', W - 2 * M, 26, true), M, M, 26, p.ink, true);
  const sub = txt([d.title ? 'Theory of change' : 'How the project leads to change'], M, M + t.h + 6, 15, p.mute);
  return {s: t.s + sub.s, h: M + t.h + 6 + sub.h + 26};
}
function assumptionsBand(d, p, y) {
  const items = [d.assume.act, d.assume.out, ...d.ocs.map(o => o.assume), d.assume.goal].filter((v, i, a) => v && a.indexOf(v) === i);
  const b = box(M, y, W - 2 * M, {label:'Assumptions', body: items.join('  •  '), fill: p.band, stroke: p.actLine, ink: p.ink, labelInk: p.arrow, size: 13});
  return b;
}
const footer = (p, y) => `<text x="${W - M}" y="${y + 18}" font-family="${FONT}" font-size="11" fill="${p.mute}" text-anchor="end">Made with LogframeKit</text>`;
const wrapSvg = (h, p, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-label="Theory of change diagram"><rect width="${W}" height="${h}" fill="#ffffff"/>${arrowDef(p.arrow)}${body}</svg>`;
const flat = d => ({
  acts: d.ocs.flatMap(o => o.acts),
  outs: d.ocs.flatMap(o => o.outs),
  ocs: d.ocs.map(o => ({label: o.label, text: o.text}))
});

/* 1. Results chain: four columns left to right with arrows. */
function chain(d, p) {
  const hd = header(d, p), G = 46, cw = (W - 2 * M - 3 * G) / 4, f = flat(d);
  const cols = [
    {h:'Activities', items: f.acts, st:{fill:p.act, stroke:p.actLine, ink:p.ink, labelInk:p.mute, size:13}},
    {h:'Outputs', items: f.outs, st:{fill:p.out, stroke:p.outLine, ink:p.ink, labelInk:p.arrow}},
    {h:'Outcomes', items: f.ocs, st:{fill:p.oc, stroke:p.ocLine, ink:p.ink, labelInk:p.arrow}},
    {h: d.labels[0], items: d.goal ? [{label: d.labels[0], text: d.goal}] : [], st:{fill:p.goal, ink:p.goalInk, labelInk:p.goalInk, bold:true, size:16}}
  ];
  let s = '', y0 = hd.h, maxH = 0;
  cols.forEach((c, i) => {
    const cx = M + i * (cw + G);
    s += txt([c.h], cx, y0, 15, p.mute, true).s;
    let y = y0 + 30;
    const items = c.items.length ? c.items : [{label:'', text:'Not added yet'}];
    items.forEach(it => { const b = box(cx, y, cw, {...c.st, label: it.label, body: it.text}); s += b.s; y += b.h + 12; });
    maxH = Math.max(maxH, y - y0);
  });
  for (let i = 0; i < 3; i++) { const ax = M + (i + 1) * (cw + G) - G; s += line(ax + 8, y0 + 30 + 60, ax + G - 10, y0 + 30 + 60, p.arrow, true, 3); }
  const by = y0 + maxH + 14, b = assumptionsBand(d, p, by), H = by + b.h + 40;
  return wrapSvg(H, p, hd.s + s + b.s + footer(p, H - 34));
}

/* 2. Outcome tree: goal on top, outcomes below, each with its outputs and activities. */
function tree(d, p) {
  const hd = header(d, p), n = Math.max(1, d.ocs.length), G = 24, cw = (W - 2 * M - (n - 1) * G) / n;
  let s = '', y = hd.h;
  const gw = Math.min(W - 2 * M, 760), gx = (W - gw) / 2;
  const g = box(gx, y, gw, {label: d.labels[0], body: d.goal || 'Add your goal', fill: p.goal, ink: p.goalInk, labelInk: p.goalInk, bold: true, size: 17, pad: 16});
  s += g.s; y += g.h;
  const busY = y + 26, oy = y + 52;
  s += line(W / 2, y, W / 2, busY, p.arrow, false);
  const centres = d.ocs.map((_, i) => M + i * (cw + G) + cw / 2);
  if (centres.length > 1) s += line(centres[0], busY, centres[centres.length - 1], busY, p.arrow, false);
  const ocH = Math.max(...d.ocs.map(o => boxH(cw, {label: o.label, body: o.text, size: 15})), 60);
  let bottom = oy + ocH;
  d.ocs.forEach((o, i) => {
    const cx = M + i * (cw + G);
    s += line(centres[i], busY, centres[i], oy - 2, p.arrow, true);
    s += box(cx, oy, cw, {label: o.label, body: o.text, fill: p.oc, stroke: p.ocLine, ink: p.ink, labelInk: p.arrow, size: 15, h: ocH}).s;
    let yy = oy + ocH + 18, lastMid = 0; const spineX = cx + 14, ix = cx + 30, iw = cw - 30;
    const subs = o.outs.map(op => ({label: op.label, body: op.text, fill: p.out, stroke: p.outLine, ink: p.ink, labelInk: p.arrow, size: 13}));
    if (o.acts.length) subs.push({label: 'Activities', body: o.acts.map(a => a.label + ' ' + a.text).join('  •  '), fill: p.act, stroke: p.actLine, ink: p.ink, labelInk: p.mute, size: 12});
    let branch = '';
    subs.forEach(st => { const b = box(ix, yy, iw, st); lastMid = yy + 20; branch += line(spineX, lastMid, ix - 2, lastMid, p.ocLine, false, 2) + b.s; yy += b.h + 10; });
    if (subs.length) s += line(spineX, oy + ocH, spineX, lastMid, p.ocLine, false, 2) + branch;
    bottom = Math.max(bottom, yy);
  });
  const b = assumptionsBand(d, p, bottom + 16), H = bottom + 16 + b.h + 40;
  return wrapSvg(H, p, hd.s + s + b.s + footer(p, H - 34));
}

/* 3. Logic model: chevron header row, bulleted columns, assumptions band. */
function logic(d, p) {
  const hd = header(d, p), f = flat(d), G = 10, cw = (W - 2 * M - 3 * G) / 4, chH = 54;
  const heads = ['Activities', 'Outputs', 'Outcomes', d.labels[0]];
  const cols = [f.acts.map(a => a.label + ' ' + a.text), f.outs.map(o => o.text), f.ocs.map(o => o.text), d.goal ? [d.goal] : []];
  let s = '', y0 = hd.h;
  heads.forEach((h, i) => {
    const cx = M + i * (cw + G), tip = 22, first = i === 0;
    const pts = [[cx, y0], [cx + cw, y0], [cx + cw + tip, y0 + chH / 2], [cx + cw, y0 + chH], [cx, y0 + chH], [first ? cx : cx + tip, y0 + chH / 2]].map(q => q.join(',')).join(' ');
    s += `<polygon points="${pts}" fill="${p.steps[i]}"/>`;
    s += txt([h], cx + (first ? 16 : 34), y0 + chH / 2 - 11, 17, p.stepInk[i], true).s;
  });
  let maxH = 0; const y1 = y0 + chH + 22;
  cols.forEach((items, i) => {
    const cx = M + i * (cw + G) + (i ? 14 : 4), w = cw - 22; let y = y1;
    if (i) s += `<line x1="${M + i * (cw + G) - G / 2}" y1="${y1 - 6}" x2="${M + i * (cw + G) - G / 2}" y2="${y1 + 10}" stroke="${p.actLine}" stroke-width="1.5" stroke-dasharray="4 5" data-grow="1"/>`;
    (items.length ? items : ['Not added yet']).forEach(t => {
      const lines = wrap(t, w - 16, i === 3 ? 16 : 14, i === 3);
      s += `<circle cx="${cx + 4}" cy="${y + 9}" r="3.5" fill="${p.steps[Math.max(i, 2)]}"/>`;
      const r = txt(lines, cx + 16, y, i === 3 ? 16 : 14, p.ink, i === 3); s += r.s; y += r.h + 12;
    });
    maxH = Math.max(maxH, y - y1);
  });
  s = s.replace(/y2="(\d+(\.\d+)?)" stroke="([^"]+)" stroke-width="1.5" stroke-dasharray="4 5" data-grow="1"/g, `y2="${y1 + maxH}" stroke="$3" stroke-width="1.5" stroke-dasharray="4 5"`);
  const by = y1 + maxH + 16, b = assumptionsBand(d, p, by), H = by + b.h + 40;
  return wrapSvg(H, p, hd.s + s + b.s + footer(p, H - 34));
}

/* 4. Staircase pathway: steps rising from activities to goal, assumptions on each riser. */
function stairs(d, p) {
  const hd = header(d, p), f = flat(d), G = 0, cw = (W - 2 * M) / 4, pad = 16;
  const heads = ['Activities', 'Outputs', 'Outcomes', d.labels[0]];
  const cols = [f.acts.map(a => a.text), f.outs.map(o => o.text), f.ocs.map(o => o.text), d.goal ? [d.goal] : []];
  const calls = [d.assume.act, d.assume.out, d.ocs[0] ? d.ocs[0].assume : d.assume.goal];
  const content = cols.map((items, i) => 30 + (items.length ? items : ['Not added yet']).reduce((a, t) => a + wrap(t, cw - pad * 2 - 12, i === 3 ? 16 : 13, i === 3).length * lh(i === 3 ? 16 : 13) + 8, 0) + pad * 2);
  const callH = calls.map(c => c ? 17 + wrap('Assuming ' + c[0].toLowerCase() + c.slice(1), cw - 20, 12).length * lh(12) : 0);
  const stepH = []; content.forEach((c, i) => { stepH[i] = Math.max(c, i ? stepH[i - 1] + Math.max(70, callH[i - 1] + 30) : c); });
  const top = hd.h, base = top + stepH[3];
  let s = '';
  cols.forEach((items, i) => {
    const sx = M + i * cw, sy = base - stepH[i];
    s += `<rect x="${sx}" y="${sy}" width="${cw + (i < 3 ? 1 : 0)}" height="${stepH[i]}" fill="${p.steps[i]}"/>`;
    s += txt([heads[i]], sx + pad, sy + pad - 2, 16, p.stepInk[i], true).s;
    let y = sy + pad + 30;
    (items.length ? items : ['Not added yet']).forEach(t => {
      const size = i === 3 ? 16 : 13, r = txt(wrap(t, cw - pad * 2 - 12, size, i === 3), sx + pad + 12, y, size, p.stepInk[i], i === 3);
      s += `<rect x="${sx + pad}" y="${y + size / 2 - 1}" width="6" height="6" fill="${p.stepInk[i]}" opacity=".55"/>` + r.s; y += r.h + 8;
    });
    if (i < 3 && calls[i]) {
      const cy = base - stepH[i] - callH[i] - 14;
      s += txt(['Assuming…'], sx + 10, cy, 12, p.arrow, true).s;
      s += txt(wrap(calls[i], cw - 20, 12), sx + 10, cy + 17, 12, p.mute).s;
    }
  });
  const by = base + 18, b = assumptionsBand(d, p, by), H = by + b.h + 40;
  return wrapSvg(H, p, hd.s + s + b.s + footer(p, H - 34));
}

const DRAW = {chain, tree, logic, stairs};
function draw(d, tpl, pal) { return (DRAW[tpl] || chain)(d, PAL[pal] || PAL.green); }

function png(svg, name) {
  return new Promise((ok, no) => {
    const m = svg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/), w = +m[1], h = +m[2], k = 2;
    const img = new Image(), url = URL.createObjectURL(new Blob([svg], {type: 'image/svg+xml'}));
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = w * k; c.height = h * k;
      const g = c.getContext('2d'); g.scale(k, k); g.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      c.toBlob(b => b ? ok(b) : no(new Error('png')), 'image/png');
    };
    img.onerror = () => no(new Error('img'));
    img.src = url;
  });
}
return {PAL, TPL, draw, png};
})();
