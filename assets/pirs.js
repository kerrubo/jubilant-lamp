// Performance Indicator Reference Sheets (PIRS), USAID style, for the logframe builder.
// Each indicator in the logframe gets a sheet. Fields start with suggestions worked out from the indicator,
// its level and the data already in the logframe; the user's changes are stored in the project as
//   pirs: {"rowId|indicatorId": {field: text}}      (only fields the user changed)
//
// Public API (window.LFPIRS):
//   mount(panel, {project, items, changed, download})  items() → indicators from the logframe (see generator.js)
//   render()                                            redraws the list
//   sheets(project, items)                              full sheets (suggestions + changes) for exports
//   FIELDS                                              field list in PIRS order
window.LFPIRS = (() => {
'use strict';
const esc = s => LF.esc(s);
// Sections and fields follow the common USAID PIRS layout (ADS 201 reference sheet).
const FIELDS = [
  ['Description', [['def', 'Precise definition', 3], ['unit', 'Unit of measure', 1], ['dis', 'Disaggregated by', 1], ['why', 'Rationale for the indicator', 2], ['type', 'Indicator type', 0]]],
  ['Plan for data collection', [['src', 'Data source', 1], ['method', 'Method of data collection and construction', 2], ['freq', 'Frequency and timing of data collection', 1], ['who', 'Responsible individual or office', 1], ['report', 'Reporting', 1]]],
  ['Targets and baseline', [['base', 'Baseline value', 1], ['baseYr', 'Baseline year', 1], ['tgt', 'Target value', 1], ['tgtYr', 'Target year', 1], ['tgtWhy', 'Rationale for targets', 2]]],
  ['Data quality', [['limits', 'Known data limitations', 2], ['dqa', 'Data quality assessment', 1]]],
  ['Other', [['std', 'Standard or reference', 1], ['notes', 'Other notes', 2]]]
];
const KEYS = FIELDS.flatMap(([, f]) => f.map(x => x[0]));
const TYPES = ['Impact', 'Outcome', 'Output'];

const low = s => String(s || '').replace(/^./, c => c.toLowerCase());
// Suggested text for each field, from the indicator and the logframe.
function suggest(it) {
  // The wording decides the unit when it is clear ("Number of…", "% of…"); otherwise the library unit is used.
  const t0 = String(it.t || '').trim().toLowerCase();
  const pct = /^(%|percent|percentage|proportion|share|rate)\b/.test(t0) || t0.startsWith('%') ? true : /^(number|no\.|#|count|total)\b/.test(t0) ? false : it.u === 'Percentage';
  const src = String(it.s || '').toLowerCase();
  const survey = /survey|assessment|observation|interview|focus group|test|egra|census|smart|dhs|mics/.test(src);
  const records = /record|register|report|minutes|certificate|log|database|hmis|emis|dhis|list/.test(src);
  const subject = (String(it.t).match(/^(?:%|percentage|proportion|number|no\.|#)\s+of\s+(.+?)(?:\s+(?:who|that|with|reporting|using|receiving|having|which|in|reached|trained)\b|$)/i) || [])[1] || 'units';
  const def = pct
    ? `Numerator: number of ${subject} that meet the condition in the indicator during the reporting period.\nDenominator: total number of ${subject} measured (surveyed or registered) in the same period.\nThe value is the numerator divided by the denominator, multiplied by 100. Define key terms in the indicator before baseline data collection so that every round is measured the same way.`
    : `Count of ${subject} meeting the condition in the indicator during the reporting period. Each ${subject.replace(/s$/, '')} is counted once (no double counting across reporting periods unless the indicator says otherwise). Define what counts before data collection starts.`;
  const type = it.type || 'Output';
  const freq = it.f || (type === 'Impact' ? 'Baseline and endline' : type === 'Outcome' ? 'Annually' : 'Quarterly');
  return {
    def,
    unit: pct ? 'Percentage (%)' : 'Number',
    dis: it.d || 'Sex, age group, location',
    why: `Measures progress towards ${it.lv}: ${it.result || 'the result above'}.`,
    type,
    src: it.s || 'Project records',
    method: survey ? `${it.s || 'Survey'} with a representative sample of the target group, using the same tool and sampling method at baseline, midline and endline. Data entered and cleaned by the M&E team.`
      : records ? `Review and compilation of ${low(it.s || 'project records')} by the M&E team. Field staff submit records monthly; the M&E officer checks completeness and removes duplicates before reporting.`
      : `Collected by the M&E team from ${low(it.s || 'project sources')} and checked before reporting.`,
    freq,
    who: 'M&E officer, with support from the project manager',
    report: type === 'Output' ? 'Quarterly and annual reports' : 'Annual reports; midline and final evaluation',
    base: it.b || '', baseYr: '', tgt: it.tg || '', tgtYr: '',
    tgtWhy: it.m ? `Mid-term milestone: ${it.m}. Targets are based on project reach and comparable projects; review once baseline data are available.` : 'Based on project reach and comparable projects; review once baseline data are available.',
    limits: survey ? 'Self-reported answers can be affected by recall and social desirability bias; results depend on sample size and quality.'
      : records ? 'Completeness and accuracy depend on routine record keeping by field staff and partners.' : 'To be identified during the data quality assessment.',
    dqa: 'Planned within 12 months of the first reported data, then every three years (or as the donor requires).',
    std: it.src || '',
    notes: ''
  };
}
function sheets(p, items) {
  const store = p.pirs || {};
  return items.map((it, i) => {
    const s = suggest(it), own = store[it.key] || {}, f = {};
    KEYS.forEach(k => f[k] = own[k] !== undefined ? own[k] : s[k]);
    return {key: it.key, n: i + 1, t: it.t, lv: it.lv, result: it.result, f, changed: Object.keys(own).filter(k => KEYS.includes(k))};
  });
}

/* ---------- editor ---------- */
let panel = null, opt = null;
const open = new Set();
function mount(el, o) {
  panel = el; opt = o;
  el.addEventListener('input', onInput);
  el.addEventListener('click', onClick);
  el.addEventListener('toggle', e => { const d = e.target.closest && e.target.closest('details[data-key]'); if (d) d.open ? open.add(d.dataset.key) : open.delete(d.dataset.key); }, true);
  render();
}
function render() {
  if (!panel) return;
  const p = opt.project(); if (!p) return;
  const list = sheets(p, opt.items());
  const field = (sh, [k, label, rows]) => {
    const v = sh.f[k], mark = sh.changed.includes(k) ? ' class="pf-own"' : '';
    if (k === 'type') return `<label${mark}>${label}<select data-p="${k}">${TYPES.map(t => `<option${t === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
    return `<label${mark}>${label}${rows > 1 ? `<textarea data-p="${k}" rows="${rows}">${esc(v)}</textarea>` : `<input data-p="${k}" value="${esc(v)}">`}</label>`;
  };
  panel.innerHTML = list.length ? `<p class="note">One sheet per indicator, in the USAID PIRS layout. Fields start with suggestions from your logframe: check and edit them; your changes are saved with the project (changed fields have a green edge). Baselines and targets come from the logframe table.</p>
    <div class="row"><button type="button" class="pri" data-p="docx">Download PIRS (Word) <span class="lock">Pro</span></button><button type="button" data-p="pdf">Download PIRS (PDF) <span class="lock">Pro</span></button></div>
    <div class="pirs">${list.map(sh => `<details data-key="${esc(sh.key)}"${open.has(sh.key) ? ' open' : ''}><summary><span class="pf-n">PIRS ${sh.n}</span> ${esc(sh.t)} <span class="pf-lv">${esc(sh.lv)}</span>${sh.changed.length ? ` <span class="pf-ed">edited</span>` : ''}</summary>
      <div class="pf-body">${FIELDS.map(([sec, fs]) => `<fieldset><legend>${sec}</legend><div class="pf-grid">${fs.map(f => field(sh, f)).join('')}</div></fieldset>`).join('')}
      ${sh.changed.length ? '<button type="button" class="linkish" data-p="reset">Go back to the suggested text for this indicator</button>' : ''}</div></details>`).join('')}</div>`
    : '<p class="note">Indicator sheets appear here once your logframe has indicators.</p>';
}
const timers = {};
function onInput(e) {
  const t = e.target, k = t.dataset.p, d = t.closest('details[data-key]');
  if (!k || !d || !KEYS.includes(k)) return;
  const p = opt.project(), key = d.dataset.key;
  p.pirs = p.pirs || {};
  clearTimeout(timers[key + k]);
  timers[key + k] = setTimeout(() => {
    const item = opt.items().find(x => x.key === key); if (!item) return;
    const sug = suggest(item)[k], v = t.value.slice(0, 3000);
    const own = p.pirs[key] || {};
    if (v === sug) delete own[k]; else own[k] = v;
    if (Object.keys(own).length) p.pirs[key] = own; else delete p.pirs[key];
    t.closest('label').classList.toggle('pf-own', v !== sug);
    const s = d.querySelector('.pf-ed'), n = Object.keys(own).length;
    if (n && !s) d.querySelector('summary').insertAdjacentHTML('beforeend', ' <span class="pf-ed">edited</span>'); else if (!n && s) s.remove();
    opt.changed();
  }, 250);
}
function onClick(e) {
  const b = e.target.closest('button[data-p]'); if (!b) return;
  const k = b.dataset.p;
  if (k === 'docx' || k === 'pdf') return opt.download(k);
  if (k === 'reset') {
    const d = b.closest('details[data-key]'), p = opt.project();
    if (p.pirs) delete p.pirs[d.dataset.key];
    opt.changed(); render();
  }
}
return {mount, render, sheets, suggest, FIELDS};
})();
