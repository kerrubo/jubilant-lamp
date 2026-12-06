// Preview & Confirm window for importing a logframe from Excel or Word, and the sample template download.
// Parsing is done by assets/importer.js (window.LFI); this file only shows the result and asks for confirmation.
// Needs: common.js (LF), project.js (LFP), importer.js (LFI), ExcelJS for the template.
window.LFIUI = (() => {
'use strict';
const esc = s => LF.esc(s);
const FMTS = {std: 'Standard logframe', eu: 'EU logframe matrix', fcdo: 'FCDO-style logframe', us: 'US-style results framework'};
let dlg = null;

function el() {
  if (dlg) return dlg;
  dlg = document.createElement('dialog'); dlg.className = 'imp'; dlg.setAttribute('aria-labelledby', 'imp-h');
  document.body.appendChild(dlg);
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  return dlg;
}

// Tree preview of the project about to be created.
function tree(p) {
  const two = p.olv === 'two', row = (k, n, cls, extra) => `<li class="${cls}"><span class="imp-lv">${esc(k)}</span> ${n ? esc(n) : '<em>(no text)</em>'}${extra || ''}`;
  const meta = id => {
    const r = p.rows[id] || {}, bits = [];
    if (r.ind) bits.push(`${r.ind.length} indicator${r.ind.length > 1 ? 's' : ''}`);
    if (r.a) bits.push('assumptions');
    return bits.length ? ` <span class="imp-meta">${bits.join(' · ')}</span>` : '';
  };
  const outs = (o, n) => o.outs.filter(q => q.t || q.acts).map((q, j) => {
    const acts = LFP.lines(q.acts);
    return row(`Output ${n}.${j + 1}`, q.t, 'out', meta(q.id)) + (acts.length ? `<ul>${acts.map((a, k) => row(`Activity ${n}.${j + 1}.${k + 1}`, a, 'act') + '</li>').join('')}</ul>` : '') + '</li>';
  }).join('');
  let h = row('Goal', p.goal, 'goal', meta('goal')) + '</li>';
  if (two) {
    const groups = p.ltos.map(l => ({l, ocs: p.ocs.filter(o => o.lto === l.id)}));
    const loose = p.ocs.filter(o => !p.ltos.some(l => l.id === o.lto));
    groups.forEach((g, k) => {
      h += row(`Long-term outcome ${k + 1}`, g.l.t, 'lto', meta(g.l.id)) + '<ul>' +
        g.ocs.map((o, m) => row(`Short-term outcome ${k + 1}.${m + 1}`, o.o, 'oc', meta(o.id)) + `<ul>${outs(o, `${k + 1}.${m + 1}`)}</ul></li>`).join('') + '</ul></li>';
    });
    if (loose.length) h += loose.map((o, m) => row(`Short-term outcome (not linked)`, o.o, 'oc', meta(o.id)) + `<ul>${outs(o, `0.${m + 1}`)}</ul></li>`).join('');
  } else {
    h += p.ocs.map((o, m) => row(`Outcome ${m + 1}`, o.o, 'oc', meta(o.id)) + `<ul>${outs(o, m + 1)}</ul></li>`).join('');
  }
  return `<ul class="imp-tree">${h}</ul>`;
}

function show({project, report}, opts) {
  const d = el(), c = report.counts;
  const guess = window.LFI.guessSector([project.goal, ...project.ltos.map(l => l.t), ...project.ocs.flatMap(o => [o.o, ...o.outs.map(q => q.t + ' ' + q.acts)])].join(' '), opts.lib) || 'wash';
  const sect = Object.entries(opts.sect || {}).map(([k, v]) => `<option value="${esc(k)}"${k === guess ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const colNames = {lvl: 'Level', narr: 'Narrative', ind: 'Indicators', base: 'Baseline', mil: 'Milestone', tgt: 'Target', mov: 'Means of verification', asm: 'Assumptions'};
  const chips = [['Goal', c.goal], ['Long-term outcomes', c.ltos], [project.olv === 'two' ? 'Short-term outcomes' : 'Outcomes', c.ocs], ['Outputs', c.outs], ['Activities', c.acts], ['Indicators', c.inds]]
    .filter(([k, v]) => v || k !== 'Long-term outcomes').map(([k, v]) => `<span class="imp-chip"><b>${v}</b> ${k}</span>`).join('');
  d.innerHTML = `<form method="dialog" class="imp-in">
    <div class="imp-head"><h2 id="imp-h">Check your logframe before importing</h2><button type="button" class="imp-x" data-a="close" aria-label="Close">✕</button></div>
    <p class="mute">From <b>${esc(report.file)}</b> (${report.kind === 'xlsx' ? 'Excel' : 'Word'}, ${esc(report.where)}, header in row ${report.headerRow}). Columns found: ${report.columns.map(x => `${colNames[x.k]} <span class="mute">("${esc(x.h.slice(0, 30))}")</span>`).join(', ')}.</p>
    <div class="imp-chips">${chips}</div>
    ${report.warnings.length ? `<div class="imp-warn"><b>Please check:</b><ul>${report.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>${report.skipped.length ? `<details><summary>Skipped rows</summary><ul>${report.skipped.map(s => `<li>Row ${s.row}: ${esc(s.text)}</li>`).join('')}</ul></details>` : ''}</div>` : ''}
    <div class="imp-grid">
      <label>Project title<input id="imp-title" maxlength="200" value="${esc(project.title)}"></label>
      <label>Sector (for suggestions)<select id="imp-sector">${sect}</select></label>
      <label>Format<select id="imp-fmt">${Object.entries(FMTS).map(([k, v]) => `<option value="${k}"${k === project.fmt ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
    </div>
    <p class="note">Outcome levels: <b>${project.olv === 'two' ? 'Long-term and short-term outcomes' : 'Outcomes only'}</b>. Your own indicators, baselines, targets, means of verification and assumptions are kept for each row.</p>
    <div class="imp-preview">${tree(project)}</div>
    <p class="note">The logframe is saved as a <b>new project</b>. Your existing projects are not changed. Anything not quite right can be fixed in the builder after importing.</p>
    <p class="imp-msg" role="status" aria-live="polite"></p>
    <div class="row"><button type="button" class="pri" data-a="go">Import as new project</button><button type="button" data-a="close">Cancel</button></div>
  </form>`;
  d.onclick = async e => {
    if (e.target === d) return d.close();
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'close') return d.close();
    if (a.dataset.a === 'go') {
      if (window.LFPRO && !LFPRO.need('import')) return;   // the preview is free; importing is a Pro feature
      const p = LFP.normalize(project);
      p.title = d.querySelector('#imp-title').value.trim() || project.title;
      p.sector = d.querySelector('#imp-sector').value || guess;
      p.fmt = d.querySelector('#imp-fmt').value;
      if (p.fmt !== 'std' && !LF.paid()) p.fmt = 'std';
      a.disabled = true;
      try { await opts.onImport(p); d.close(); }
      catch (err) { d.querySelector('.imp-msg').textContent = err && err.full ? 'Not imported: this browser\'s storage is full. Export a backup and delete old projects first.' : 'Not imported: ' + ((err && err.message) || 'something went wrong.'); a.disabled = false; }
    }
  };
  if (!d.open) d.showModal();
}

function error(msg) {
  const d = el();
  d.innerHTML = `<div class="imp-in"><div class="imp-head"><h2 id="imp-h">This file could not be imported</h2><button type="button" class="imp-x" data-a="close" aria-label="Close">✕</button></div>
    <p>${esc(msg)}</p>
    <p class="note">Tip: LogframeKit reads logframes laid out as a table with a header row (for example Level, Narrative summary, Indicators, Baseline, Target, Means of verification, Assumptions).</p>
    <div class="row"><button type="button" class="pri" data-a="tpl">Download sample Excel template</button><button type="button" data-a="close">Close</button></div></div>`;
  d.onclick = e => { if (e.target === d) return d.close(); const a = e.target.closest('[data-a]'); if (!a) return; if (a.dataset.a === 'close') d.close(); if (a.dataset.a === 'tpl') template(); };
  if (!d.open) d.showModal();
}

// Reads the file and opens the preview (or a helpful error).
async function open(file, opts) {
  try { show(await window.LFI.parse(file), opts); }
  catch (e) { error(e && e.name === 'ImportError' ? e.message : 'This file could not be read. Open it in Word or Excel, save it again, and retry. ' + (e && e.message ? '(' + e.message + ')' : '')); }
}

/* ---------- sample Excel template ---------- */
const TPL_ROWS = [
  ['Goal', 'Improved health and well-being of households in Kisumu County', '% of households reporting a case of diarrhoea in children under 5 in the past two weeks', '24%', '12%', 'Household survey', 'County health services continue to function'],
  ['Outcome 1', 'Increased use of safe drinking water by households', '% of households using safely managed drinking water', '35%', '70%', 'Household survey; water point records', 'Water points are maintained by the community'],
  ['', '', '% of water samples free of E. coli at point of use', '40%', '80%', 'Water quality tests', ''],
  ['Output 1.1', 'Community water points rehabilitated', 'Number of water points rehabilitated and functional', '0', '15', 'Engineer completion certificates', 'Spare parts are available locally'],
  ['Activities 1.1', 'Assess and map existing water points\nRehabilitate 15 boreholes\nTrain water management committees', '', '', '', 'Activity reports, photos, financial records', 'Funds are released on time'],
  ['Output 1.2', 'Households trained on safe water storage and treatment', 'Number of households trained', '0', '2,000', 'Training attendance registers', 'Households are available for training'],
  ['Activities 1.2', 'Train community health promoters\nHold household demonstrations', '', '', '', 'Training reports', ''],
  ['Outcome 2', 'Improved hygiene practices', '% of households with a handwashing facility with soap and water', '20%', '60%', 'Household survey (observation)', 'Soap remains affordable']
];
async function template() {
  await LF.load('assets/vendor/exceljs.min.js');
  const wb = new ExcelJS.Workbook(); wb.creator = 'LogframeKit';
  const ws = wb.addWorksheet('Logframe', {views: [{state: 'frozen', ySplit: 3}]});
  ws.columns = [{width: 16}, {width: 44}, {width: 44}, {width: 12}, {width: 12}, {width: 30}, {width: 34}];
  ws.addRow(['Project title: Your project name']).font = {bold: true, size: 13};
  ws.addRow(['Replace the example rows below with your own logframe. Keep the header row. One row per goal, outcome or output; put extra indicators on the rows below with the first two columns empty. Put each activity on its own line.']).font = {italic: true, color: {argb: 'FF555555'}};
  ws.mergeCells('A2:G2'); ws.getRow(2).height = 32; ws.getCell('A2').alignment = {wrapText: true, vertical: 'top'};
  const h = ws.addRow(['Level', 'Narrative summary', 'Indicators', 'Baseline', 'Target', 'Means of verification', 'Assumptions']);
  h.eachCell(c => { c.font = {bold: true, color: {argb: 'FFFFFFFF'}}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF00A862'}}; });
  TPL_ROWS.forEach(r => { const x = ws.addRow(r); x.eachCell({includeEmpty: true}, c => { c.alignment = {wrapText: true, vertical: 'top'}; c.border = {top: {style: 'thin', color: {argb: 'FFDDDDDD'}}, bottom: {style: 'thin', color: {argb: 'FFDDDDDD'}}}; });
    if (/^Goal/.test(r[0])) x.eachCell({includeEmpty: true}, c => c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FFE6F6EE'}}); });
  const g = wb.addWorksheet('How to fill this in');
  g.columns = [{width: 26}, {width: 90}];
  [['Column', 'What to put in it'],
   ['Level', 'Goal, Outcome 1, Output 1.1, Activities 1.1. For two outcome levels use Long-term outcome 1 and Short-term outcome 1.1. Donor names also work: Impact, Overall objective, Specific objective, Purpose, Result, IR, Sub-IR.'],
   ['Narrative summary', 'The statement for that level. For activities, put each activity on its own line (press Alt+Enter in Excel).'],
   ['Indicators', 'One indicator per line, or one per row (leave Level and Narrative empty on the extra rows).'],
   ['Baseline / Target', 'Numbers or percentages, in the same order as the indicators. A Milestone column is also read.'],
   ['Means of verification', 'Where the data comes from, in the same order as the indicators.'],
   ['Assumptions', 'Conditions outside the project that must hold.'],
   ['Tips', 'Keep the header row. Avoid blank rows inside the table. Numbering such as 1.1 and 1.1.1 helps LogframeKit place outputs and activities.']
  ].forEach((r, i) => { const x = g.addRow(r); x.alignment = {wrapText: true, vertical: 'top'}; if (!i) x.font = {bold: true}; });
  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download = 'LogframeKit-import-template.xlsx'; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

return {open, template};
})();
