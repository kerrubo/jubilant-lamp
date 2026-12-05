// Logframe builder: reads the form, picks indicators from data/indicators.json, draws the tables.
{
const $ = s => document.querySelector(s);
const esc = LF.esc, CP = LF.CP;
const F = ['title','org','sector','loc','dur','grp','ben','goal'];
let SECT = {}, LIB = {}, ocs = [], M = [], TT = [];
$('#yr').textContent = new Date().getFullYear();

const SAMPLE = {title:'Amani Witu Peace Project',org:'Sample Community Organisation',sector:'peace',loc:'Witu, Lamu County',dur:'2 years',grp:'community members',ben:5000,
  goal:'Reduced inter-communal violence and stronger social cohesion among communities in Witu',
  ocs:[{o:'Improved trust and collaboration between farming and pastoralist communities',p:'Inter-community dialogue forums and joint cultural and sports events held\nNatural resource management committees formed with representation from all groups',a:'Hold monthly inter-community dialogue forums\nOrganise joint peace tournaments and cultural days\nForm and train grazing and water resource committees'},
       {o:'Strengthened local structures to prevent and resolve disputes',p:'Peace committee members trained in mediation\nCommunity early warning system set up',a:'Train peace committee members in mediation and do-no-harm\nSet up early warning focal points and an SMS reporting line\nHold quarterly review meetings with the county security committee'}]};

function ocHTML(i, v) {
  return `<div class="oc" data-i="${i}"><h3>Outcome ${i+1} <button type="button" class="x" data-del="${i}" aria-label="Remove outcome ${i+1}">Remove</button></h3>
  <label>Outcome statement<textarea data-k="o">${esc(v.o)}</textarea></label>
  <label>Outputs <span class="hint">one per line</span><textarea data-k="p">${esc(v.p)}</textarea></label>
  <label>Key activities <span class="hint">one per line</span><textarea data-k="a">${esc(v.a)}</textarea></label></div>`;
}
function drawOcs() { $('#ocs').innerHTML = ocs.map((v, i) => ocHTML(i, v)).join(''); }
function setForm(d) {
  F.forEach(k => $('#'+k).value = d[k] ?? '');
  if (!LIB[$('#sector').value]) $('#sector').value = Object.keys(LIB)[0];
  ocs = (d.ocs || [{o:'',p:'',a:''}]).map(x => ({...x}));
  drawOcs(); gen();
}
function read() { const d = {}; F.forEach(k => d[k] = $('#'+k).value.trim()); d.ocs = ocs; return d; }
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);

// Picks the n best-matching indicators by keyword, skipping ones already used.
function pick(list, text, n, used) {
  const tx = (text || '').toLowerCase();
  const sc = list.map((it, i) => ({it, i, s: it.kw.reduce((a, k) => a + (tx.includes(k) ? 1 : 0), 0)})).filter(x => !used.has(x.it));
  sc.sort((a, b) => b.s - a.s || a.i - b.i);
  const r = sc.slice(0, n).map(x => x.it); r.forEach(x => used.add(x));
  if (r.length < n) { used.clear(); return r.concat(pick(list, text, n - r.length, used)); }
  return r;
}

function gen() {
  const d = read(); save(d);
  const L = LIB[d.sector] || Object.values(LIB)[0];
  const ben = Math.max(0, parseInt(d.ben) || 0), g = d.grp || 'target households', l = d.loc || 'the project area';
  const fill = t => t.replace('{g}', g).replace('{l}', l);
  const tgt = it => it.tg ? it.tg : it.u === '%' ? it.p + '%' : (it.a ?? Math.max(1, Math.round(ben * (it.r || 0.2)))).toLocaleString('en-KE');
  const base = it => it.u === '#' && !it.tg ? '0' : 'Set at baseline';
  const ind = (it, lv) => { const o = {t: fill(it.t), src: it.src, b: base(it), tg: tgt(it), s: it.s};
    TT.push({t: o.t, lv, src: it.src, u: it.u === '%' ? 'Percentage' : 'Number', d: it.d, f: it.f, s: it.s}); return o; };
  M = []; TT = [];
  M.push({lv:'Goal', cls:'goal', n: d.goal || 'Add your goal statement', I: pick(L.goal, d.goal, 2, new Set()).map(x => ind(x, 'Goal')), a: 'Political and security situation in ' + l + ' remains stable'});
  const uo = new Set(), up = new Set();
  ocs.forEach((oc, i) => {
    const ot = oc.o || '', num = i + 1;
    M.push({lv:'Outcome '+num, cls:'oc1', n: ot || 'Add outcome statement', I: pick(L.outcome, ot, 2, uo).map(x => ind(x, 'Outcome '+num)), a: L.assume[i % L.assume.length]});
    lines(oc.p).forEach((p, j) => M.push({lv:`Output ${num}.${j+1}`, cls:'', n: p, I: pick(L.output, p + ' ' + ot, 1, up).map(x => ind(x, `Output ${num}.${j+1}`)), a: `${g[0].toUpperCase() + g.slice(1)} take part actively in project activities`}));
    const acts = lines(oc.a);
    if (acts.length) M.push({lv:`Activities ${num}`, cls:'act', n: acts.map((a, k) => `${num}.${k+1} ${a}`), I: [], mov: 'Activity reports, attendance registers, photos, financial records', a: 'Funds are released on time and local leaders support the project'});
  });
  render(d);
}

const tag = s => s && s !== CP ? ` <span class="src">[${esc(s)}]</span>` : '';
function render(d) {
  $('#ptitle').textContent = d.title || 'Your logframe';
  $('#meta').innerHTML = [d.org, SECT[d.sector], d.loc, d.dur, d.ben ? (+d.ben).toLocaleString('en-KE') + ' ' + (d.grp || 'beneficiaries') : ''].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('');
  const li = a => a.length ? `<ol>${a.map(x => `<li>${x}</li>`).join('')}</ol>` : '';
  $('#mx').innerHTML = `<thead><tr><th>Level</th><th>Narrative summary</th><th>Indicators</th><th>Baseline</th><th>Target</th><th>Means of verification</th><th>Assumptions</th></tr></thead><tbody>` +
    M.map(r => `<tr class="${r.cls}"><td class="lv">${esc(r.lv)}</td><td contenteditable>${Array.isArray(r.n) ? r.n.map(esc).join('<br>') : esc(r.n)}</td><td contenteditable>${li(r.I.map(x => esc(x.t) + tag(x.src)))}</td><td contenteditable>${li(r.I.map(x => esc(x.b)))}</td><td contenteditable>${li(r.I.map(x => esc(x.tg)))}</td><td contenteditable>${r.mov ? esc(r.mov) : li(r.I.map(x => esc(x.s)))}</td><td contenteditable>${esc(r.a)}</td></tr>`).join('') + '</tbody>';
  $('#tt').innerHTML = `<thead><tr><th>Indicator</th><th>Level</th><th>Standard / source</th><th>Unit</th><th>Disaggregation</th><th>Data source / tool</th><th>Frequency</th><th>Responsible</th></tr></thead><tbody>` +
    TT.map(x => `<tr><td contenteditable>${esc(x.t)}</td><td>${esc(x.lv)}</td><td contenteditable>${esc(x.src)}</td><td contenteditable>${esc(x.u)}</td><td contenteditable>${esc(x.d)}</td><td contenteditable>${esc(x.s)}</td><td contenteditable>${esc(x.f)}</td><td contenteditable>M&amp;E officer</td></tr>`).join('') + '</tbody>';
}

function tsv(t) { return [...t.rows].map(r => [...r.cells].map(c => c.innerText.replace(/\s*\n\s*/g, ' | ').trim()).join('\t')).join('\n'); }
async function copy(id) {
  const t = $(id), html = `<table border="1" style="border-collapse:collapse;font-family:Calibri,Arial;font-size:10pt">${t.innerHTML}</table>`;
  try { await navigator.clipboard.write([new ClipboardItem({'text/html': new Blob([html], {type:'text/html'}), 'text/plain': new Blob([tsv(t)], {type:'text/plain'})})]); flash('Copied. Paste into Word or Excel.'); }
  catch (e) { try { await navigator.clipboard.writeText(tsv(t)); flash('Copied as plain table text.'); } catch (e2) { flash('Copy was blocked. Select the table and copy it manually.'); } }
}
let ft; function flash(m) { $('#msg').textContent = m; clearTimeout(ft); ft = setTimeout(() => $('#msg').textContent = '', 3500); }
function save(d) { try { localStorage.setItem('lfg-site', JSON.stringify(d)); } catch (e) {} }

$('#f').addEventListener('input', e => { const box = e.target.closest('.oc'); if (box && e.target.dataset.k) ocs[+box.dataset.i][e.target.dataset.k] = e.target.value; gen(); });
$('#f').addEventListener('change', gen);
$('#f').addEventListener('submit', e => e.preventDefault());
$('#ocs').addEventListener('click', e => { const i = e.target.dataset.del; if (i !== undefined) { ocs.splice(+i, 1); if (!ocs.length) ocs.push({o:'',p:'',a:''}); drawOcs(); gen(); } });
$('#addoc').addEventListener('click', () => { ocs.push({o:'',p:'',a:''}); drawOcs(); gen(); });
$('#sample').addEventListener('click', () => setForm(SAMPLE));
$('#clear').addEventListener('click', () => setForm({sector: $('#sector').value, ocs: [{o:'',p:'',a:''}]}));
$('#cpy').addEventListener('click', () => copy('#mx'));
$('#cpy2').addEventListener('click', () => copy('#tt'));

LF.lib().then(d => {
  SECT = d.sectors; LIB = d.lib;
  $('#sector').innerHTML = Object.entries(SECT).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  let saved = null; try { saved = JSON.parse(localStorage.getItem('lfg-site')); } catch (e) {}
  setForm(saved && saved.ocs ? saved : SAMPLE);
}).catch(() => { $('#mx').innerHTML = '<tbody><tr><td>The indicator library could not load. Please refresh the page.</td></tr></tbody>'; });
}
