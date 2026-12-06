// Project format (schema 2) and migration of older projects and backup files.
//
// Schema 2:
// { schema: 2, title, org, sector, fmt, loc, dur, grp, ben, goal, olv: 'one'|'two', asm,
//   ltos: [{id, t}],                                   long-term outcomes (two-level mode)
//   ocs:  [{id, o, lto, outs: [{id, t, acts}]}],       outcomes; lto = id of a long-term outcome;
//                                                       acts = activities, one per line
//   ind:  {rowId: {sig, ids: [indicatorId]}},          indicators chosen per row (kept stable)
//   edits: {"rowId|col": {v, b}},                      table cell edits; b = hash of the generated text
//   rows: {rowId: {ind: [{t, b, m, tg, v}], v, a}},    the user's own content for a row (e.g. from an imported logframe):
//                                                       indicators with baseline, milestone, target and means of verification,
//                                                       and assumptions. Used instead of the suggested indicators for that row.
//   plan: {unit, start, months, acts: {outputId: [{t, s, e}]}}  activity work plan (assets/workplan.js); s, e = months, 0 = not scheduled
//   pirs: {"rowId|indicatorId": {field: text}}      indicator reference sheet fields the user changed (assets/pirs.js)
//   tocn: ''                                         theory of change narrative (optional, e.g. from an AI draft)
//   risks: {rows: {rowId: [{t, l, i, cat, mit, own}]}, extra: [{id, t, l, i, cat, mit, own}]}
//                                                       risk register (assets/risks.js); l, i = 0 not rated, 1 low, 2 medium, 3 high
//   note: ''                                           one-off message after a migration }
window.LFP = (() => {
const LIMIT = {text: 3000, short: 300, ocs: 30, outs: 30, ltos: 20, edits: 3000, inds: 8};
const FIELDS = ['title','org','sector','fmt','loc','dur','grp','ben','goal','olv','asm'];
const uid = p => p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const str = (v, max = LIMIT.text) => (v === null || v === undefined ? '' : String(v)).slice(0, max);
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);

function blank(over) {
  return Object.assign({schema: 2, title: '', org: '', sector: 'wash', fmt: 'std', loc: '', dur: '', grp: '', ben: '', goal: '',
    olv: 'one', asm: '', ltos: [], ocs: [newOc()], ind: {}, edits: {}, rows: {}, note: ''}, over || {});
}
function newOc(o = '', lto = '') { return {id: uid('o'), o, lto, outs: [newOut()]}; }
function newOut(t = '', acts = '') { return {id: uid('p'), t, acts}; }
function newLto(t = '') { return {id: uid('l'), t}; }

// Version 1 (before December 2026): outputs and activities were one block of lines per outcome,
// long-term outcomes were lines of text, and links used positions ("l": "0").
function fromV1(x) {
  const p = blank({ocs: []});
  FIELDS.forEach(k => { if (x[k] !== undefined && k !== 'olv') p[k] = str(x[k], k === 'goal' || k === 'asm' ? LIMIT.text : LIMIT.short); });
  p.olv = x.olv === 'two' ? 'two' : 'one';
  p.ltos = lines(x.lto).slice(0, LIMIT.ltos).map(t => newLto(str(t)));
  let moved = false;
  (Array.isArray(x.ocs) ? x.ocs : []).slice(0, LIMIT.ocs).forEach(o => {
    o = o && typeof o === 'object' ? o : {};
    const k = parseInt(o.l), lto = p.ltos[k >= 0 && k < p.ltos.length ? k : 0];
    const outs = lines(o.p).slice(0, LIMIT.outs).map(t => newOut(str(t)));
    const acts = lines(o.a);
    if (acts.length) { if (!outs.length) outs.push(newOut('')); outs[0].acts = acts.join('\n'); if (outs.length > 1) moved = true; }
    p.ocs.push({id: uid('o'), o: str(o.o), lto: lto ? lto.id : '', outs: outs.length ? outs : [newOut()]});
  });
  if (!p.ocs.length) p.ocs.push(newOc());
  if (moved) p.note = 'This project was made with an earlier version. Activities now sit under each output: they have been placed under the first output of each outcome, so please move them to the right output.';
  return p;
}

// Cleans any project-like object into a valid schema 2 project. Never throws.
function normalize(x) {
  if (!x || typeof x !== 'object') return blank();
  if (x.schema !== 2) return fromV1(x);
  const p = blank({ocs: []});
  FIELDS.forEach(k => { if (x[k] !== undefined) p[k] = str(x[k], k === 'goal' || k === 'asm' ? LIMIT.text : LIMIT.short); });
  p.olv = x.olv === 'two' ? 'two' : 'one';
  const seen = new Set(), okId = (id, pre) => { id = typeof id === 'string' && /^[a-z][a-z0-9]{3,24}$/.test(id) && !seen.has(id) ? id : uid(pre); seen.add(id); return id; };
  p.ltos = (Array.isArray(x.ltos) ? x.ltos : []).slice(0, LIMIT.ltos).map(l => ({id: okId(l && l.id, 'l'), t: str(l && l.t)}));
  const ltoIds = new Set(p.ltos.map(l => l.id));
  p.ocs = (Array.isArray(x.ocs) ? x.ocs : []).slice(0, LIMIT.ocs).map(o => {
    o = o && typeof o === 'object' ? o : {};
    const outs = (Array.isArray(o.outs) ? o.outs : []).slice(0, LIMIT.outs).map(q => ({id: okId(q && q.id, 'p'), t: str(q && q.t), acts: str(q && q.acts)}));
    return {id: okId(o.id, 'o'), o: str(o.o), lto: ltoIds.has(o.lto) ? o.lto : '', outs: outs.length ? outs : [newOut()]};
  });
  if (!p.ocs.length) p.ocs.push(newOc());
  if (x.ind && typeof x.ind === 'object') for (const [k, v] of Object.entries(x.ind)) {
    if (v && typeof v.sig === 'string' && Array.isArray(v.ids)) p.ind[str(k, 40)] = {sig: str(v.sig), ids: v.ids.slice(0, 4).map(i => str(i, 40))};
  }
  if (x.edits && typeof x.edits === 'object') Object.entries(x.edits).slice(0, LIMIT.edits).forEach(([k, v]) => {
    if (v && typeof v.v === 'string' && typeof v.b === 'string') p.edits[str(k, 60)] = {v: str(v.v), b: str(v.b, 20)};
  });
  if (x.rows && typeof x.rows === 'object') {
    const live = new Set(['goal', ...p.ltos.map(l => l.id), ...p.ocs.map(o => o.id), ...p.ocs.flatMap(o => o.outs.flatMap(q => [q.id, q.id + ':acts']))]);
    for (const [k, r] of Object.entries(x.rows)) {
      if (!live.has(k) || !r || typeof r !== 'object') continue;
      const d = {};
      if (Array.isArray(r.ind)) d.ind = r.ind.slice(0, LIMIT.inds).filter(i => i && typeof i.t === 'string' && i.t.trim())
        .map(i => ({t: str(i.t), b: str(i.b, LIMIT.short), m: str(i.m, LIMIT.short), tg: str(i.tg, LIMIT.short), v: str(i.v)}));
      if (d.ind && !d.ind.length) delete d.ind;
      if (typeof r.v === 'string' && r.v.trim()) d.v = str(r.v);
      if (typeof r.a === 'string' && r.a.trim()) d.a = str(r.a);
      if (Object.keys(d).length) p.rows[k] = d;
    }
  }
  if (x.plan && typeof x.plan === 'object') {
    const months = Math.max(1, Math.min(60, parseInt(x.plan.months) || 12)), outIds = new Set(p.ocs.flatMap(o => o.outs.map(q => q.id)));
    const plan = {unit: x.plan.unit === 'quarter' ? 'quarter' : 'month', start: /^\d{4}-(0[1-9]|1[0-2])$/.test(x.plan.start || '') ? x.plan.start : '', months, acts: {}};
    if (x.plan.acts && typeof x.plan.acts === 'object') for (const [k, list] of Object.entries(x.plan.acts)) {
      if (!outIds.has(k) || !Array.isArray(list)) continue;
      plan.acts[k] = list.slice(0, 60).map(a => {
        let s = Math.max(0, Math.min(months, parseInt(a && a.s) || 0)), e = Math.max(0, Math.min(months, parseInt(a && a.e) || 0));
        if (!s || !e) { s = 0; e = 0; } else if (e < s) [s, e] = [e, s];
        return {t: str(a && a.t), s, e};
      });
    }
    p.plan = plan;
  }
  if (x.pirs && typeof x.pirs === 'object') {
    const rowsLive = new Set(['goal', ...p.ltos.map(l => l.id), ...p.ocs.map(o => o.id), ...p.ocs.flatMap(o => o.outs.map(q => q.id))]);
    const PF = ['def', 'unit', 'dis', 'why', 'type', 'src', 'method', 'freq', 'who', 'report', 'base', 'baseYr', 'tgt', 'tgtYr', 'tgtWhy', 'limits', 'dqa', 'std', 'notes'];
    p.pirs = {};
    Object.entries(x.pirs).slice(0, 300).forEach(([k, v]) => {
      if (typeof k !== 'string' || k.length > 80 || !rowsLive.has(k.split('|')[0]) || !v || typeof v !== 'object') return;
      const f = {}; PF.forEach(n => { if (typeof v[n] === 'string') f[n] = str(v[n]); });
      if (Object.keys(f).length) p.pirs[k] = f;
    });
  }
  p.tocn = str(x.tocn, 6000);
  if (x.risks && typeof x.risks === 'object') {
    const rowsLive = new Set(['goal', ...p.ltos.map(l => l.id), ...p.ocs.map(o => o.id), ...p.ocs.flatMap(o => o.outs.flatMap(q => [q.id, q.id + ':acts']))]);
    const CATS = ['', 'Contextual', 'Programmatic', 'Institutional', 'Financial', 'Safeguarding'];
    const lvl = v => Math.max(0, Math.min(3, parseInt(v) || 0));
    const risk = r => ({t: str(r && r.t), l: lvl(r && r.l), i: lvl(r && r.i), cat: CATS.includes(r && r.cat) ? r.cat : '', mit: str(r && r.mit), own: str(r && r.own, LIMIT.short)});
    const risks = {rows: {}, extra: []};
    if (x.risks.rows && typeof x.risks.rows === 'object') for (const [k, list] of Object.entries(x.risks.rows)) {
      if (rowsLive.has(k) && Array.isArray(list)) risks.rows[k] = list.slice(0, 20).map(risk);
    }
    if (Array.isArray(x.risks.extra)) risks.extra = x.risks.extra.slice(0, 30).map(r => ({id: okId(r && r.id, 'x'), ...risk(r)}));
    p.risks = risks;
  }
  p.note = str(x.note, 500);
  return p;
}

// Reads a backup file's text. Returns {projects: [...]} or throws an Error with a plain message.
function parseBackup(text) {
  if (text.length > 5 * 1024 * 1024) throw new Error('That file is too large to be a LogframeKit backup.');
  let j;
  try { j = JSON.parse(text); } catch (e) { throw new Error('That file is not a LogframeKit backup (it could not be read).'); }
  let list;
  if (j && Array.isArray(j.projects)) list = j.projects.map(r => r && (r.project || r.data || r));
  else if (j && j.project) list = [j.project];
  else list = [j];
  list = list.filter(p => p && typeof p === 'object' && (Array.isArray(p.ocs) || typeof p.goal === 'string' || typeof p.title === 'string'));
  if (!list.length) throw new Error('No LogframeKit projects were found in that file.');
  return {projects: list.slice(0, 200).map(normalize)};
}
function backupFile(projects) {
  return JSON.stringify({app: 'LogframeKit', schema: 2, exported: new Date().toISOString(), projects}, null, 1);
}

return {blank, normalize, parseBackup, backupFile, newOc, newOut, newLto, lines, uid};
})();
