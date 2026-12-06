// LogframeKit builder (logframe and theory-of-change pages).
// Projects use schema 2 (see assets/project.js) and are stored by assets/store.js.
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = LF.esc, CP = LF.CP, lines = LFP.lines;
const MODE = document.body.dataset.mode || 'lf';   // 'lf' = logframe builder, 'toc' = theory of change only
const FIELDS = ['title','org','sector','fmt','loc','dur','grp','ben','goal','olv','asm'].filter(k => document.getElementById(k));
const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };
let SECT = {}, LIB = {}, BYID = {}, P = null, cur = null, rev = null, M = [], TT = [], needBen = false;
$('#yr').textContent = new Date().getFullYear();

// Donor formats: level names and column headings follow common layouts.
const FMT = {
  std:  {name:'Standard logframe', lv:['Goal','Outcome','Output','Activities'], lv2:['Goal','Long-term outcome','Intermediate outcome','Output','Activities'],
         cols:['Level','Narrative summary','Indicators','Baseline','Target','Means of verification','Assumptions'],
         note:'Standard four-level logframe used by most NGOs and many donors.'},
  eu:   {name:'EU logframe matrix', lv:['Impact (overall objective)','Outcome (specific objective)','Output','Activities'], lv2:['Impact (overall objective)','Long-term outcome (specific objective)','Intermediate outcome','Output','Activities'],
         cols:['Level','Results chain','Indicators','Baseline (value and year)','Target (value and year)','Sources and means of verification','Assumptions'],
         note:'Follows the EU logframe matrix layout: overall objective, specific objectives, outputs. Add reference years to baselines and targets.'},
  fcdo: {name:'FCDO-style logframe', lv:['Impact','Outcome','Output','Activities'], lv2:['Impact','Outcome','Intermediate outcome','Output','Activities'], ms:true,
         cols:['Level','Narrative','Indicators','Baseline','Milestone (mid-term)','Target','Source','Assumptions'],
         note:'FCDO-style logframes add milestones between baseline and target. Mid-term milestones start at about half the target (10 points below the target for percentage levels); adjust them once baselines are known.'},
  us:   {name:'US-style results framework', lv:['Goal','Intermediate Result (IR)','Sub-IR','Illustrative activities'], lv2:['Goal','Intermediate Result (IR)','Sub-IR','Output','Illustrative activities'],
         cols:['Level','Result statement','Indicators','Baseline','Target','Data source','Assumptions'],
         note:'US-style results framework: goal, intermediate results and sub-intermediate results. Use the funder\'s standard indicators where they apply.'}
};
const SAMPLE_V1 = {title:'Amani Witu Peace Project',org:'Sample Community Organisation',sector:'peace',fmt:'std',loc:'Witu, Lamu County',dur:'2 years',grp:'community members',ben:'5000',
  goal:'Reduced inter-communal violence and stronger social cohesion among communities in Witu',
  ocs:[{o:'Improved trust and collaboration between farming and pastoralist communities',p:'Inter-community dialogue forums and joint cultural and sports events held',a:'Hold monthly inter-community dialogue forums\nOrganise joint peace tournaments and cultural days'},
       {o:'Strengthened local structures to prevent and resolve disputes',p:'Peace committee members trained in mediation',a:'Train peace committee members in mediation and do-no-harm\nHold quarterly review meetings with the county security committee'}]};
function sample() {
  const p = LFP.normalize(SAMPLE_V1);
  p.ocs[0].outs.push(LFP.newOut('Natural resource management committees formed with representation from all groups', 'Form and train grazing and water resource committees'));
  p.ocs[1].outs.push(LFP.newOut('Community early warning system set up', 'Set up early warning focal points and an SMS reporting line'));
  p.note = '';
  return p;
}

/* ---------- toast with undo ---------- */
let toastTimer;
function toast(msg, undo) {
  const t = $('#toast'); if (!t) return;
  t.querySelector('span').textContent = msg;
  const b = t.querySelector('button'); b.hidden = !undo; b.onclick = () => { t.hidden = true; undo && undo(); };
  t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, undo ? 9000 : 5000);
}
const snapshot = () => JSON.stringify(P);
const restore = snap => () => { P = LFP.normalize(JSON.parse(snap)); setForm(); touch(); toast('Restored.'); };

/* ---------- saving ---------- */
let saveTimer = null, saving = false, again = false, saveState = 'saved', lastSaved = 0, conflictRev = null;
const backups = (() => { try { return JSON.parse(localStorage.getItem('lfk-backups')) || {}; } catch (e) { return {}; } })();
const markBackup = ids => { ids.forEach(id => backups[id] = Date.now()); try { localStorage.setItem('lfk-backups', JSON.stringify(backups)); } catch (e) {} drawStatus(); };
function touch() { saveState = 'pending'; drawStatus(); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 400); }
async function flush() {
  clearTimeout(saveTimer);
  if (!cur || !P || saveState === 'conflict') return;
  if (saving) { again = true; return; }
  saving = true;
  try { const r = await LFS.put(cur, P, rev); rev = r.rev; lastSaved = Date.now(); saveState = 'saved'; updateListTitle(); }
  catch (e) { if (e && e.conflict) { conflictRev = e.theirs.rev; saveState = 'conflict'; } else saveState = e && e.full ? 'full' : 'error'; }
  finally { saving = false; drawStatus(); if (again) { again = false; flush(); } }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
window.addEventListener('pagehide', () => flush());
window.addEventListener('beforeunload', e => { if (saveState === 'pending' || saveState === 'full' || saveState === 'error') { flush(); e.preventDefault(); e.returnValue = ''; } });
LFS.onMessage(m => {
  if (m.type === 'saved' && m.id === cur && m.rev > (rev || 0)) { conflictRev = m.rev; saveState = 'conflict'; drawStatus(); }
  if (m.type === 'saved' || m.type === 'deleted') drawList();
});
function drawStatus() {
  const bar = $('#savebar'); if (!bar) return;
  const t = lastSaved ? new Date(lastSaved).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}) : '';
  const bk = cur && backups[cur], stale = !bk || (lastSaved && lastSaved - bk > 3 * 864e5);
  const btn = '<button type="button" data-act="backup">Download backup</button>';
  let cls = 'ok', html;
  if (LFS.mode() === 'memory') { cls = 'warn'; html = `<strong>This browser can't save projects</strong> (private browsing or storage blocked). Download a backup before you close this page. ${btn}`; }
  else if (saveState === 'full') { cls = 'bad'; html = `<strong>Not saved: this browser's storage is full.</strong> Download a backup now, then delete projects you no longer need. ${btn}`; }
  else if (saveState === 'error') { cls = 'bad'; html = `<strong>Not saved: this browser blocked saving.</strong> Download a backup now to keep your work. ${btn}`; }
  else if (saveState === 'conflict') { cls = 'warn'; html = `<strong>This project was changed in another tab or window.</strong> <button type="button" data-act="load-latest">Load the latest version</button> <button type="button" data-act="keep-mine">Keep my version</button>`; }
  else if (saveState === 'pending') html = 'Saving…';
  else html = `Auto-saved in this browser${t ? ' at ' + t : ''}. ${stale ? '<strong>Not backed up yet:</strong> download' : 'Download'} a .json backup to keep your work safe across devices. ${btn}`;
  bar.className = 'savebar ' + cls; bar.innerHTML = html;
}

/* ---------- projects ---------- */
let listCache = [];
async function drawList() {
  listCache = await LFS.list().catch(() => []);
  const sel = $('#plist');
  sel.innerHTML = listCache.map(r => `<option value="${esc(r.id)}">${esc(r.data.title || 'Untitled project')}</option>`).join('');
  if (cur) sel.value = cur;
}
function updateListTitle() { const o = [...$('#plist').options].find(x => x.value === cur); if (o) o.textContent = P.title || 'Untitled project'; else drawList(); }
async function openProject(id) {
  if (cur && saveState === 'pending') await flush();
  const r = await LFS.get(id); if (!r) return false;
  P = LFP.normalize(r.data); cur = id; rev = r.rev; saveState = 'saved'; lastSaved = r.updated; LFS.current(id);
  setForm(); await drawList(); drawStatus();
  if (P.note) { toast(P.note); P.note = ''; touch(); }
  return true;
}
async function createProject(data, msg) {
  if (cur && saveState === 'pending') await flush();
  P = LFP.normalize(data); cur = LFP.uid('p'); rev = null; saveState = 'pending'; LFS.current(cur);
  setForm(); await flush(); await drawList();
  if (msg) toast(msg);
}
/* ---------- Pro features ---------- */
// Pro check: true when a verified licence is active; otherwise explains why in the Pro window.
const pro = (reason, opts) => window.LFPRO ? LFPRO.need(reason, opts) : LF.paid();
// The free plan keeps one project. Imports are always allowed so nobody is locked out of their own data.
async function newProject(data, msg) {
  if (!LF.paid() && (await LFS.list()).length >= 1) {
    pro('projects', {extra: {label: 'Use it in my current project instead (you can undo)', run: () => replaceCurrent(data, msg)}});
    return false;
  }
  return createProject(data, msg);
}
function replaceCurrent(data, msg) {
  const snap = snapshot();
  P = LFP.normalize(data); P.note = ''; setForm(); touch();
  toast((msg || 'Opened.').replace(/ as a new project\.?.*$/, ' in your current project.'), restore(snap));
}

/* ---------- structure helpers ---------- */
const two = () => P.olv === 'two';
const fmtX = () => FMT[P.fmt] || FMT.std;
function LVs() {
  const X = fmtX();
  return two() ? {g: X.lv2[0], lto: X.lv2[1], oc: X.lv2[2], out: X.lv2[3], act: X.lv2[4]} : {g: X.lv[0], oc: X.lv[1], out: X.lv[2], act: X.lv[3]};
}
// Groups outcomes (under long-term outcomes in two-level mode) and numbers everything.
function tree() {
  const T = two(), ids = new Set(P.ltos.map(l => l.id));
  const linkOf = o => ids.has(o.lto) ? o.lto : (P.ltos[0] ? P.ltos[0].id : '');
  const groups = T ? (P.ltos.length ? P.ltos : [{id: '', t: ''}]).map(l => ({l, ocs: P.ocs.filter(o => linkOf(o) === l.id)})) : [{l: null, ocs: P.ocs}];
  const num = {};
  groups.forEach((g, k) => g.ocs.forEach((o, m) => {
    const n = T ? `${k+1}.${m+1}` : `${m+1}`; num[o.id] = n;
    o.outs.forEach((q, j) => num[q.id] = `${n}.${j+1}`);
  }));
  return {T, groups, num, linkOf, unlinked: T ? P.ocs.filter(o => !ids.has(o.lto)) : []};
}

/* ---------- form ---------- */
function setForm() {
  FIELDS.forEach(k => $('#'+k).value = P[k] ?? '');
  if (!LIB[$('#sector').value]) { $('#sector').value = Object.keys(LIB)[0]; P.sector = $('#sector').value; }
  if (!FMT[$('#fmt').value]) { $('#fmt').value = 'std'; P.fmt = 'std'; }
  if ($('#olv').value !== 'one' && $('#olv').value !== 'two') { $('#olv').value = 'one'; P.olv = 'one'; }
  syncOlv();
  if ($('#tocnarr')) $('#tocnarr').value = P.tocn || '';
  drawStructure(); gen();
}
const mv = (act, label) => `<span class="mv"><button type="button" data-act="${act}-up" aria-label="Move ${label} up" title="Move up">↑</button><button type="button" data-act="${act}-down" aria-label="Move ${label} down" title="Move down">↓</button><button type="button" class="x" data-act="${act}-del" aria-label="Remove ${label}">Remove</button></span>`;
function ltoOptions(sel) {
  const LV = LVs();
  if (!P.ltos.length) return '<option value="">Add a long-term outcome first</option>';
  return P.ltos.map((l, k) => `<option value="${esc(l.id)}"${l.id === sel ? ' selected' : ''}>${esc(LV.lto)} ${k+1}${l.t ? ': ' + esc(l.t.length > 48 ? l.t.slice(0, 48) + '…' : l.t) : ''}</option>`).join('');
}
function drawStructure() {
  const LV = LVs(), {T, num, linkOf} = tree();
  $('#ltobox').hidden = !T;
  $('#ltos').innerHTML = P.ltos.map((l, k) => `<div class="lto" data-lto="${esc(l.id)}"><div class="rowh"><b>${esc(LV.lto)} ${k+1}</b>${mv('lto', LV.lto + ' ' + (k+1))}</div>
    <textarea data-f="lt" rows="2" aria-label="${esc(LV.lto)} ${k+1}">${esc(l.t)}</textarea></div>`).join('') || '<p class="hint">No long-term outcomes yet.</p>';
  // In two-level mode, show outcome cards grouped in long-term outcome order.
  const order = T ? tree().groups.flatMap(g => g.ocs) : P.ocs;
  $('#ocs').innerHTML = order.map(o => {
    const n = num[o.id], lab = `${LV.oc} ${n}`;
    const link = T ? `<label>Contributes to<select data-f="lto">${ltoOptions(linkOf(o))}</select></label>` : '';
    const outs = o.outs.map(q => `<div class="out" data-out="${esc(q.id)}"><div class="rowh"><b>${esc(LV.out)} ${num[q.id]}</b>${mv('out', LV.out + ' ' + num[q.id])}</div>
      <textarea data-f="t" rows="2" placeholder="What the project will deliver, e.g. Water points constructed" aria-label="${esc(LV.out)} ${num[q.id]}">${esc(q.t)}</textarea>
      <label class="sub">Activities for ${esc(LV.out.toLowerCase())} ${num[q.id]} <span class="hint">one per line</span><textarea data-f="acts" rows="3">${esc(q.acts)}</textarea></label></div>`).join('');
    return `<div class="oc" data-oc="${esc(o.id)}"><div class="rowh"><h3>${esc(lab)}</h3>${mv('oc', lab)}</div>
      ${link}<label>${T ? 'Intermediate outcome' : 'Outcome'} statement <span class="hint">the change you expect</span><textarea data-f="o">${esc(o.o)}</textarea></label>
      <div class="outs">${outs}<button type="button" class="add" data-act="out-add">+ Add output</button></div></div>`;
  }).join('');
  $('#addoc').textContent = '+ Add ' + (T ? 'intermediate outcome' : 'outcome');
}
const findOc = id => P.ocs.find(o => o.id === id);
const findOut = id => { for (const o of P.ocs) { const q = o.outs.find(x => x.id === id); if (q) return {o, q}; } return {}; };
function moveIn(arr, i, d) { const j = i + d; if (i < 0 || j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; }
function moveOc(id, d) {
  const {T, linkOf} = tree(), o = findOc(id); if (!o) return false;
  // Move among outcomes that share the same long-term outcome (or all outcomes in one-level mode).
  const peers = P.ocs.map((x, i) => ({x, i})).filter(e => !T || linkOf(e.x) === linkOf(o));
  const k = peers.findIndex(e => e.x === o), nb = peers[k + d]; if (!nb) return false;
  return moveIn(P.ocs, P.ocs.indexOf(o), nb.i - P.ocs.indexOf(o)) || false;
}
function onAction(act, el) {
  const ocId = el.closest('[data-oc]') && el.closest('[data-oc]').dataset.oc;
  const outId = el.closest('[data-out]') && el.closest('[data-out]').dataset.out;
  const ltoId = el.closest('[data-lto]') && el.closest('[data-lto]').dataset.lto;
  const LV = LVs(), snap = snapshot();
  let changed = true;
  switch (act) {
    case 'oc-up': changed = moveOc(ocId, -1); break;
    case 'oc-down': changed = moveOc(ocId, 1); break;
    case 'oc-del': {
      P.ocs = P.ocs.filter(o => o.id !== ocId);
      if (!P.ocs.length) P.ocs.push(LFP.newOc('', P.ltos[0] ? P.ltos[0].id : ''));
      toast(`${LV.oc} removed.`, restore(snap)); break;
    }
    case 'out-add': { const o = findOc(ocId); o.outs.push(LFP.newOut()); break; }
    case 'out-up': case 'out-down': { const {o, q} = findOut(outId); changed = moveIn(o.outs, o.outs.indexOf(q), act === 'out-up' ? -1 : 1); break; }
    case 'out-del': {
      const {o} = findOut(outId); o.outs = o.outs.filter(x => x.id !== outId); if (!o.outs.length) o.outs.push(LFP.newOut());
      toast(`${LV.out} removed.`, restore(snap)); break;
    }
    case 'lto-up': case 'lto-down': { const i = P.ltos.findIndex(l => l.id === ltoId); changed = moveIn(P.ltos, i, act === 'lto-up' ? -1 : 1); break; }
    case 'lto-del': {
      const i = P.ltos.findIndex(l => l.id === ltoId), keep = P.ltos[i + 1] || P.ltos[i - 1];
      P.ltos.splice(i, 1);
      P.ocs.forEach(o => { if (o.lto === ltoId) o.lto = keep ? keep.id : ''; });
      toast(`${LV.lto} removed. Its intermediate outcomes moved to ${keep ? 'the next one' : 'no long-term outcome'}.`, restore(snap)); break;
    }
    case 'backup': exportProjects(false); return;
    case 'load-latest': saveState = 'saved'; openProject(cur); return;
    case 'keep-mine': rev = conflictRev; saveState = 'pending'; flush(); return;
    default: return;
  }
  if (!changed) return;
  drawStructure(); gen(); touch();
  // Keep keyboard focus on the moved item's button.
  if (/-(up|down)$/.test(act)) { const sel = act.startsWith('oc') ? `[data-oc="${ocId}"] > .rowh [data-act="${act}"]` : act.startsWith('out') ? `[data-out="${outId}"] [data-act="${act}"]` : `[data-lto="${ltoId}"] [data-act="${act}"]`; const b = $(sel); if (b) b.focus(); }
}

/* ---------- indicators: chosen once per row, kept until that row's text changes ---------- */
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
function chooseInd(rowId, list, text, n, ctx, reserved) {
  const sig = P.sector + '|' + norm(text), st = P.ind[rowId];
  if (st && st.sig === sig && st.ids.length === n && st.ids.every(id => BYID[id] && list.includes(BYID[id]))) return st.ids.map(id => BYID[id]);
  const tx = norm(text + ' ' + (ctx || ''));
  const score = it => it.kw.reduce((a, k) => a + (tx.includes(k) ? 1 : 0), 0);
  const ranked = list.map((it, i) => ({it, i, s: score(it)})).sort((a, b) => b.s - a.s || a.i - b.i);
  const pickFrom = arr => arr.slice(0, n).map(x => x.it);
  let chosen = pickFrom(ranked.filter(x => !reserved.has(x.it.id)));
  if (chosen.length < n) chosen = chosen.concat(pickFrom(ranked.filter(x => !chosen.includes(x.it))).slice(0, n - chosen.length));
  P.ind[rowId] = {sig, ids: chosen.map(x => x.id)}; indDirty = true;
  chosen.forEach(x => reserved.add(x.id));
  return chosen;
}
let indDirty = false;

/* ---------- table cell edits ---------- */
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
let staleEdits = 0;
// Returns HTML for an editable cell: the saved edit if the generated text is unchanged, else the generated text.
function cell(key, items, html) {
  const base = items.join('\n'), b = hash(base), e = P.edits[key];
  if (e && e.b !== b) { delete P.edits[key]; staleEdits++; }
  const ed = P.edits[key];
  const inner = ed ? esc(ed.v).replace(/\n/g, '<br>') : html;
  return `<td contenteditable data-k="${esc(key)}" data-b="${b}"${ed ? ' class="edited"' : ''}>${inner}</td>`;
}

/* ---------- build the logframe ---------- */
function gen() {
  FIELDS.forEach(k => P[k] = $('#'+k).value);
  const L = LIB[P.sector] || Object.values(LIB)[0], X = fmtX(), LV = LVs(), tr = tree();
  const ben = Math.max(0, parseInt(String(P.ben).replace(/[^0-9]/g, '')) || 0), g = P.grp.trim() || 'target households', l = P.loc.trim() || 'the project area';
  const fill = t => t.replace('{g}', g).replace('{l}', l);
  const fmtN = n => Number(n).toLocaleString('en-KE');
  needBen = false;
  // Count targets need the number of beneficiaries unless the indicator has a fixed number.
  const num = it => it.a !== undefined ? it.a : ben ? Math.max(1, Math.round(ben * (it.r || 0.2))) : null;
  const dash = () => { needBen = true; return '—'; };
  const tgt = it => it.u === '%' ? it.p + '%' : num(it) === null ? dash() : fmtN(num(it));
  const mil = it => {
    if (it.u === '%') return (it.chg ? Math.round(it.p / 2) : it.p >= 20 ? it.p - 10 : it.p) + '%';
    if (num(it) === null) return dash();
    if (it.keep) return fmtN(Math.max(0, num(it) - 1));
    return fmtN(Math.max(it.chg ? 0 : 1, Math.round(num(it) / 2)));
  };
  const base = it => it.chg ? (it.u === '%' ? '0%' : '0') : it.u === '#' ? (it.keep ? 'Set at baseline' : '0') : 'Set at baseline';
  M = []; TT = [];
  const ind = (rowId, it, lv) => { const o = {id: it.id, t: fill(it.t), src: it.src, b: base(it), m: mil(it), tg: tgt(it), s: it.s};
    TT.push({row: rowId, id: it.id, t: o.t, lv, src: it.src, u: it.u === '%' ? 'Percentage' : 'Number', d: it.d, f: it.f, s: it.s}); return o; };
  // Reserve indicators already chosen for rows that still exist, so changing one row never changes another.
  const live = new Set(['goal', ...P.ltos.map(x => x.id), ...P.ocs.map(o => o.id), ...P.ocs.flatMap(o => o.outs.map(q => q.id))]);
  for (const k of Object.keys(P.ind)) if (!live.has(k)) { delete P.ind[k]; indDirty = true; }
  const reserved = new Set(Object.values(P.ind).flatMap(v => v.ids));
  // Rows with the user's own indicators (e.g. an imported logframe) use those instead of suggestions.
  const own = (rowId, lv) => ((P.rows[rowId] || {}).ind || []).map((x, k) => {
    const unit = /%|percent/i.test(x.tg + ' ' + x.b + ' ' + x.t) ? 'Percentage' : 'Number';
    TT.push({row: rowId, id: 'own' + k, t: x.t, lv, src: '', u: unit, d: '', f: '', s: x.v});
    return {id: 'own' + k, t: x.t, src: '', b: x.b, m: x.m, tg: x.tg, s: x.v};
  });
  const pickInd = (rowId, list, text, n, ctx, lv) => (P.rows[rowId] || {}).ind ? own(rowId, lv)
    : chooseInd(rowId, list, text, n, ctx, reserved).map(x => ind(rowId, x, lv));
  const asmOf = (rowId, dflt) => (P.rows[rowId] || {}).a || dflt;
  const outAssume = `${g[0].toUpperCase() + g.slice(1)} take part actively in project activities`;
  M.push({id: 'goal', lv: LV.g, cls: 'goal', n: P.goal.trim() || 'Add your goal statement', I: pickInd('goal', L.goal, P.goal, 2, '', LV.g), a: asmOf('goal', 'Political and security situation in ' + l + ' remains stable')});
  const ocRows = (o, i, nInd) => {
    const n = tr.num[o.id], ol = `${LV.oc} ${n}`;
    M.push({id: o.id, lv: ol, cls: tr.T ? 'io' : 'oc1', n: o.o.trim() || 'Add outcome statement', I: pickInd(o.id, L.outcome, o.o, nInd, '', ol), a: asmOf(o.id, L.assume[i % L.assume.length])});
    o.outs.forEach(q => {
      const pn = tr.num[q.id], pl = `${LV.out} ${pn}`;
      M.push({id: q.id, lv: pl, cls: '', n: q.t.trim() || 'Add output', I: pickInd(q.id, L.output, q.t, 1, o.o, pl), a: asmOf(q.id, outAssume)});
      const acts = lines(q.acts), ar = P.rows[q.id + ':acts'] || {};
      if (acts.length) M.push({id: q.id + ':acts', lv: `${LV.act} ${pn}`, cls: 'act', n: acts.map((a, k) => `${pn}.${k+1} ${a}`), I: [], mov: ar.v || 'Activity reports, attendance registers, photos, financial records', a: ar.a || 'Funds are released on time and local leaders support the project'});
    });
  };
  if (!tr.T) P.ocs.forEach((o, i) => ocRows(o, i, 2));
  else tr.groups.forEach((gp, k) => {
    const ll = `${LV.lto} ${k+1}`, lid = gp.l.id || 'lto-none';
    if (gp.l.id) M.push({id: lid, lv: ll, cls: 'oc1', n: gp.l.t.trim() || 'Add long-term outcome', I: pickInd(lid, L.outcome, gp.l.t, 2, '', ll), a: asmOf(lid, L.assume[(k + 1) % L.assume.length])});
    gp.ocs.forEach(o => ocRows(o, P.ocs.indexOf(o), 1));
  });
  staleEdits = 0;
  if (MODE !== 'toc') render(X);
  if (staleEdits) toast(`Table edits in ${staleEdits} cell${staleEdits > 1 ? 's were' : ' was'} cleared because that part of the form changed.`);
  check(); toc();
  if (window.LFWP && wpMounted) LFWP.render();
  if (window.LFPIRS && pirsMounted && !$('#t-pirs').hidden) LFPIRS.render();
  if (window.LFRISK && riskMounted && !$('#t-risk').hidden) LFRISK.render();
  if (indDirty || staleEdits) { indDirty = false; touch(); }
}

const tag = s => s && s !== CP ? ` <span class="src">[${esc(s)}]</span>` : '';
function render(X) {
  $('#ptitle').textContent = P.title.trim() || 'Your logframe';
  $('#meta').innerHTML = [P.org, SECT[P.sector], X.name, P.loc, P.dur, P.ben ? P.ben + ' ' + (P.grp || 'beneficiaries') : ''].map(s => String(s || '').trim()).filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('');
  $('#fmtnote').textContent = X.note;
  const li = a => a.length ? `<ol>${a.map(x => `<li>${x}</li>`).join('')}</ol>` : '';
  const row = r => {
    const k = c => `${r.id}|${c}`, narr = Array.isArray(r.n) ? r.n : [r.n];
    return `<tr class="${r.cls}"><td class="lv">${esc(r.lv)}</td>` +
      cell(k('n'), narr, narr.map(esc).join('<br>')) +
      cell(k('i'), r.I.map(x => x.t), li(r.I.map(x => esc(x.t) + tag(x.src)))) +
      cell(k('b'), r.I.map(x => x.b), li(r.I.map(x => esc(x.b)))) +
      (X.ms ? cell(k('m'), r.I.map(x => x.m), li(r.I.map(x => esc(x.m)))) : '') +
      cell(k('t'), r.I.map(x => x.tg), li(r.I.map(x => esc(x.tg)))) +
      cell(k('v'), r.mov ? [r.mov] : r.I.map(x => x.s), r.mov ? esc(r.mov) : li(r.I.map(x => esc(x.s)))) +
      cell(k('a'), [r.a], esc(r.a)) + '</tr>';
  };
  $('#mx').innerHTML = `<thead><tr>${X.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${M.map(row).join('')}</tbody>`;
  const tc = (x, c, v) => cell(`tt:${x.row}:${x.id}|${c}`, [v], esc(v));
  $('#tt').innerHTML = `<thead><tr><th>Indicator</th><th>Level</th><th>Standard / source</th><th>Unit</th><th>Disaggregation</th><th>Data source / tool</th><th>Frequency</th><th>Responsible</th></tr></thead><tbody>` +
    TT.map(x => `<tr>${tc(x, 't', x.t)}<td>${esc(x.lv)}</td>${tc(x, 'src', x.src)}${tc(x, 'u', x.u)}${tc(x, 'd', x.d)}${tc(x, 's', x.s)}${tc(x, 'f', x.f)}${tc(x, 'r', 'M&E officer')}</tr>`).join('') + '</tbody>';
  const n = Object.keys(P.edits).length, rb = $('#resetedits');
  if (rb) { rb.hidden = !n; rb.textContent = `Undo all table edits (${n})`; }
  const own = Object.values(P.rows).filter(r => r.ind).length, ob = $('#resetrows');
  if (ob) ob.hidden = !own;
}
// Saves edits typed directly into table cells.
const editTimers = {};
function onCellInput(td) {
  const k = td.dataset.k; clearTimeout(editTimers[k]);
  editTimers[k] = setTimeout(() => {
    P.edits[k] = {v: td.innerText.replace(/\n{3,}/g, '\n\n').trim(), b: td.dataset.b};
    td.classList.add('edited'); touch();
    const n = Object.keys(P.edits).length, rb = $('#resetedits'); if (rb) { rb.hidden = !n; rb.textContent = `Undo all table edits (${n})`; }
  }, 300);
}

/* ---------- quality check ---------- */
const ACT = /^(train|conduct|hold|organi[sz]e|distribute|build|construct|provide|establish|carry out|set up|facilitate|support|develop|implement|deliver|procure|drill|rehabilitate|form|create|run|launch|mobili[sz]e|sensiti[sz]e|hire|recruit|print|buy)\b/i;
const CHANGE = /^(improved|increased|reduced|decreased|enhanced|strengthened|better|greater|higher|lower|sustained)\b/i;
const VAGUE = /\b(etc|and so on|various|stuff|things)\b/i;
function check() {
  const out = [], push = (lvl, title, tip) => out.push({lvl, title, tip});
  const words = s => (s || '').split(/\s+/).filter(Boolean).length, goal = P.goal.trim();
  const LV = LVs(), tr = tree(), T = tr.T;
  if (!goal) push('bad', 'Add a goal', 'State the long-term change your project contributes to, e.g. "Improved health of households in Nyakach".');
  else if (words(goal) < 5) push('warn', 'Make the goal more specific', 'Say what changes, for whom and where. Five or more words is usually needed.');
  else if (ACT.test(goal)) push('bad', 'The goal describes an activity', 'A goal is a long-term change, not something you do. Start with the change, e.g. "Reduced…", "Improved…".');
  if (!P.loc.trim()) push('warn', 'Add the project location', 'Indicators and the goal read better when they name the place.');
  if (MODE !== 'toc' && needBen) push('bad', 'Add the number of beneficiaries', 'Some targets are counts worked out from the number of beneficiaries. They show "—" until you add it.');
  const filled = P.ocs.filter(o => o.o.trim());
  if (!filled.length) push('bad', `Add at least one ${T ? 'intermediate outcome' : 'outcome'}`, 'Outcomes are the changes in people or systems that your outputs lead to.');
  if (!T && P.ocs.length > 4) push('warn', `You have ${P.ocs.length} outcomes`, 'Most donors expect two to four outcomes. Consider merging related ones.');
  if (T) {
    const ltos = P.ltos.filter(l => l.t.trim());
    if (!ltos.length) push('bad', 'Add long-term outcomes', 'Add the lasting changes your intermediate outcomes add up to, then link each intermediate outcome to one of them.');
    if (P.ltos.length > 4) push('warn', `You have ${P.ltos.length} long-term outcomes`, 'Two to four long-term outcomes is usual. Consider merging related ones.');
    P.ltos.forEach((l, k) => {
      const t = l.t.trim(), lab = `${LV.lto} ${k+1}`;
      if (!t) push('bad', `${lab} is empty`, 'Write the lasting change, or remove it.');
      if (ACT.test(t)) push('bad', `${lab} reads like an activity`, 'Long-term outcomes are lasting changes, e.g. "Sustained reduction in…", "Improved…".');
      if (!tr.groups[k] || !tr.groups[k].ocs.length) push('warn', `${lab} has no intermediate outcomes`, 'Link at least one intermediate outcome to it with "Contributes to", or remove it.');
      if (goal && t.toLowerCase() === goal.toLowerCase()) push('bad', `${lab} repeats the goal`, 'The goal is the wider change; long-term outcomes are what your project achieves towards it.');
    });
    if (P.ltos.length && tr.unlinked.length) push('warn', `${tr.unlinked.length} intermediate outcome${tr.unlinked.length > 1 ? 's are' : ' is'} not linked`, 'Choose which long-term outcome each one contributes to. Unlinked ones are shown under the first.');
  }
  const seen = new Set();
  P.ocs.forEach(o => {
    const n = tr.num[o.id], ot = o.o.trim(), lab = `${LV.oc} ${n}`, outs = o.outs.filter(q => q.t.trim());
    if (!ot) { if (outs.length || o.outs.some(q => lines(q.acts).length)) push('bad', `${lab} has no statement`, 'Write the change this group of outputs will bring about.'); return; }
    if (ACT.test(ot)) push('bad', `${lab} reads like an activity`, `"${ot.slice(0, 60)}…" describes what you will do. Describe the change instead, e.g. "Increased…", "Improved…".`);
    if (VAGUE.test(ot)) push('warn', `${lab} uses vague words`, 'Avoid "etc." and "various". Name exactly what changes.');
    if (!outs.length) push('bad', `${lab} has no outputs`, 'List what the project will deliver (trainings held, water points built) that leads to this outcome.');
    if (outs.length > 5) push('warn', `${lab} has ${outs.length} outputs`, 'Three to five outputs per outcome keeps a logframe readable.');
    o.outs.forEach(q => {
      const p = q.t.trim(), pl = `${LV.out} ${tr.num[q.id]}`;
      if (!p) { if (lines(q.acts).length) push('bad', `${pl} has activities but no output`, 'Write what these activities deliver.'); return; }
      if (!lines(q.acts).length) push('warn', `${pl} has no activities`, 'Add the main activities that will produce this output.');
      if (ACT.test(p)) push('warn', `${pl} reads like an activity`, 'Write outputs as things delivered, e.g. "Water points constructed" rather than "Construct water points".');
      if (CHANGE.test(p)) push('warn', `${pl} reads like an outcome`, `"${p.slice(0, 50)}" describes a change. Outputs are what you deliver; changes belong at outcome level.`);
    });
    [ot, ...outs.map(q => q.t.trim())].forEach(s => { const k = s.toLowerCase(); if (seen.has(k)) push('warn', 'Repeated statement', `"${s.slice(0, 60)}" appears more than once.`); seen.add(k); });
  });
  if (goal && filled.some(o => o.o.trim().toLowerCase() === goal.toLowerCase())) push('bad', 'An outcome repeats the goal', 'The goal is the wider change; outcomes are the specific changes your project achieves.');
  const bad = out.filter(x => x.lvl === 'bad').length, warn = out.filter(x => x.lvl === 'warn').length;
  const score = Math.max(0, 100 - bad * 15 - warn * 6);
  if (!out.length) push('ok', 'No problems found', MODE === 'toc' ? 'The pathway reads well. Read it from the bottom up to check each step follows from the one before.' : 'The logic reads well. Check the indicators against your donor\'s required list before submitting.');
  const nOut = P.ocs.reduce((a, o) => a + o.outs.filter(q => q.t.trim()).length, 0);
  const nAct = P.ocs.reduce((a, o) => a + o.outs.reduce((b, q) => b + lines(q.acts).length, 0), 0);
  const s = n => n === 1 ? '' : 's';
  push('ok', `${T ? P.ltos.length + ' long-term, ' + filled.length + ' intermediate outcome' + s(filled.length) : filled.length + ' outcome' + s(filled.length)}, ${nOut} output${s(nOut)}, ${nAct} activit${nAct === 1 ? 'y' : 'ies'}${MODE === 'toc' ? '' : ', ' + TT.length + ' indicators'}`,
    MODE === 'toc' ? 'Each step of the pathway is shown in the diagram. Add your own assumptions to make the logic explicit.' : 'Each outcome and output has standard indicators with baselines, targets and means of verification.');
  $('#qscore').textContent = score;
  $('#qbar').style.width = score + '%';
  $('#qbadge').textContent = bad + warn ? `(${bad + warn})` : '';
  $('#qlist').innerHTML = out.map(x => `<li class="${x.lvl}"><div><strong>${esc(x.title)}</strong><small>${esc(x.tip)}</small></div></li>`).join('');
}

/* ---------- theory of change ---------- */
const lc = s => s ? s[0].toLowerCase() + s.slice(1) : s;
const list = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
let TOCDATA = null;
function toc() {
  const L = LIB[P.sector] || Object.values(LIB)[0], g = P.grp.trim() || 'target households', LV = LVs(), tr = tree();
  const order = tr.groups.flatMap(gp => gp.ocs);
  const ocData = order.map(o => { const n = tr.num[o.id];
    return {label: `${LV.oc} ${n}`, text: o.o.trim() || 'Add outcome statement', assume: L.assume[P.ocs.indexOf(o) % L.assume.length],
      outs: o.outs.filter(q => q.t.trim()).map(q => ({label: `${LV.out} ${tr.num[q.id]}`, text: q.t.trim()})),
      acts: o.outs.flatMap(q => lines(q.acts).map((a, k) => ({label: `${tr.num[q.id]}.${k+1}`, text: a})))}; });
  let pos = 0;
  TOCDATA = {title: P.title.trim(), goal: P.goal.trim(), custom: lines(P.asm), labels: [LV.g, LV.lto || LV.oc, LV.oc, LV.out],
    assume: {act: 'Funds are released on time and local leaders support the project', out: `${g[0].toUpperCase() + g.slice(1)} take part actively in project activities`, goal: 'Political and security situation in ' + (P.loc.trim() || 'the project area') + ' remains stable'},
    ocs: ocData,
    ltos: tr.T ? tr.groups.map((gp, k) => ({label: `${LV.lto} ${k+1}`, text: (gp.l.t || '').trim() || 'Add long-term outcome', assume: L.assume[(k + 1) % L.assume.length], ios: gp.ocs.map(() => pos++)})) : []};
  drawToc();
  if (MODE === 'toc') {
    $('#ptitle').textContent = P.title.trim() || 'Your theory of change';
    $('#meta').innerHTML = [P.org, P.loc, P.dur].map(s => String(s || '').trim()).filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('');
  }
  const para = o => { const ps = o.outs.map(q => q.t.trim()).filter(Boolean).map(lc), as = o.outs.flatMap(q => lines(q.acts)).map(lc);
    return `<p><strong>${esc(LV.oc)} ${esc(tr.num[o.id])}.</strong> If we ${esc(list(as) || 'carry out the planned activities')}, then ${esc(list(ps) || 'the planned outputs will be delivered')}. If these outputs are delivered, then we expect ${esc(lc(o.o.trim()))}, provided that ${esc(lc(L.assume[P.ocs.indexOf(o) % L.assume.length]))}.</p>`; };
  const st = [];
  tr.groups.forEach((gp, k) => {
    gp.ocs.forEach(o => { if (o.o.trim()) st.push(para(o)); });
    if (tr.T && gp.l.t && gp.l.t.trim()) { const ios = gp.ocs.map(o => lc(o.o.trim())).filter(Boolean);
      if (ios.length) st.push(`<p><strong>${esc(LV.lto)} ${k+1}.</strong> If ${esc(list(ios))} ${ios.length > 1 ? 'are' : 'is'} achieved, then over time we expect ${esc(lc(gp.l.t.trim()))}, provided that ${esc(lc(L.assume[(k + 1) % L.assume.length]))}.</p>`); }
  });
  if (P.goal.trim()) st.push(`<p><strong>Overall.</strong> If these ${tr.T ? 'long-term outcomes' : 'outcomes'} are achieved, they will contribute to ${esc(lc(P.goal.trim()))}.</p>`);
  $('#tocn').innerHTML = st.join('') || '<p class="mute">Add outcomes, outputs and activities to see the theory of change.</p>';
}

/* ---------- theory of change graphics ---------- */
const tocPref = (() => { try { return JSON.parse(localStorage.getItem('lfk-toc')) || {}; } catch (e) { return {}; } })();
let tocT = TOC.TPL[tocPref.t] ? tocPref.t : 'chain', tocP = TOC.PAL[tocPref.p] ? tocPref.p : 'green';
function thumb(t) {
  const Pl = TOC.PAL[tocP], r = (x, y, w, h, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${f}"/>`;
  const svg = b => `<svg viewBox="0 0 120 70" aria-hidden="true">${b}</svg>`;
  if (t === 'chain') return svg([0,1,2].map(i => r(6 + i*28, 14, 20, 10, [Pl.actLine,Pl.outLine,Pl.ocLine][i]) + r(6 + i*28, 28, 20, 10, [Pl.actLine,Pl.outLine,Pl.ocLine][i]) + `<path d="M${28+i*28} 26 l4 0" stroke="${Pl.arrow}" stroke-width="2"/>`).join('') + r(90, 20, 24, 14, Pl.goal));
  if (t === 'tree') return svg(r(36, 6, 48, 12, Pl.goal) + `<path d="M60 18v6M30 24h60M30 24v5M90 24v5" stroke="${Pl.arrow}" stroke-width="1.5" fill="none"/>` + r(12, 30, 36, 10, Pl.oc) + r(72, 30, 36, 10, Pl.oc) + r(18, 44, 30, 7, Pl.outLine) + r(18, 54, 30, 7, Pl.outLine) + r(78, 44, 30, 7, Pl.outLine) + r(78, 54, 30, 7, Pl.outLine));
  if (t === 'logic') return svg([0,1,2,3].map(i => `<polygon points="${4+i*28},8 ${26+i*28},8 ${31+i*28},16 ${26+i*28},24 ${4+i*28},24 ${(i?9:4)+i*28},16" fill="${Pl.steps[i]}"/>` + [0,1,2].map(k => r(8+i*28, 32+k*10, 16, 4, Pl.actLine)).join('')).join(''));
  return svg([0,1,2,3].map(i => r(4 + i*28, 54 - (i+1)*11, 28, (i+1)*11 + 8, Pl.steps[i])).join(''));
}
function drawTpls() { $('#tpls').innerHTML = Object.entries(TOC.TPL).map(([k, v]) => `<button type="button" data-t="${k}" aria-pressed="${k === tocT}">${thumb(k)}<span>${esc(v)}</span></button>`).join(''); }
function drawToc() { if (TOCDATA) $('#tocsvg').innerHTML = TOC.draw(TOCDATA, tocT, tocP, {credit: credit()}); }
// "Made with LogframeKit" credit: always on unless a paid plan is active.
function credit() { const c = $('#credit'); return !(LF.paid() && c && !c.checked); }
function drawCredit() { const c = $('#credit'); if (!c) return;
  c.disabled = !LF.paid(); if (!LF.paid()) c.checked = true;
  $('#creditnote').innerHTML = LF.paid() ? 'Untick to remove the credit from diagrams and downloads.' : 'Removing the credit is part of <a href="#" data-unlock="credit">LogframeKit Pro</a>.';
  drawToc(); }
on('#credit', 'change', () => drawToc());
window.addEventListener('lfk-plan', () => { drawCredit(); if (P) gen(); });
function savePref() { try { localStorage.setItem('lfk-toc', JSON.stringify({t: tocT, p: tocP})); } catch (e) {} }
$('#tocpal').innerHTML = Object.entries(TOC.PAL).map(([k, v]) => `<option value="${k}">${esc(v.name)}</option>`).join('');
$('#tocpal').value = tocP;
drawTpls();
$('#tpls').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; tocT = b.dataset.t; savePref(); drawTpls(); drawToc(); });
$('#tocpal').addEventListener('change', e => { tocP = e.target.value; savePref(); drawTpls(); drawToc(); });
const tocName = ext => `${slug()}-theory-of-change-${tocT}.${ext}`;
$('#tocsvgdl').addEventListener('click', () => { if (!pro('diagram')) return; save(new Blob([TOC.draw(TOCDATA, tocT, tocP, {credit: credit()})], {type: 'image/svg+xml'}), tocName('svg')); flash('SVG downloaded.'); });
$('#tocpng').addEventListener('click', async () => {
  if (!pro('diagram')) return;
  try { save(await TOC.png(TOC.draw(TOCDATA, tocT, tocP, {credit: credit()})), tocName('png')); flash('Image downloaded.'); }
  catch (e) { flash('The image could not be made in this browser. Try "Download SVG".'); }
});

/* ---------- copy, downloads, backups ---------- */
const slug = () => ((P && P.title.trim()) || 'logframe').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'logframe';
function tsv(t) { return [...t.rows].map(r => [...r.cells].map(c => c.innerText.replace(/\s*\n\s*/g, ' | ').trim()).join('\t')).join('\n'); }
function cleanTable(t) {
  const c = t.cloneNode(true);
  c.querySelectorAll('[contenteditable]').forEach(e => e.removeAttribute('contenteditable'));
  c.querySelectorAll('[data-l],[data-k],[data-b]').forEach(e => { e.removeAttribute('data-l'); e.removeAttribute('data-k'); e.removeAttribute('data-b'); e.classList.remove('edited'); });
  c.querySelectorAll('.src').forEach(e => e.setAttribute('style', 'color:#00824c;font-size:8pt'));
  return c.innerHTML;
}
async function copy(id) {
  const t = $(id), html = `<table border="1" style="border-collapse:collapse;font-family:Calibri,Arial;font-size:10pt">${cleanTable(t)}</table>`;
  try { await navigator.clipboard.write([new ClipboardItem({'text/html': new Blob([html], {type:'text/html'}), 'text/plain': new Blob([tsv(t)], {type:'text/plain'})})]); flash('Copied. Paste into Word or Excel.'); }
  catch (e) { try { await navigator.clipboard.writeText(tsv(t)); flash('Copied as plain table text.'); } catch (e2) { flash('Copy was blocked. Select the table and copy it manually.'); } }
}
function save(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
async function exportProjects(all) {
  await flush();
  const recs = all ? await LFS.list() : [{id: cur, data: P}];
  const name = all ? `logframekit-backup-${new Date().toISOString().slice(0, 10)}.json` : `${slug()}.logframekit.json`;
  save(new Blob([LFP.backupFile(recs.map(r => r.data))], {type: 'application/json'}), name);
  markBackup(recs.map(r => r.id));
  flash(all ? `Backup of ${recs.length} project${recs.length === 1 ? '' : 's'} downloaded.` : 'Project backup downloaded.');
}
async function importFile(f) {
  try {
    const {projects} = LFP.parseBackup(await f.text());
    await flush();
    let first = null;
    for (const p of projects) { const id = LFP.uid('p'); await LFS.put(id, p, null); first = first || id; }
    await openProject(first);
    toast(projects.length === 1 ? 'Project imported as a new project. Your other projects are unchanged.' : `${projects.length} projects imported. Your other projects are unchanged.`);
  } catch (e) {
    toast(e && e.full ? 'Not imported: this browser\'s storage is full.' : (e && e.message) || 'That file could not be imported.');
  }
}
// Text of a table cell with line breaks kept, even when its tab is hidden.
function textOf(el) {
  const c = el.cloneNode(true);
  c.querySelectorAll('br').forEach(x => x.replaceWith('\n'));
  c.querySelectorAll('div,p,li').forEach(x => x.append('\n'));
  return c.textContent.split('\n').map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
async function buildModel() {
  await flush();
  const X = fmtX();
  const cellOf = td => {
    const ol = td.querySelector('ol');
    if (ol && !td.classList.contains('edited')) return {list: true, items: [...ol.children].map(li => {
      const s = li.querySelector('.src'), c = li.cloneNode(true); c.querySelectorAll('.src').forEach(x => x.remove());
      return {t: c.textContent.replace(/\s+/g, ' ').trim(), src: s ? s.textContent.replace(/^\[|\]$/g, '').trim() : ''}; })};
    return {list: false, items: textOf(td).map(t => ({t}))};
  };
  const mx = $('#mx'), tt = $('#tt');
  let png = null, w = 0, h = 0;
  try { const svg = TOC.draw(TOCDATA, tocT, tocP, {credit: credit()}); const vb = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/); w = +vb[1]; h = +vb[2]; png = await TOC.png(svg); } catch (e) {}
  return {
    title: P.title.trim() || 'Logframe',
    meta: [P.org, SECT[P.sector], P.loc, P.dur, X.name].map(x => String(x || '').trim()).filter(Boolean).join(' · '),
    cols: X.cols,
    rows: [...mx.tBodies[0].rows].map(r => ({cls: r.className, cells: [...r.cells].map(cellOf)})),
    tt: {cols: [...tt.tHead.rows[0].cells].map(c => c.textContent.trim()), rows: [...tt.tBodies[0].rows].map(r => [...r.cells].map(c => textOf(c).join(' ')))},
    toc: {png, w, h, statement: [...String(P.tocn || '').split('\n').map(x => x.trim()).filter(Boolean), ...$$('#tocn p').map(p => p.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean)]},
    credit: credit(), file: slug() + '-logframe'
  };
}
let exporting = false;
async function runExport(kind, label) {
  if (exporting || !pro('export')) return;
  exporting = true; flash(`Preparing ${label}…`);
  try { await LFX[kind](await buildModel()); flash(`${label} downloaded.`); }
  catch (e) { console.error(e); flash(`The ${label} could not be made. Check your internet connection and try again.`); }
  finally { exporting = false; }
}
/* ---------- Pro proposal features (separate modules) ---------- */
// Outputs in logframe order with their activities, for the work plan.
function wpItems() {
  const tr = tree(), LV = LVs();
  return tr.groups.flatMap(g => g.ocs).flatMap(o => o.outs.map(q => ({id: q.id, num: tr.num[q.id], label: LV.out, t: q.t.trim(), acts: lines(q.acts)})));
}
const docMeta = () => ({title: P.title.trim() || 'Logframe', meta: [P.org, SECT[P.sector], P.loc, P.dur].map(x => String(x || '').trim()).filter(Boolean).join(' · '),
  file: slug(), credit: credit()});
// Runs a Pro download from one of the export modules, loading it on first use.
async function runPro(label, mods, fn) {
  if (exporting || !pro('export')) return;
  exporting = true; flash(`Preparing ${label}…`);
  try { for (const m of ['assets/export-kit.js', ...mods]) await LF.load(m); await flush(); await fn(); flash(`${label} downloaded.`); }
  catch (e) { console.error(e); flash(`The ${label} could not be made. Check your internet connection and try again.`); }
  finally { exporting = false; }
}
let wpMounted = false;
if (window.LFWP && $('#wpbox')) {
  LFWP.mount($('#wpbox'), {project: () => P, items: wpItems, changed: touch,
    download: kind => runPro(kind === 'xlsx' ? 'Excel work plan' : 'Word work plan', ['assets/export-workplan.js'], () => {
      const items = wpItems(), plan = LFWP.model(P, items), quarterModel = LFWP.model({...P, plan: {...P.plan, unit: 'quarter'}}, items);
      return LFXW[kind === 'xlsx' ? 'excel' : 'word']({...docMeta(), plan, quarterModel});
    })});
  wpMounted = true;
}
// Indicators in the logframe for the PIRS, with the user's table edits applied.
function pirsItems() {
  const lineList = key => P.edits[key] ? P.edits[key].v.split('\n').map(x => x.replace(/^\s*\d+[.)]\s*/, '').replace(/\s*\[[^\]]*\]\s*$/, '').trim()).filter(Boolean) : null;
  const ttEdit = (r, id, c) => (P.edits[`tt:${r}:${id}|${c}`] || {}).v;
  const out = [];
  M.forEach(r => {
    if (!r.I.length) return;
    const L = {i: lineList(`${r.id}|i`), b: lineList(`${r.id}|b`), m: lineList(`${r.id}|m`), t: lineList(`${r.id}|t`), v: lineList(`${r.id}|v`)};
    const pick = (arr, k, d) => arr && arr.length === r.I.length ? arr[k] : d;
    r.I.forEach((x, k) => {
      const tt = TT.find(y => y.row === r.id && y.id === x.id) || {};
      out.push({key: `${r.id}|${x.id}`, t: ttEdit(r.id, x.id, 't') || pick(L.i, k, x.t), lv: r.lv, result: Array.isArray(r.n) ? r.n.join('; ') : r.n,
        type: r.cls.includes('goal') ? 'Impact' : /oc1|io/.test(r.cls) ? 'Outcome' : 'Output',
        u: ttEdit(r.id, x.id, 'u') || tt.u, d: ttEdit(r.id, x.id, 'd') || tt.d, f: ttEdit(r.id, x.id, 'f') || tt.f,
        s: ttEdit(r.id, x.id, 's') || pick(L.v, k, x.s), src: ttEdit(r.id, x.id, 'src') || x.src || '',
        b: pick(L.b, k, x.b), m: pick(L.m, k, x.m), tg: pick(L.t, k, x.tg)});
    });
  });
  return out;
}
let pirsMounted = false;
if (window.LFPIRS && $('#pirsbox')) {
  LFPIRS.mount($('#pirsbox'), {project: () => P, items: pirsItems, changed: touch,
    download: kind => runPro(kind === 'pdf' ? 'PIRS (PDF)' : 'PIRS (Word)', ['assets/export-pirs.js'], () =>
      LFXP[kind === 'pdf' ? 'pdf' : 'word']({...docMeta(), sheets: LFPIRS.sheets(P, pirsItems())}))});
  pirsMounted = true;
  on('#b-pirs', 'click', () => LFPIRS.render());
}
// Assumptions per logframe row (with table edits applied), for the risk register.
function riskItems() {
  return M.map(r => {
    const ed = P.edits[`${r.id}|a`], txt = ed ? ed.v : r.a;
    return {id: r.id, lv: r.lv, lines: String(txt || '').split('\n').map(x => x.replace(/^\s*[•\-*–]\s*/, '').trim()).filter(Boolean)};
  }).filter(x => x.lines.length);
}
let riskMounted = false;
if (window.LFRISK && $('#riskbox')) {
  LFRISK.mount($('#riskbox'), {project: () => P, items: riskItems, changed: touch,
    download: kind => runPro(kind === 'xlsx' ? 'Excel risk register' : 'Word risk register', ['assets/export-risks.js'], () =>
      LFXR[kind === 'xlsx' ? 'excel' : 'word']({...docMeta(), risks: LFRISK.model(P, riskItems())}))});
  riskMounted = true;
  on('#b-risk', 'click', () => LFRISK.render());
}
// Theory of change narrative (free text, also filled by AI drafts).
on('#tocnarr', 'input', e => { P.tocn = e.target.value.slice(0, 6000); touch(); });
// AI draft from a report (assets/ai-extract.js, assets/ai-ui.js; server: netlify/functions/generate-from-report.mjs).
on('#aidraft', 'click', async () => {
  try {
    await Promise.all([LF.load('assets/importer.js'), LF.load('assets/ai-extract.js'), LF.load('assets/ai-ui.js')]);
    LFAI.start({onSave: async p => {
      await createProject(p);
      toast(MODE === 'toc' ? 'AI draft saved as a new project. Your other projects are unchanged.' : 'AI draft saved as a new project. Check the Theory of change tab for the narrative.');
    }});
  } catch (err) { toast('The AI drafting window could not load. Check your connection and try again.'); }
});
let ft; function flash(m) { const el = $('#msg'); if (!el) return toast(m); el.textContent = m; clearTimeout(ft); ft = setTimeout(() => el.textContent = '', 4000); }

/* ---------- tabs ---------- */
// Only the output tabs (the Pro window has tabs of its own without aria-controls).
$$('[role=tab][aria-controls]').forEach(b => b.addEventListener('click', () => {
  $$('[role=tab][aria-controls]').forEach(x => { x.setAttribute('aria-selected', x === b); $('#' + x.getAttribute('aria-controls')).hidden = x !== b; });
}));

/* ---------- events ---------- */
// The outcome-level choice is shown as two radio cards; the hidden #olv select keeps the value.
function syncOlv() { $$('input[name="olv-r"]').forEach(r => r.checked = r.value === $('#olv').value); }
$$('input[name="olv-r"]').forEach(r => r.addEventListener('change', e => {
  e.stopPropagation(); const s = $('#olv'); s.value = r.value; s.dispatchEvent(new Event('input', {bubbles: true}));
}));
$('#f').addEventListener('submit', e => e.preventDefault());
$('#f').addEventListener('input', e => {
  const t = e.target;
  if (t.name === 'olv-r') return;
  if (!P || t.id === 'plist' || t.id === 'pfile') return;
  const f = t.dataset.f;
  if (f === 'lt') { const l = P.ltos.find(x => x.id === t.closest('[data-lto]').dataset.lto); if (l) l.t = t.value;
    // Update the "Contributes to" choices in place so typing is not interrupted.
    $$('select[data-f="lto"]').forEach(s => { const v = s.value; s.innerHTML = ltoOptions(v); s.value = v; }); }
  else if (f === 'o') { const o = findOc(t.closest('[data-oc]').dataset.oc); if (o) o.o = t.value; }
  else if (f === 'lto') { const o = findOc(t.closest('[data-oc]').dataset.oc); if (o) o.lto = t.value; drawStructure(); }
  else if (f === 't' || f === 'acts') { const {q} = findOut(t.closest('[data-out]').dataset.out); if (q) q[f] = t.value; }
  else if (t.id === 'fmt' && MODE !== 'toc' && t.value !== 'std' && !LF.paid()) { t.value = P.fmt in FMT && P.fmt !== 'std' ? P.fmt : 'std'; pro('format'); return; }
  else if (t.id === 'olv' || t.id === 'fmt') { P[t.id] = t.value;
    if (t.id === 'olv') syncOlv();
    if (t.id === 'olv' && t.value === 'two' && !P.ltos.length) { P.ltos.push(LFP.newLto('')); P.ocs.forEach(o => o.lto = P.ltos[0].id); }
    drawStructure(); }
  gen(); touch();
});
$('#f').addEventListener('change', e => { if (e.target.id === 'plist') openProject(e.target.value); });
$('#f').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) onAction(b.dataset.act, b); });
on('#savebar', 'click', e => { const b = e.target.closest('[data-act]'); if (b) onAction(b.dataset.act, b); });
on('#addlto', 'click', () => { P.ltos.push(LFP.newLto('')); drawStructure(); gen(); touch(); const ts = $$('#ltos textarea'); if (ts.length) ts[ts.length - 1].focus(); });
$('#addoc').addEventListener('click', () => {
  const lastLto = P.ltos.length ? P.ltos[P.ltos.length - 1].id : '';
  P.ocs.push(LFP.newOc('', lastLto)); drawStructure(); gen(); touch();
  const c = $(`[data-oc="${P.ocs[P.ocs.length - 1].id}"] textarea[data-f="o"]`); if (c) c.focus();
});
$('#sample').addEventListener('click', () => newProject(sample(), 'Sample opened as a new project. Your other projects are unchanged.'));
$('#clear').addEventListener('click', () => {
  const snap = snapshot();
  P = LFP.blank({sector: P.sector, fmt: P.fmt}); setForm(); touch();
  toast('Form cleared.', restore(snap));
});
$('#pnew').addEventListener('click', () => newProject(LFP.blank({sector: P ? P.sector : 'wash'})));
$('#pdup').addEventListener('click', async () => { const d = JSON.parse(snapshot()); d.title = (d.title || 'Untitled project') + ' (copy)'; await newProject(d, 'Copy created.'); });
$('#pdel').addEventListener('click', async () => {
  const gone = await LFS.del(cur), list = await LFS.list();
  if (list.length) await openProject(list[0].id); else await createProject(LFP.blank());
  if (gone) toast(`"${gone.data.title || 'Untitled project'}" deleted.`, async () => { await LFS.put(gone.id, gone.data, null, gone.updated); await openProject(gone.id); toast('Project restored.'); });
});
on('#pexp', 'click', () => exportProjects(false));
on('#pexpall', 'click', () => exportProjects(true));
on('#pimp', 'click', () => $('#pfile').click());
on('#pfile', 'change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); });
on('#dlw', 'click', () => runExport('word', 'Word file'));
on('#dlx', 'click', () => runExport('excel', 'Excel file'));
on('#dlp', 'click', () => runExport('pdf', 'PDF'));
on('#cpy', 'click', () => pro('copy') && copy('#mx'));
on('#cpy2', 'click', () => pro('copy') && copy('#tt'));
// Import a logframe from Excel or Word (parsing in assets/importer.js, preview in assets/import-ui.js).
async function importUi() {
  await Promise.all([LF.load('assets/vendor/exceljs.min.js'), LF.load('assets/importer.js'), LF.load('assets/import-ui.js')]);
  return window.LFIUI;
}
on('#limp', 'click', () => $('#lfile').click());
on('#lfile', 'change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  flash('Reading ' + f.name + '…');
  try {
    const ui = await importUi();
    await ui.open(f, {lib: LIB, sect: SECT, onImport: async p => {
      await createProject(p);
      toast('Logframe imported as a new project. Your other projects are unchanged.');
    }});
  } catch (err) { toast('The importer could not load. Check your connection and try again.'); }
});
on('#ltpl', 'click', async () => { try { (await importUi()).template(); } catch (err) { toast('The template could not be made. Check your connection and try again.'); } });
on('#resetrows', 'click', () => { const snap = snapshot(); Object.values(P.rows).forEach(r => delete r.ind); gen(); touch(); toast('Your own indicators were replaced with suggestions.', restore(snap)); });
on('#resetedits', 'click', () => { const snap = snapshot(); P.edits = {}; gen(); touch(); toast('Table edits undone.', restore(snap)); });
on('#mx', 'input', e => { const td = e.target.closest('td[data-k]'); if (td) onCellInput(td); });
on('#tt', 'input', e => { const td = e.target.closest('td[data-k]'); if (td) onCellInput(td); });
on('#cpys', 'click', async () => {
  if (!pro('copy')) return;
  const txt = $$('#tocn p').map(p => p.innerText).join('\n\n');
  try { await navigator.clipboard.writeText(txt); flash('Statement copied.'); } catch (e) { flash('Copy was blocked. Select the text and copy it manually.'); }
});

/* ---------- start ---------- */
Promise.all([LF.lib(), LFS.init(), window.LFL && LFL.ready]).then(async ([d]) => {
  SECT = d.sectors; LIB = d.lib;
  for (const v of Object.values(LIB)) for (const lv of ['goal', 'outcome', 'output']) v[lv].forEach(it => BYID[it.id] = it);
  $('#sector').innerHTML = Object.entries(SECT).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  $('#fmt').innerHTML = Object.entries(FMT).map(([k, v]) => `<option value="${k}">${esc(v.name)}</option>`).join('');
  const want = location.hash.slice(1);
  drawCredit();
  // A sector or example link opens as a new project (or, on the free plan with a project already saved, offers to).
  let pending = null, pmsg = '';
  if (LIB[want]) { history.replaceState(null, '', location.pathname); pending = LFP.blank({sector: want}); }
  if (want.startsWith('ex-')) {
    history.replaceState(null, '', location.pathname);
    try {
      const e = (await (await fetch('data/toc-examples.json')).json())[want.slice(3)];
      if (e) { tocT = e.tpl; tocP = e.pal; $('#tocpal').value = tocP; savePref(); drawTpls();
        pending = LFP.normalize(e.project); pending.note = ''; pmsg = 'Example opened as a new project. Edit it to make it yours.'; }
    } catch (err) {}
  }
  const last = LFS.current(), all = await LFS.list();
  // generator.html#ai (from the home page) opens the AI draft window.
  // Links from landing pages: #ai opens the AI window; #pirs, #workplan and #risks open those tabs.
  const TABS = {'#pirs': '#b-pirs', '#workplan': '#b-wp', '#risks': '#b-risk'};
  const aiHash = () => {
    const h = location.hash;
    if (h === '#ai' && $('#aidraft')) { history.replaceState(null, '', location.pathname); setTimeout(() => $('#aidraft').click(), 300); }
    else if (TABS[h] && $(TABS[h])) { history.replaceState(null, '', location.pathname); $(TABS[h]).click(); setTimeout(() => $('.out').scrollIntoView({behavior: 'smooth', block: 'start'}), 200); }
  };
  if (!all.length) { await createProject(pending || sample(), pmsg); return aiHash(); }
  if (!(last && await openProject(last))) await openProject(all[0].id);
  aiHash();
  if (pending) return newProject(pending, pmsg);
}).catch(err => { console.error(err); $('#qlist').innerHTML = '<li class="bad"><div><strong>The builder could not start.</strong><small>Please refresh the page.</small></div></li>'; });
}
