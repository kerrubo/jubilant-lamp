// Activity work plan (Gantt chart) for the logframe builder.
// Data lives in the project as `plan` (see assets/project.js):
//   plan: {unit: 'month'|'quarter', start: 'YYYY-MM' or '', months: 1–60, acts: {outputId: [{t, s, e}]}}
//   s and e are months (1 = first month of the project); 0 means "not scheduled yet".
// Activities have no IDs of their own (they are lines of text under each output), so timings are matched
// to activities by their text, then by position when an activity was reworded (see reconcile()).
//
// Public API (window.LFWP):
//   mount(panel, {project, items, changed, download})  draws the editor into `panel`;
//       items() → [{id, num, label, t, acts: [text]}] outputs in logframe order; download('xlsx'|'docx')
//   render()                                       redraws it after the project changes
//   model(project, items)                          plain data for exports (assets/export-workplan.js)
//   defaultMonths(durationText)                    months implied by "2 years", "18 months"…
window.LFWP = (() => {
'use strict';
const esc = s => LF.esc(s);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MAX = 60;

function defaultMonths(dur) {
  const s = String(dur || '').toLowerCase();
  let m = s.match(/(\d+(?:\.\d+)?)\s*(years?|yrs?)/), n = 0;
  if (m) n = Math.round(parseFloat(m[1]) * 12);
  else if ((m = s.match(/(\d+)\s*(months?|mths?)/))) n = parseInt(m[1]);
  else if ((m = s.match(/(\d+)\s*(weeks?)/))) n = Math.ceil(parseInt(m[1]) / 4.35);
  return Math.max(1, Math.min(MAX, n || 12));
}
function ensure(p) {
  if (!p.plan || typeof p.plan !== 'object') p.plan = {unit: 'month', start: '', months: defaultMonths(p.dur), acts: {}};
  if (!p.plan.months) p.plan.months = defaultMonths(p.dur);
  return p.plan;
}
// Lines up saved timings with the current activity lines of one output.
function reconcile(entries, lines) {
  entries = Array.isArray(entries) ? entries : [];
  const used = new Set(), out = [];
  lines.forEach((t, i) => {
    let k = entries.findIndex((e, j) => !used.has(j) && e.t === t);
    if (k < 0 && entries[i] && !used.has(i) && !lines.includes(entries[i].t)) k = i;   // reworded in place
    if (k >= 0) { used.add(k); out.push({t, s: entries[k].s || 0, e: entries[k].e || 0}); }
    else out.push({t, s: 0, e: 0});
  });
  return out;
}
// Brings plan.acts in line with the project's activities. Returns true when something changed.
function sync(p, items) {
  const plan = ensure(p), before = JSON.stringify(plan.acts), acts = {};
  items.forEach(o => { if (o.acts.length) acts[o.id] = reconcile(plan.acts[o.id], o.acts).map(a => clamp(a, plan.months)); });
  plan.acts = acts;
  return JSON.stringify(acts) !== before;
}
function clamp(a, months) {
  let s = Math.max(0, Math.min(months, a.s | 0)), e = Math.max(0, Math.min(months, a.e | 0));
  if (!s || !e) { s = 0; e = 0; } else if (e < s) [s, e] = [e, s];
  return {t: a.t, s, e};
}
// Period labels for months or quarters.
function periods(plan) {
  const st = /^\d{4}-\d{2}$/.test(plan.start || '') ? {y: +plan.start.slice(0, 4), m: +plan.start.slice(5) - 1} : null;
  const cal = k => { const t = st.m + k; return {m: t % 12, y: st.y + Math.floor(t / 12)}; };
  if (plan.unit === 'quarter') {
    const n = Math.ceil(plan.months / 3);
    return Array.from({length: n}, (_, i) => {
      const a = i * 3 + 1, b = Math.min(plan.months, i * 3 + 3);
      let sub = '';
      if (st) { const x = cal(a - 1), y = cal(b - 1); sub = `${MON[x.m]}${x.y !== y.y ? ' ' + String(x.y).slice(2) : ''}–${MON[y.m]} ${String(y.y).slice(2)}`; }
      return {label: 'Q' + (i + 1), sub, a, b};
    });
  }
  return Array.from({length: plan.months}, (_, i) => {
    if (!st) return {label: 'M' + (i + 1), sub: '', a: i + 1, b: i + 1};
    const c = cal(i); return {label: MON[c.m], sub: String(c.y), a: i + 1, b: i + 1};
  });
}
const on = (a, per) => a.s && a.e && a.s <= per.b && a.e >= per.a;

// Plain data for exports.
function model(p, items) {
  const plan = ensure(p); sync(p, items);
  const per = periods(plan);
  const rows = [];
  items.forEach(o => {
    if (!o.acts.length) return;
    rows.push({type: 'out', num: o.num, t: o.t || '(output without a statement)', label: o.label});
    (plan.acts[o.id] || []).forEach((a, k) => rows.push({type: 'act', num: `${o.num}.${k + 1}`, t: a.t, s: a.s, e: a.e,
      when: a.s ? label(plan, a) : 'Not scheduled', cells: per.map(x => on(a, x))}));
  });
  return {unit: plan.unit, months: plan.months, start: plan.start, periods: per, rows,
    scheduled: rows.filter(r => r.type === 'act' && r.s).length, total: rows.filter(r => r.type === 'act').length};
}
function label(plan, a) {
  const per = periods({...plan, unit: 'month'});
  const f = m => plan.start ? `${per[m - 1].label} ${per[m - 1].sub}` : `Month ${m}`;
  return a.s === a.e ? f(a.s) : `${f(a.s)} – ${f(a.e)}`;
}

/* ---------- editor ---------- */
let panel = null, opt = null;
function mount(el, o) {
  panel = el; opt = o;
  el.addEventListener('change', onChange);
  el.addEventListener('click', onClick);
  render();
}
function render() {
  if (!panel) return;
  const p = opt.project(); if (!p) return;
  const items = opt.items();
  if (sync(p, items)) opt.changed();
  const plan = p.plan, per = periods(plan), q = plan.unit === 'quarter';
  const m = model(p, items);
  const selOpts = (val, end) => '<option value="0">—</option>' + per.map(x => {
    const v = end ? x.b : x.a, picked = val && (q ? (end ? val >= x.a && val <= x.b : val >= x.a && val <= x.b) : val === v);
    return `<option value="${v}"${picked ? ' selected' : ''}>${esc(x.label + (x.sub ? ' ' + x.sub : ''))}</option>`;
  }).join('');
  let body = '';
  items.forEach(o => {
    if (!o.acts.length) return;
    body += `<tr class="wp-out"><th colspan="3" scope="rowgroup">${esc(o.label)} ${esc(o.num)}: ${esc(o.t || '(no statement yet)')}</th>${per.map(() => '<td></td>').join('')}</tr>`;
    (plan.acts[o.id] || []).forEach((a, k) => {
      body += `<tr data-o="${esc(o.id)}" data-k="${k}"><td class="wp-act"><span class="wp-num">${esc(o.num)}.${k + 1}</span> ${esc(a.t)}</td>
        <td><select data-w="s" aria-label="Start of activity ${esc(o.num)}.${k + 1}">${selOpts(a.s, false)}</select></td>
        <td><select data-w="e" aria-label="End of activity ${esc(o.num)}.${k + 1}">${selOpts(a.e, true)}</select></td>
        ${per.map((x, i) => `<td class="wp-c${on(a, x) ? ' on' : ''}" data-i="${i}" title="${esc(x.label + (x.sub ? ' ' + x.sub : ''))}"></td>`).join('')}</tr>`;
    });
  });
  const start = /^\d{4}-\d{2}$/.test(plan.start || '') ? plan.start : '';
  panel.innerHTML = `<div class="wp-bar">
      <label>Project start (optional)<input type="month" data-w="start" value="${esc(start)}"></label>
      <label>Length<select data-w="months">${[3, 6, 9, 12, 18, 24, 30, 36, 42, 48, 54, 60].concat(plan.months).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b)
        .map(v => `<option value="${v}"${v === plan.months ? ' selected' : ''}>${v} months${v % 12 === 0 ? ` (${v / 12} year${v > 12 ? 's' : ''})` : ''}</option>`).join('')}</select></label>
      <label>Show by<select data-w="unit"><option value="month"${q ? '' : ' selected'}>Months</option><option value="quarter"${q ? ' selected' : ''}>Quarters</option></select></label>
      <div class="row"><button type="button" data-w="draft">Draft a timeline for me</button><button type="button" data-w="clear" class="linkish">Clear timings</button></div>
    </div>
    ${m.total ? `<p class="note">${m.scheduled} of ${m.total} activities scheduled. Pick start and end, or click the grid: the first click sets the start, the next sets the end, clicking a single-period bar clears it.</p>
    <div class="scroll"><table class="wp" style="--n:${per.length}"><thead><tr><th scope="col">Activity</th><th scope="col">Start</th><th scope="col">End</th>
      ${per.map(x => `<th scope="col" class="wp-h">${esc(x.label)}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`
    : `<p class="note">Add activities under your outputs in the form, then plan when each one happens here.</p>`}
    <div class="row"><button type="button" class="pri" data-w="xlsx">Download work plan (Excel) <span class="lock">Pro</span></button><button type="button" data-w="docx">Download work plan (Word) <span class="lock">Pro</span></button></div>`;
}
function entry(tr) { const p = opt.project(); return (p.plan.acts[tr.dataset.o] || [])[+tr.dataset.k]; }
function onChange(e) {
  const t = e.target, w = t.dataset.w; if (!w) return;
  const p = opt.project(), plan = ensure(p);
  if (w === 'start') plan.start = /^\d{4}-\d{2}$/.test(t.value) ? t.value : '';
  else if (w === 'months') { plan.months = Math.max(1, Math.min(MAX, parseInt(t.value) || 12)); Object.values(plan.acts).forEach(l => l.forEach((a, i) => l[i] = clamp(a, plan.months))); }
  else if (w === 'unit') plan.unit = t.value === 'quarter' ? 'quarter' : 'month';
  else if (w === 's' || w === 'e') {
    const a = entry(t.closest('tr')), v = parseInt(t.value) || 0;
    if (!v) { a.s = 0; a.e = 0; }
    else if (w === 's') { a.s = v; if (!a.e || a.e < v) a.e = plan.unit === 'quarter' ? Math.min(plan.months, v + 2) : v; }
    else { a.e = v; if (!a.s || a.s > v) a.s = plan.unit === 'quarter' ? Math.max(1, v - 2) : v; }
  } else return;
  opt.changed(); render();
}
function onClick(e) {
  const t = e.target.closest('[data-w], .wp-c'); if (!t || !panel.contains(t)) return;
  const p = opt.project(), plan = ensure(p), per = periods(plan);
  if (t.classList.contains('wp-c')) {
    const a = entry(t.closest('tr')), x = per[+t.dataset.i];
    if (!a.s) { a.s = x.a; a.e = x.b; }
    else if (x.a < a.s) a.s = x.a;
    else if (x.b > a.e) a.e = x.b;
    else if (a.s === x.a && a.e === x.b) { a.s = 0; a.e = 0; }
    else a.e = x.b;
    opt.changed(); render(); return;
  }
  const w = t.dataset.w;
  if (w === 'draft') {
    // Fills only unscheduled activities: each output's activities follow one another across the project.
    Object.values(plan.acts).forEach(list => {
      const n = list.length, span = plan.months;
      list.forEach((a, k) => { if (a.s) return;
        const s = 1 + Math.floor(k * span / (n + 1)), e = Math.min(span, Math.max(s, Math.round((k + 2) * span / (n + 1))));
        a.s = s; a.e = e; });
    });
    opt.changed(); render();
  } else if (w === 'clear') {
    if (!confirm('Clear the timing of every activity?')) return;
    Object.values(plan.acts).forEach(l => l.forEach(a => { a.s = 0; a.e = 0; }));
    opt.changed(); render();
  } else if (w === 'xlsx' || w === 'docx') opt.download(w);
}

return {mount, render, model, defaultMonths, reconcile, periods};
})();
