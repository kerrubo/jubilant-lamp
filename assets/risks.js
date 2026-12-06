// Donor risk register built from the logframe's assumptions, plus any extra risks the user adds.
// Data lives in the project as
//   risks: {rows: {rowId: [{t, l, i, cat, mit, own}]}, extra: [{id, t, l, i, cat, mit, own}]}
//   l = likelihood, i = impact: 0 (not rated), 1 Low, 2 Medium, 3 High.
// Assumptions are lines of text in each logframe row, so ratings are matched to them by text, then by
// position when an assumption was reworded (same approach as the work plan).
//
// Public API (window.LFRISK):
//   mount(panel, {project, items, changed, download})  items() → [{id, lv, lines: [assumption text]}]
//   render()
//   model(project, items)  → rows for exports (assets/export-risks.js)
window.LFRISK = (() => {
'use strict';
const esc = s => LF.esc(s);
const LEVEL = ['Not rated', 'Low', 'Medium', 'High'];
const CATS = ['', 'Contextual', 'Programmatic', 'Institutional', 'Financial', 'Safeguarding'];
const MAX_EXTRA = 30;
// Rating from likelihood × impact: 1–2 Low, 3–4 Medium, 6–9 High.
const rating = (l, i) => !l || !i ? 0 : l * i >= 6 ? 3 : l * i >= 3 ? 2 : 1;

function ensure(p) {
  if (!p.risks || typeof p.risks !== 'object') p.risks = {rows: {}, extra: []};
  p.risks.rows = p.risks.rows || {}; p.risks.extra = Array.isArray(p.risks.extra) ? p.risks.extra : [];
  return p.risks;
}
const blank = t => ({t, l: 0, i: 0, cat: '', mit: '', own: ''});
function reconcile(entries, lines) {
  entries = Array.isArray(entries) ? entries : [];
  const used = new Set();
  return lines.map((t, n) => {
    let k = entries.findIndex((e, j) => !used.has(j) && e.t === t);
    if (k < 0 && entries[n] && !used.has(n) && !lines.includes(entries[n].t)) k = n;
    if (k < 0) return blank(t);
    used.add(k); return {...blank(t), ...entries[k], t};
  });
}
function sync(p, items) {
  const r = ensure(p), before = JSON.stringify(r.rows), rows = {};
  items.forEach(it => { if (it.lines.length) rows[it.id] = reconcile(r.rows[it.id], it.lines); });
  // Keep rows that have no ratings out of storage to keep projects small.
  for (const k of Object.keys(rows)) if (!rows[k].some(x => x.l || x.i || x.mit || x.own || x.cat)) delete rows[k];
  r.rows = rows;
  return JSON.stringify(rows) !== before;
}
function model(p, items) {
  const r = ensure(p), out = [];
  let n = 0;
  items.forEach(it => {
    const list = reconcile(r.rows[it.id], it.lines);
    list.forEach((x, k) => out.push({n: ++n, where: it.lv, rowId: it.id, k, ...x, rating: rating(x.l, x.i)}));
  });
  r.extra.forEach(x => out.push({n: ++n, where: 'Other risk', extraId: x.id, ...blank(''), ...x, rating: rating(x.l, x.i)}));
  return {rows: out, LEVEL, rated: out.filter(x => x.rating).length};
}

/* ---------- editor ---------- */
let panel = null, opt = null;
function mount(el, o) {
  panel = el; opt = o;
  el.addEventListener('change', onEdit); el.addEventListener('input', onType); el.addEventListener('click', onClick);
  render();
}
function render() {
  if (!panel) return;
  const p = opt.project(); if (!p) return;
  if (sync(p, opt.items())) opt.changed();
  const m = model(p, opt.items());
  const sel = (k, v, list) => `<select data-r="${k}" aria-label="${k === 'l' ? 'Likelihood' : k === 'i' ? 'Impact' : 'Category'}">${list.map((x, i) => `<option value="${k === 'cat' ? esc(x) : i}"${(k === 'cat' ? x === v : i === v) ? ' selected' : ''}>${esc(x || (k === 'cat' ? '—' : ''))}</option>`).join('')}</select>`;
  const row = x => `<tr data-row="${esc(x.rowId || '')}" data-k="${x.k !== undefined ? x.k : ''}" data-x="${esc(x.extraId || '')}">
    <td class="rk-n">${x.n}</td><td class="rk-w">${esc(x.where)}</td>
    <td>${x.extraId ? `<textarea data-r="t" rows="2" placeholder="Describe the risk">${esc(x.t)}</textarea>` : esc(x.t)}</td>
    <td>${sel('cat', x.cat, CATS)}</td><td>${sel('l', x.l, LEVEL)}</td><td>${sel('i', x.i, LEVEL)}</td>
    <td><span class="rk-rate r${x.rating}">${LEVEL[x.rating]}</span></td>
    <td><textarea data-r="mit" rows="2" placeholder="How the project will reduce or respond to this risk">${esc(x.mit)}</textarea></td>
    <td><input data-r="own" value="${esc(x.own)}" placeholder="e.g. Project manager"></td>
    <td>${x.extraId ? `<button type="button" data-r="del" aria-label="Remove risk ${x.n}">✕</button>` : ''}</td></tr>`;
  panel.innerHTML = `<p class="note">Your logframe's assumptions, ready to rate. Adding likelihood, impact and mitigation is optional; the rating is worked out for you (likelihood × impact). Change the assumption text in the logframe table or form.</p>
    <div class="row"><button type="button" class="pri" data-r="xlsx">Download risk register (Excel) <span class="lock">Pro</span></button><button type="button" data-r="docx">Download risk register (Word) <span class="lock">Pro</span></button>
      <button type="button" data-r="add"${ensure(p).extra.length >= MAX_EXTRA ? ' disabled' : ''}>Add another risk</button></div>
    <p class="note">${m.rated} of ${m.rows.length} rated.</p>
    <div class="scroll"><table class="rk"><thead><tr><th>No.</th><th>Level</th><th>Assumption / risk</th><th>Category</th><th>Likelihood</th><th>Impact</th><th>Rating</th><th>Mitigation</th><th>Owner</th><th></th></tr></thead>
    <tbody>${m.rows.map(row).join('')}</tbody></table></div>`;
}
function target(tr) {
  const p = opt.project(), r = ensure(p);
  if (tr.dataset.x) return r.extra.find(x => x.id === tr.dataset.x);
  const id = tr.dataset.row, k = +tr.dataset.k, item = opt.items().find(x => x.id === id);
  if (!item) return null;
  r.rows[id] = reconcile(r.rows[id], item.lines);
  return r.rows[id][k];
}
function set(el, rerender) {
  const tr = el.closest('tr'), x = tr && target(tr); if (!x) return;
  const k = el.dataset.r;
  if (k === 'l' || k === 'i') x[k] = Math.max(0, Math.min(3, parseInt(el.value) || 0));
  else if (k === 'cat') x.cat = CATS.includes(el.value) ? el.value : '';
  else if (k === 'mit' || k === 'own' || k === 't') x[k] = el.value.slice(0, k === 'own' ? 200 : 3000);
  else return;
  if (rerender) { const s = tr.querySelector('.rk-rate'), v = rating(x.l, x.i); s.className = 'rk-rate r' + v; s.textContent = LEVEL[v]; }
  opt.changed();
}
const timers = new WeakMap();
function onEdit(e) { if (e.target.tagName === 'SELECT') set(e.target, true); }
function onType(e) {
  const t = e.target; if (t.tagName === 'SELECT' || !t.dataset.r) return;
  clearTimeout(timers.get(t)); timers.set(t, setTimeout(() => set(t, false), 250));
}
function onClick(e) {
  const b = e.target.closest('button[data-r]'); if (!b) return;
  const k = b.dataset.r, p = opt.project(), r = ensure(p);
  if (k === 'xlsx' || k === 'docx') return opt.download(k);
  if (k === 'add' && r.extra.length < MAX_EXTRA) { r.extra.push({id: 'x' + Math.random().toString(36).slice(2, 9), ...blank('')}); opt.changed(); render();
    const last = panel.querySelectorAll('tr[data-x] textarea[data-r=t]'); if (last.length) last[last.length - 1].focus(); }
  if (k === 'del') { const id = b.closest('tr').dataset.x; r.extra = r.extra.filter(x => x.id !== id); opt.changed(); render(); }
}
return {mount, render, model, rating, LEVEL, CATS};
})();
