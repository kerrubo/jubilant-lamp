// LogframeKit builder: projects, donor formats, indicator matching, quality check,
// theory of change, Word and Excel downloads. Indicators come from data/indicators.json.
{
const $ = s => document.querySelector(s);
const esc = LF.esc, CP = LF.CP;
const MODE = document.body.dataset.mode || 'lf';   // 'lf' = logframe builder, 'toc' = theory of change only
const FALL = ['title','org','sector','fmt','loc','dur','grp','ben','goal','olv','lto','asm'];
const F = FALL.filter(k => document.getElementById(k));
const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };
let SECT = {}, LIB = {}, ocs = [], M = [], TT = [], cur = null;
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

const SAMPLE = {title:'Amani Witu Peace Project',org:'Sample Community Organisation',sector:'peace',fmt:'std',loc:'Witu, Lamu County',dur:'2 years',grp:'community members',ben:5000,
  goal:'Reduced inter-communal violence and stronger social cohesion among communities in Witu',
  ocs:[{o:'Improved trust and collaboration between farming and pastoralist communities',p:'Inter-community dialogue forums and joint cultural and sports events held\nNatural resource management committees formed with representation from all groups',a:'Hold monthly inter-community dialogue forums\nOrganise joint peace tournaments and cultural days\nForm and train grazing and water resource committees'},
       {o:'Strengthened local structures to prevent and resolve disputes',p:'Peace committee members trained in mediation\nCommunity early warning system set up',a:'Train peace committee members in mediation and do-no-harm\nSet up early warning focal points and an SMS reporting line\nHold quarterly review meetings with the county security committee'}]};
const BLANK = () => ({title:'',org:'',sector:'wash',fmt:'std',loc:'',dur:'',grp:'',ben:'',goal:'',olv:'one',lto:'',ocs:[{o:'',p:'',a:'',l:'0'}]});

/* ---------- saved projects (this browser) ---------- */
const store = {
  all() { try { return JSON.parse(localStorage.getItem('lfk-projects')) || {}; } catch (e) { return {}; } },
  put(all) { try { localStorage.setItem('lfk-projects', JSON.stringify(all)); return true; } catch (e) { return false; } },
  cur(id) { try { if (id === undefined) return localStorage.getItem('lfk-current'); localStorage.setItem('lfk-current', id); } catch (e) {} }
};
const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function drawList() {
  const all = store.all();
  const ids = Object.keys(all).sort((a, b) => (all[b].updated || 0) - (all[a].updated || 0));
  $('#plist').innerHTML = ids.map(id => `<option value="${id}">${esc(all[id].data.title || 'Untitled project')}</option>`).join('');
  $('#plist').value = cur;
}
function saveCur(d) {
  const all = store.all();
  all[cur] = {data: d, updated: Date.now()};
  if (!store.put(all)) $('#pnote').textContent = 'This browser is not saving projects. Use "Save to file" to keep your work.';
  const o = $('#plist').querySelector(`option[value="${cur}"]`);
  if (o) o.textContent = d.title || 'Untitled project'; else drawList();
}
function openProject(id) {
  const all = store.all();
  if (!all[id]) return;
  cur = id; store.cur(id); drawList(); setForm(all[id].data);
}
function createProject(data) {
  cur = newId(); store.cur(cur);
  const all = store.all(); all[cur] = {data, updated: Date.now()}; store.put(all);
  drawList(); setForm(data);
}

/* ---------- form ---------- */
const two = () => $('#olv').value === 'two';
const fmtX = () => FMT[$('#fmt').value] || FMT.std;
// Level names for the current format and outcome mode.
function LVs() {
  const X = fmtX();
  return two() ? {g: X.lv2[0], lto: X.lv2[1], oc: X.lv2[2], out: X.lv2[3], act: X.lv2[4]} : {g: X.lv[0], oc: X.lv[1], out: X.lv[2], act: X.lv[3]};
}
// Groups intermediate outcomes under long-term outcomes; returns [{t, ios:[index]}].
function groups(ltoText) {
  const ltos = lines(ltoText ?? $('#lto').value);
  const gs = (ltos.length ? ltos : ['']).map(t => ({t, ios: []}));
  ocs.forEach((o, i) => { let k = parseInt(o.l); if (!(k >= 0 && k < gs.length)) k = 0; gs[k].ios.push(i); });
  return gs;
}
// Number for each outcome: "2" (one level) or "1.2" (two levels).
function ocNums() {
  if (!two()) return ocs.map((_, i) => String(i + 1));
  const n = []; groups().forEach((g, k) => g.ios.forEach((i, m) => n[i] = `${k+1}.${m+1}`)); return n;
}
function ocHTML(i, v, num, LV, ltos) {
  const link = two() ? `<label>Contributes to<select data-k="l">${(ltos.length ? ltos : ['Add long-term outcomes above']).map((t, k) => `<option value="${k}"${String(k) === String(v.l ?? '0') ? ' selected' : ''}>${esc(LV.lto)} ${k+1}${ltos.length ? ': ' + esc(t.length > 50 ? t.slice(0, 50) + '…' : t) : ''}</option>`).join('')}</select></label>` : '';
  return `<div class="oc" data-i="${i}"><h3>${esc(LV.oc)} ${num} <button type="button" class="x" data-del="${i}" aria-label="Remove ${esc(LV.oc)} ${num}">Remove</button></h3>
  ${link}<label>${two() ? 'Intermediate outcome' : 'Outcome'} statement <span class="hint">the change you expect</span><textarea data-k="o">${esc(v.o)}</textarea></label>
  <label>Outputs <span class="hint">one per line, what you will deliver</span><textarea data-k="p">${esc(v.p)}</textarea></label>
  <label>Key activities <span class="hint">one per line</span><textarea data-k="a">${esc(v.a)}</textarea></label></div>`;
}
function drawOcs() {
  $('#ltobox').hidden = !two();
  const LV = LVs(), nums = ocNums(), ltos = lines($('#lto').value);
  $('#ocs').innerHTML = ocs.map((v, i) => ocHTML(i, v, nums[i], LV, ltos)).join('');
  $('#addoc').textContent = '+ Add ' + (two() ? 'intermediate outcome' : 'outcome');
}
function setForm(d) {
  F.forEach(k => $('#'+k).value = d[k] ?? '');
  if (!LIB[$('#sector').value]) $('#sector').value = Object.keys(LIB)[0];
  if (!FMT[$('#fmt').value]) $('#fmt').value = 'std';
  if (!$('#olv').value) $('#olv').value = 'one';
  ocs = (d.ocs && d.ocs.length ? d.ocs : [{o:'',p:'',a:''}]).map(x => ({o:x.o||'', p:x.p||'', a:x.a||'', l: x.l ?? '0'}));
  drawOcs(); gen();
}
// Keeps fields this page does not show (e.g. beneficiaries on the theory of change page) when saving.
function read() {
  const prev = (cur && (store.all()[cur] || {}).data) || {};
  const d = {}; FALL.forEach(k => d[k] = prev[k] ?? '');
  F.forEach(k => d[k] = $('#'+k).value.trim()); d.ocs = ocs.map(x => ({...x})); return d;
}
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);

/* ---------- indicator matching ---------- */
function pick(list, text, n, used) {
  const tx = (text || '').toLowerCase();
  const sc = list.map((it, i) => ({it, i, s: it.kw.reduce((a, k) => a + (tx.includes(k) ? 1 : 0), 0)})).filter(x => !used.has(x.it));
  sc.sort((a, b) => b.s - a.s || a.i - b.i);
  const r = sc.slice(0, n).map(x => x.it); r.forEach(x => used.add(x));
  if (r.length < n) { used.clear(); return r.concat(pick(list, text, n - r.length, used)); }
  return r;
}

function gen() {
  const d = read();
  if (cur) saveCur(d);
  const L = LIB[d.sector] || Object.values(LIB)[0], X = FMT[d.fmt] || FMT.std;
  const ben = Math.max(0, parseInt(d.ben) || 0), g = d.grp || 'target households', l = d.loc || 'the project area';
  const fill = t => t.replace('{g}', g).replace('{l}', l);
  const num = it => it.a ?? Math.max(1, Math.round(ben * (it.r || 0.2)));
  const fmtN = n => Number(n).toLocaleString('en-KE');
  // Targets and milestones are always a number or a percentage.
  const tgt = it => it.u === '%' ? it.p + '%' : fmtN(num(it));
  const mil = it => {
    if (it.u === '%') return (it.chg ? Math.round(it.p / 2) : it.p >= 20 ? it.p - 10 : it.p) + '%';
    if (it.keep) return fmtN(Math.max(0, num(it) - 1));
    return fmtN(Math.max(it.chg ? 0 : 1, Math.round(num(it) / 2)));
  };
  const base = it => it.chg ? (it.u === '%' ? '0%' : '0') : it.u === '#' ? (it.keep ? 'Set at baseline' : '0') : 'Set at baseline';
  const ind = (it, lv) => { const o = {t: fill(it.t), src: it.src, b: base(it), m: mil(it), tg: tgt(it), s: it.s};
    TT.push({t: o.t, lv, src: it.src, u: it.u === '%' ? 'Percentage' : 'Number', d: it.d, f: it.f, s: it.s}); return o; };
  M = []; TT = [];
  const LV = LVs(), nums = ocNums();
  M.push({lv: LV.g, cls:'goal', n: d.goal || 'Add your goal statement', I: pick(L.goal, d.goal, 2, new Set()).map(x => ind(x, LV.g)), a: 'Political and security situation in ' + l + ' remains stable'});
  const uo = new Set(), up = new Set();
  const ocRows = (i, nInd) => {
    const oc = ocs[i], ot = oc.o || '', n = nums[i], ol = `${LV.oc} ${n}`;
    M.push({lv: ol, cls: two() ? 'io' : 'oc1', n: ot || 'Add outcome statement', I: pick(L.outcome, ot, nInd, uo).map(x => ind(x, ol)), a: L.assume[i % L.assume.length]});
    lines(oc.p).forEach((p, j) => { const pl = `${LV.out} ${n}.${j+1}`;
      M.push({lv: pl, cls:'', n: p, I: pick(L.output, p + ' ' + ot, 1, up).map(x => ind(x, pl)), a: `${g[0].toUpperCase() + g.slice(1)} take part actively in project activities`}); });
    const acts = lines(oc.a);
    if (acts.length) M.push({lv: `${LV.act} ${n}`, cls:'act', n: acts.map((a, k) => `${n}.${k+1} ${a}`), I: [], mov: 'Activity reports, attendance registers, photos, financial records', a: 'Funds are released on time and local leaders support the project'});
  };
  if (!two()) ocs.forEach((_, i) => ocRows(i, 2));
  else groups(d.lto).forEach((gp, k) => {
    const ll = `${LV.lto} ${k+1}`;
    M.push({lv: ll, cls:'oc1', n: gp.t || 'Add long-term outcome', I: pick(L.outcome, gp.t + ' ' + gp.ios.map(i => ocs[i].o).join(' '), 2, uo).map(x => ind(x, ll)), a: L.assume[(k + 1) % L.assume.length]});
    gp.ios.forEach(i => ocRows(i, 1));
  });
  if (MODE !== 'toc') render(d, X);
  check(d); toc(d, X);
}

const tag = s => s && s !== CP ? ` <span class="src">[${esc(s)}]</span>` : '';
function render(d, X) {
  $('#ptitle').textContent = d.title || 'Your logframe';
  $('#meta').innerHTML = [d.org, SECT[d.sector], X.name, d.loc, d.dur, d.ben ? (+d.ben).toLocaleString('en-KE') + ' ' + (d.grp || 'beneficiaries') : ''].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('');
  $('#fmtnote').textContent = X.note;
  const li = a => a.length ? `<ol>${a.map(x => `<li>${x}</li>`).join('')}</ol>` : '';
  $('#mx').innerHTML = `<thead><tr>${X.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>` +
    M.map(r => `<tr class="${r.cls}"><td class="lv">${esc(r.lv)}</td><td contenteditable>${Array.isArray(r.n) ? r.n.map(esc).join('<br>') : esc(r.n)}</td><td contenteditable>${li(r.I.map(x => esc(x.t) + tag(x.src)))}</td><td contenteditable>${li(r.I.map(x => esc(x.b)))}</td>${X.ms ? `<td contenteditable>${li(r.I.map(x => esc(x.m)))}</td>` : ''}<td contenteditable>${li(r.I.map(x => esc(x.tg)))}</td><td contenteditable>${r.mov ? esc(r.mov) : li(r.I.map(x => esc(x.s)))}</td><td contenteditable>${esc(r.a)}</td></tr>`).join('') + '</tbody>';
  $('#tt').innerHTML = `<thead><tr><th>Indicator</th><th>Level</th><th>Standard / source</th><th>Unit</th><th>Disaggregation</th><th>Data source / tool</th><th>Frequency</th><th>Responsible</th></tr></thead><tbody>` +
    TT.map(x => `<tr><td contenteditable>${esc(x.t)}</td><td>${esc(x.lv)}</td><td contenteditable>${esc(x.src)}</td><td contenteditable>${esc(x.u)}</td><td contenteditable>${esc(x.d)}</td><td contenteditable>${esc(x.s)}</td><td contenteditable>${esc(x.f)}</td><td contenteditable>M&amp;E officer</td></tr>`).join('') + '</tbody>';
}

/* ---------- quality check ---------- */
const ACT = /^(train|conduct|hold|organi[sz]e|distribute|build|construct|provide|establish|carry out|set up|facilitate|support|develop|implement|deliver|procure|drill|rehabilitate|form|create|run|launch|mobili[sz]e|sensiti[sz]e|hire|recruit|print|buy)\b/i;
const CHANGE = /^(improved|increased|reduced|decreased|enhanced|strengthened|better|greater|higher|lower|sustained)\b/i;
const VAGUE = /\b(etc|and so on|various|stuff|things)\b/i;
function check(d) {
  const out = [], push = (lvl, title, tip) => out.push({lvl, title, tip});
  const words = s => (s || '').split(/\s+/).filter(Boolean).length;
  if (!d.goal) push('bad', 'Add a goal', 'State the long-term change your project contributes to, e.g. "Improved health of households in Nyakach".');
  else if (words(d.goal) < 5) push('warn', 'Make the goal more specific', 'Say what changes, for whom and where. Five or more words is usually needed.');
  else if (ACT.test(d.goal)) push('bad', 'The goal describes an activity', 'A goal is a long-term change, not something you do. Start with the change, e.g. "Reduced…", "Improved…".');
  if (!d.loc) push('warn', 'Add the project location', 'Indicators and the goal read better when they name the place.');
  if (!d.ben) push('warn', 'Add the number of beneficiaries', 'Output targets are calculated from it. Without it, count targets are placeholders.');
  const LV = LVs(), nums = ocNums(), T = two();
  const filled = ocs.filter(o => o.o.trim());
  if (!filled.length) push('bad', `Add at least one ${T ? 'intermediate outcome' : 'outcome'}`, 'Outcomes are the changes in people or systems that your outputs lead to.');
  if (!T && ocs.length > 4) push('warn', `You have ${ocs.length} outcomes`, 'Most donors expect two to four outcomes. Consider merging related ones.');
  if (T) {
    const ltos = lines(d.lto), gs = groups(d.lto);
    if (!ltos.length) push('bad', 'Add long-term outcomes', 'List the lasting changes (one per line) that your intermediate outcomes add up to, then link each intermediate outcome to one of them.');
    if (ltos.length > 4) push('warn', `You have ${ltos.length} long-term outcomes`, 'Two to four long-term outcomes is usual. Consider merging related ones.');
    ltos.forEach((t, k) => {
      if (ACT.test(t)) push('bad', `${LV.lto} ${k+1} reads like an activity`, 'Long-term outcomes are lasting changes, e.g. "Sustained reduction in…", "Improved…".');
      if (!gs[k].ios.length) push('warn', `${LV.lto} ${k+1} has no intermediate outcomes`, 'Link at least one intermediate outcome to it with "Contributes to", or remove it.');
      if (d.goal && t.toLowerCase() === d.goal.toLowerCase()) push('bad', `${LV.lto} ${k+1} repeats the goal`, 'The goal is the wider change; long-term outcomes are what your project achieves towards it.');
    });
    if (ltos.length && filled.length && filled.length < ltos.length) push('warn', 'Fewer intermediate than long-term outcomes', 'Each long-term outcome usually needs one or more intermediate outcomes that lead to it.');
  }
  const seen = new Set();
  ocs.forEach((o, i) => {
    const n = nums[i], ot = o.o.trim(), ps = lines(o.p), as = lines(o.a);
    if (!ot) { if (ps.length || as.length) push('bad', `${LV.oc} ${n} has no statement`, 'Write the change this group of outputs will bring about.'); return; }
    if (ACT.test(ot)) push('bad', `${LV.oc} ${n} reads like an activity`, `"${ot.slice(0, 60)}…" describes what you will do. Describe the change instead, e.g. "Increased…", "Improved…".`);
    if (VAGUE.test(ot)) push('warn', `${LV.oc} ${n} uses vague words`, 'Avoid "etc." and "various". Name exactly what changes.');
    if (!ps.length) push('bad', `${LV.oc} ${n} has no outputs`, 'List what the project will deliver (trainings held, water points built) that leads to this outcome.');
    if (ps.length > 5) push('warn', `${LV.oc} ${n} has ${ps.length} outputs`, 'Three to five outputs per outcome keeps a logframe readable.');
    if (ps.length && !as.length) push('warn', `${LV.oc} ${n} has no activities`, 'Add the main activities that will produce its outputs.');
    if (!ps.length && as.length) push('bad', `${LV.oc} ${n}: activities are not linked to any output`, 'Each activity should produce an output. Add the outputs these activities deliver.');
    ps.forEach((p, j) => {
      if (ACT.test(p)) push('warn', `${LV.out} ${n}.${j+1} reads like an activity`, `Write outputs as things delivered, e.g. "Water points constructed" rather than "Construct water points".`);
      if (CHANGE.test(p)) push('warn', `${LV.out} ${n}.${j+1} reads like an outcome`, `"${p.slice(0, 50)}" describes a change. Outputs are what you deliver; changes belong at outcome level.`);
    });
    [ot, ...ps].forEach(s => { const k = s.toLowerCase(); if (seen.has(k)) push('warn', 'Repeated statement', `"${s.slice(0, 60)}" appears more than once.`); seen.add(k); });
  });
  if (d.goal && filled.some(o => o.o.trim().toLowerCase() === d.goal.toLowerCase())) push('bad', 'An outcome repeats the goal', 'The goal is the wider change; outcomes are the specific changes your project achieves.');
  const bad = out.filter(x => x.lvl === 'bad').length, warn = out.filter(x => x.lvl === 'warn').length;
  const score = Math.max(0, 100 - bad * 15 - warn * 6);
  if (!out.length) push('ok', 'No problems found', MODE === 'toc' ? 'The pathway reads well. Read it from the bottom up to check each step follows from the one before.' : 'The logic reads well. Check the indicators against your donor\'s required list before submitting.');
  const nOut = ocs.reduce((a, o) => a + lines(o.p).length, 0);
  push('ok', `${MODE === 'toc' ? '' : ''}${T ? lines(d.lto).length + ' long-term, ' + filled.length + ' intermediate outcome' + (filled.length === 1 ? '' : 's') : filled.length + ' outcome' + (filled.length === 1 ? '' : 's')}, ${nOut} output${nOut === 1 ? '' : 's'}${MODE === 'toc' ? '' : ', ' + TT.length + ' indicators'}`, MODE === 'toc' ? 'Each step of the pathway is shown in the diagram. Add your own assumptions to make the logic explicit.' : 'Each outcome and output has standard indicators with baselines, targets and means of verification.');
  $('#qscore').textContent = score;
  $('#qbar').style.width = score + '%';
  $('#qbadge').textContent = bad + warn ? `(${bad + warn})` : '';
  $('#qlist').innerHTML = out.map(x => `<li class="${x.lvl}"><div><strong>${esc(x.title)}</strong><small>${esc(x.tip)}</small></div></li>`).join('');
}

/* ---------- theory of change ---------- */
const lc = s => s ? s[0].toLowerCase() + s.slice(1) : s;
const list = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
function toc(d, X) {
  const L = LIB[d.sector] || Object.values(LIB)[0], g = d.grp || 'target households', LV = LVs(), nums = ocNums(), T = two();
  const gs = T ? groups(d.lto) : [];
  const order = T ? gs.flatMap(gp => gp.ios) : ocs.map((_, i) => i);
  const ocData = order.map(i => { const o = ocs[i], n = nums[i];
    return {label: `${LV.oc} ${n}`, text: o.o.trim() || 'Add outcome statement', assume: L.assume[i % L.assume.length],
      outs: lines(o.p).map((p, j) => ({label: `${LV.out} ${n}.${j+1}`, text: p})),
      acts: lines(o.a).map((a, k) => ({label: `${n}.${k+1}`, text: a}))}; });
  let pos = 0;
  TOCDATA = {title: d.title, goal: d.goal, custom: lines(d.asm), labels: [LV.g, LV.lto || LV.oc, LV.oc, LV.out],
    assume: {act: 'Funds are released on time and local leaders support the project', out: `${g[0].toUpperCase() + g.slice(1)} take part actively in project activities`, goal: 'Political and security situation in ' + (d.loc || 'the project area') + ' remains stable'},
    ocs: ocData,
    ltos: gs.map((gp, k) => { const r = {label: `${LV.lto} ${k+1}`, text: gp.t || 'Add long-term outcome', assume: L.assume[(k + 1) % L.assume.length], ios: gp.ios.map(() => pos++)}; return r; })};
  drawToc();
  if (MODE === 'toc') {
    $('#ptitle').textContent = d.title || 'Your theory of change';
    $('#meta').innerHTML = [d.org, d.loc, d.dur].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('');
  }
  const para = (o, i, n) => { const ps = lines(o.p).map(lc), as = lines(o.a).map(lc);
    return `<p><strong>${esc(LV.oc)} ${esc(n)}.</strong> If we ${esc(list(as) || 'carry out the planned activities')}, then ${esc(list(ps) || 'the planned outputs will be delivered')}. If these outputs are delivered, then we expect ${esc(lc(o.o.trim()))}, provided that ${esc(lc(L.assume[i % L.assume.length]))}.</p>`; };
  const st = [];
  if (!T) ocs.forEach((o, i) => { if (o.o.trim()) st.push(para(o, i, nums[i])); });
  else gs.forEach((gp, k) => {
    gp.ios.forEach(i => { if (ocs[i].o.trim()) st.push(para(ocs[i], i, nums[i])); });
    const ios = gp.ios.map(i => lc(ocs[i].o.trim())).filter(Boolean);
    if (gp.t && ios.length) st.push(`<p><strong>${esc(LV.lto)} ${k+1}.</strong> If ${esc(list(ios))} ${ios.length > 1 ? 'are' : 'is'} achieved, then over time we expect ${esc(lc(gp.t))}, provided that ${esc(lc(L.assume[(k + 1) % L.assume.length]))}.</p>`);
  });
  if (d.goal) st.push(`<p><strong>Overall.</strong> If these ${T ? 'long-term outcomes' : 'outcomes'} are achieved, they will contribute to ${esc(lc(d.goal))}.</p>`);
  $('#tocn').innerHTML = st.join('') || '<p class="mute">Add outcomes, outputs and activities to see the theory of change.</p>';
}

/* ---------- theory of change graphics ---------- */
let TOCDATA = null;
const tocPref = (() => { try { return JSON.parse(localStorage.getItem('lfk-toc')) || {}; } catch (e) { return {}; } })();
let tocT = TOC.TPL[tocPref.t] ? tocPref.t : 'chain', tocP = TOC.PAL[tocPref.p] ? tocPref.p : 'green';
function thumb(t) {
  const P = TOC.PAL[tocP], r = (x, y, w, h, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${f}"/>`;
  const svg = b => `<svg viewBox="0 0 120 70" aria-hidden="true">${b}</svg>`;
  if (t === 'chain') return svg([0,1,2].map(i => r(6 + i*28, 14, 20, 10, [P.actLine,P.outLine,P.ocLine][i]) + r(6 + i*28, 28, 20, 10, [P.actLine,P.outLine,P.ocLine][i]) + `<path d="M${28+i*28} 26 l4 0" stroke="${P.arrow}" stroke-width="2"/>`).join('') + r(90, 20, 24, 14, P.goal));
  if (t === 'tree') return svg(r(36, 6, 48, 12, P.goal) + `<path d="M60 18v6M30 24h60M30 24v5M90 24v5" stroke="${P.arrow}" stroke-width="1.5" fill="none"/>` + r(12, 30, 36, 10, P.oc) + r(72, 30, 36, 10, P.oc) + r(18, 44, 30, 7, P.outLine) + r(18, 54, 30, 7, P.outLine) + r(78, 44, 30, 7, P.outLine) + r(78, 54, 30, 7, P.outLine));
  if (t === 'logic') return svg([0,1,2,3].map(i => `<polygon points="${4+i*28},8 ${26+i*28},8 ${31+i*28},16 ${26+i*28},24 ${4+i*28},24 ${(i?9:4)+i*28},16" fill="${P.steps[i]}"/>` + [0,1,2].map(k => r(8+i*28, 32+k*10, 16, 4, P.actLine)).join('')).join(''));
  return svg([0,1,2,3].map(i => r(4 + i*28, 54 - (i+1)*11, 28, (i+1)*11 + 8, P.steps[i])).join(''));
}
function drawTpls() {
  $('#tpls').innerHTML = Object.entries(TOC.TPL).map(([k, v]) => `<button type="button" data-t="${k}" aria-pressed="${k === tocT}">${thumb(k)}<span>${esc(v)}</span></button>`).join('');
}
function drawToc() {
  if (!TOCDATA) return;
  $('#tocsvg').innerHTML = TOC.draw(TOCDATA, tocT, tocP, {credit: credit()});
}
// "Made with LogframeKit" credit: always on unless a paid plan is active.
function credit() { const c = $('#credit'); return !(LF.paid() && c && !c.checked); }
(() => { const c = $('#credit'); if (!c) return;
  if (LF.paid()) { c.disabled = false; $('#creditnote').textContent = 'Untick to remove the credit from diagrams and downloads.'; }
  c.addEventListener('change', () => drawToc()); })();
function savePref() { try { localStorage.setItem('lfk-toc', JSON.stringify({t: tocT, p: tocP})); } catch (e) {} }
$('#tocpal').innerHTML = Object.entries(TOC.PAL).map(([k, v]) => `<option value="${k}">${esc(v.name)}</option>`).join('');
$('#tocpal').value = tocP;
drawTpls();
$('#tpls').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; tocT = b.dataset.t; savePref(); drawTpls(); drawToc(); });
$('#tocpal').addEventListener('change', e => { tocP = e.target.value; savePref(); drawTpls(); drawToc(); });
const tocName = ext => `${slug()}-theory-of-change-${tocT}.${ext}`;
$('#tocsvgdl').addEventListener('click', () => { save(new Blob([TOC.draw(TOCDATA, tocT, tocP, {credit: credit()})], {type: 'image/svg+xml'}), tocName('svg')); flash('SVG downloaded.'); });
$('#tocpng').addEventListener('click', async () => {
  try { save(await TOC.png(TOC.draw(TOCDATA, tocT, tocP, {credit: credit()})), tocName('png')); flash('Image downloaded.'); }
  catch (e) { flash('The image could not be made in this browser. Try "Download SVG".'); }
});

/* ---------- copy and downloads ---------- */
const slug = () => ($('#title').value.trim() || 'logframe').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'logframe';
function tsv(t) { return [...t.rows].map(r => [...r.cells].map(c => c.innerText.replace(/\s*\n\s*/g, ' | ').trim()).join('\t')).join('\n'); }
function cleanTable(t) {
  const c = t.cloneNode(true);
  c.querySelectorAll('[contenteditable]').forEach(e => e.removeAttribute('contenteditable'));
  c.querySelectorAll('[data-l]').forEach(e => e.removeAttribute('data-l'));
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
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function downloadWord() {
  const d = read(), X = FMT[d.fmt] || FMT.std;
  const metaLine = [d.org, d.loc, d.dur, X.name].filter(Boolean).map(esc).join(' · ');
  const doc = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(d.title || 'Logframe')}</title>
<style>@page WordSection1{size:841.9pt 595.3pt;mso-page-orientation:landscape;margin:54pt}div.WordSection1{page:WordSection1}
body{font-family:Calibri,Arial,sans-serif;font-size:10pt}h1{font-size:18pt;margin:0 0 4pt}h2{font-size:13pt;margin:16pt 0 6pt}
table{border-collapse:collapse;width:100%}th{background:#0b0b10;color:#fff;text-align:left;padding:4pt;font-size:9pt}td{border:1px solid #bbb;padding:4pt;vertical-align:top;font-size:9pt}
tr.goal td{background:#eafaf2}ol{margin:0;padding-left:14pt}p{margin:0 0 6pt}</style></head>
<body><div class="WordSection1"><h1>${esc(d.title || 'Logframe')}</h1><p>${metaLine}</p>
<h2>Logframe</h2><table border="1">${cleanTable($('#mx'))}</table>
<h2>Theory of change</h2>${$('#tocn').innerHTML}
<h2>Indicator tracking table</h2><table border="1">${cleanTable($('#tt'))}</table>
${credit() ? '<p style="color:#666;font-size:8pt;margin-top:12pt">Prepared with LogframeKit. Indicators adapted from published frameworks; check against your donor\'s requirements.</p>' : ''}</div></body></html>`;
  save(new Blob(['﻿', doc], {type:'application/msword'}), slug() + '-logframe.doc');
  flash('Word file downloaded.');
}
let xlsxLoading = null;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve();
  return xlsxLoading || (xlsxLoading = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'assets/vendor/xlsx.full.min.js';
    s.onload = ok; s.onerror = () => { xlsxLoading = null; no(new Error('load')); };
    document.head.appendChild(s);
  }));
}
async function downloadExcel() {
  flash('Preparing Excel file…');
  const sheet = t => [...t.rows].map(r => [...r.cells].map(c => c.innerText.replace(/\s*\n\s*/g, '\n').trim()));
  try {
    await loadXLSX();
    const wb = XLSX.utils.book_new();
    const add = (rows, name, widths) => { const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = widths.map(w => ({wch: w})); XLSX.utils.book_append_sheet(wb, ws, name); };
    const lf = sheet($('#mx'));
    add(lf, 'Logframe', lf[0].map((_, i) => i === 0 ? 22 : i === 1 || i === 2 ? 48 : 26));
    add(sheet($('#tt')), 'Tracking table', [48, 18, 20, 12, 26, 32, 20, 16]);
    XLSX.writeFile(wb, slug() + '-logframe.xlsx');
    flash('Excel file downloaded.');
  } catch (e) {
    const html = `<html><head><meta charset="utf-8"></head><body><table border="1">${cleanTable($('#mx'))}</table><br><table border="1">${cleanTable($('#tt'))}</table></body></html>`;
    save(new Blob(['﻿', html], {type:'application/vnd.ms-excel'}), slug() + '-logframe.xls');
    flash('Excel file downloaded (simple format).');
  }
}
let ft; function flash(m) { $('#msg').textContent = m; clearTimeout(ft); ft = setTimeout(() => $('#msg').textContent = '', 4000); }

/* ---------- tabs ---------- */
document.querySelectorAll('[role=tab]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('[role=tab]').forEach(x => { x.setAttribute('aria-selected', x === b); $('#' + x.getAttribute('aria-controls')).hidden = x !== b; });
}));

/* ---------- events ---------- */
$('#f').addEventListener('input', e => {
  const t = e.target, box = t.closest('.oc[data-i]');
  if (box && t.dataset.k) ocs[+box.dataset.i][t.dataset.k] = t.value;
  if (t.id === 'plist' || t.id === 'pfile') return;
  if (t.id === 'olv' || t.id === 'fmt' || t.id === 'lto' || t.dataset.k === 'l') drawOcs();
  gen();
});
$('#f').addEventListener('change', e => { if (e.target.id === 'plist') openProject(e.target.value); });
$('#f').addEventListener('submit', e => e.preventDefault());
$('#ocs').addEventListener('click', e => { const i = e.target.dataset.del; if (i !== undefined) { ocs.splice(+i, 1); if (!ocs.length) ocs.push({o:'',p:'',a:''}); drawOcs(); gen(); } });
$('#addoc').addEventListener('click', () => { ocs.push({o:'',p:'',a:'',l: String(Math.max(0, lines($('#lto').value).length - 1))}); drawOcs(); gen(); });
$('#sample').addEventListener('click', () => setForm(SAMPLE));
$('#clear').addEventListener('click', () => setForm({...BLANK(), sector: $('#sector').value, fmt: $('#fmt').value}));
$('#pnew').addEventListener('click', () => createProject({...BLANK(), sector: $('#sector').value}));
$('#pdup').addEventListener('click', () => { const d = read(); d.title = (d.title || 'Untitled project') + ' (copy)'; createProject(d); flash('Copy created.'); });
$('#pdel').addEventListener('click', () => {
  const btn = $('#pdel');
  if (btn.dataset.confirm !== '1') { btn.dataset.confirm = '1'; btn.textContent = 'Tap again to delete'; setTimeout(() => { btn.dataset.confirm = ''; btn.textContent = 'Delete'; }, 4000); return; }
  btn.dataset.confirm = ''; btn.textContent = 'Delete';
  const all = store.all(); delete all[cur]; store.put(all);
  const next = Object.keys(all).sort((a, b) => (all[b].updated || 0) - (all[a].updated || 0))[0];
  if (next) openProject(next); else createProject(BLANK());
  flash('Project deleted.');
});
$('#pexp').addEventListener('click', () => { save(new Blob([JSON.stringify({app:'LogframeKit', version:1, project: read()}, null, 1)], {type:'application/json'}), slug() + '.logframekit.json'); flash('Project file saved.'); });
$('#pimp').addEventListener('click', () => $('#pfile').click());
$('#pfile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { const j = JSON.parse(await f.text()); const p = j.project || j; if (!p || !Array.isArray(p.ocs)) throw 0; createProject(p); flash('Project opened.'); }
  catch (err) { flash('That file is not a LogframeKit project.'); }
});
on('#dlw', 'click', downloadWord);
on('#dlx', 'click', downloadExcel);
on('#cpy', 'click', () => copy('#mx'));
on('#cpy2', 'click', () => copy('#tt'));
on('#cpys', 'click', async () => {
  const txt = [...document.querySelectorAll('#tocn p')].map(p => p.innerText).join('\n\n');
  try { await navigator.clipboard.writeText(txt); flash('Statement copied.'); } catch (e) { flash('Copy was blocked. Select the text and copy it manually.'); }
});

/* ---------- start ---------- */
LF.lib().then(d => {
  SECT = d.sectors; LIB = d.lib;
  $('#sector').innerHTML = Object.entries(SECT).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  $('#fmt').innerHTML = Object.entries(FMT).map(([k, v]) => `<option value="${k}">${esc(v.name)}</option>`).join('');
  let all = store.all();
  // Carry over work from the earlier single-project version.
  if (!Object.keys(all).length) { try { const old = JSON.parse(localStorage.getItem('lfg-site')); if (old && old.ocs) { all[newId()] = {data: old, updated: Date.now()}; store.put(all); } } catch (e) {} }
  all = store.all();
  const want = location.hash.slice(1);
  if (LIB[want]) { createProject({...BLANK(), sector: want}); history.replaceState(null, '', location.pathname); return; }
  if (want.startsWith('ex-')) {
    // Opens an illustrative example (from the theory of change example pages) as a new project.
    fetch('data/toc-examples.json').then(r => r.json()).then(ex => {
      const e = ex[want.slice(3)];
      history.replaceState(null, '', location.pathname);
      if (!e) { const last = store.cur(); if (last && all[last]) openProject(last); else createProject({...SAMPLE}); return; }
      tocT = e.tpl; tocP = e.pal; $('#tocpal').value = tocP; savePref(); drawTpls();
      createProject(JSON.parse(JSON.stringify(e.project)));
      flash('Example opened as a new project. Edit it to make it yours.');
    }).catch(() => createProject({...SAMPLE}));
    return;
  }
  const last = store.cur();
  if (last && all[last]) openProject(last);
  else if (Object.keys(all).length) openProject(Object.keys(all)[0]);
  else createProject({...SAMPLE});
}).catch(() => { $('#mx').innerHTML = '<tbody><tr><td>The indicator library could not load. Please refresh the page.</td></tr></tbody>'; });
}
