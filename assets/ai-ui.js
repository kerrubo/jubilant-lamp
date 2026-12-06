// "Draft from a report (AI)" window: upload or paste a concept note / proposal / report, send its text
// to the AI drafting service, then review and adjust the draft before saving it as a new project.
// Text extraction: assets/ai-extract.js. Server: netlify/functions/generate-from-report.mjs.
// Needs: common.js (LF), project.js (LFP), license.js (LFL), pro.js (LFPRO).
window.LFAI = (() => {
'use strict';
const esc = s => LF.esc(s);
const SECTORS = {wash: 'Water, sanitation & hygiene', edu: 'Education', health: 'Health & nutrition', liv: 'Livelihoods & economic empowerment',
  peace: 'Peace, conflict & social cohesion', cp: 'Child protection', agri: 'Agriculture & food security'};
let dlg = null, opts = null, doc = null, draft = null, busy = false;

function el() {
  if (dlg) return dlg;
  dlg = document.createElement('dialog'); dlg.className = 'ai'; dlg.setAttribute('aria-labelledby', 'ai-h');
  document.body.appendChild(dlg);
  dlg.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
  dlg.addEventListener('click', onClick); dlg.addEventListener('change', onChange); dlg.addEventListener('input', onInput);
  return dlg;
}
const head = (t, x = true) => `<div class="ai-head"><h2 id="ai-h">${t}</h2>${x ? '<button type="button" class="ai-x" data-a="close" aria-label="Close">✕</button>' : ''}</div>`;
const PRIVACY = `<div class="ai-privacy" role="note"><b>Privacy:</b> your file is read on your device. Only its text is sent, over a secure connection, to our AI provider (Anthropic) solely to draft your logframe. LogframeKit does not store the text or the file on its servers, and the provider does not use it to train its models. Don't upload documents you are not allowed to share with a service provider, and remove personal data (names, phone numbers) first.</div>`;

/* ---------- step 1: choose a document ---------- */
async function start(o) {
  opts = o; doc = null; draft = null;
  const d = el();
  d.innerHTML = `<div class="ai-in">${head('Draft a logframe from a report <span class="ai-tag">AI</span>')}
    <p>Upload a concept note, proposal or report, or paste its text. LogframeKit drafts the goal, outcomes, outputs, activities, indicators, assumptions and a theory of change. You review everything before it is saved.</p>
    ${PRIVACY}
    <label class="ai-drop">Upload a document (PDF, Word .docx or .txt)<input type="file" id="ai-file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"></label>
    <details class="ai-paste"><summary>Or paste the text</summary><textarea id="ai-text" rows="8" placeholder="Paste the concept note or report here"></textarea><button type="button" data-a="usetext">Use this text</button></details>
    <div id="ai-doc"></div>
    <p class="ai-usage mute" id="ai-usage"></p>
    <p class="ai-msg" role="status" aria-live="polite"></p>
    <div class="row"><button type="button" class="pri" data-a="go" disabled>Draft my logframe <span class="lock">Pro</span></button><button type="button" data-a="close">Cancel</button></div></div>`;
  if (!d.open) d.showModal();
  usage();
}
async function usage() {
  const u = dlg.querySelector('#ai-usage'), s = LFL.status();
  if (!s.paid) { u.textContent = 'AI drafting is part of LogframeKit Pro: up to 3 drafts with a 48-hour Sprint Pass, 12 with each 30-day Pro month.'; return; }
  try {
    const r = await fetch('/api/ai/usage', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({key: s.key})}), j = await r.json();
    if (!j.enabled) u.textContent = 'The AI drafting service is not switched on yet.';
    else if (j.used !== null) u.textContent = `You have used ${j.used} of ${j.limit} AI drafts in your ${s.plan === 'monthly' ? '30-day Pro plan' : '48-hour Sprint Pass'}.`;
  } catch (e) { u.textContent = ''; }
}
const msg = (t, bad) => { const m = dlg.querySelector('.ai-msg'); if (m) { m.textContent = t; m.classList.toggle('bad', !!bad); } };
function showDoc() {
  const box = dlg.querySelector('#ai-doc');
  box.innerHTML = doc ? `<div class="ai-docbox"><b>${esc(doc.name)}</b> · ${doc.words.toLocaleString()} words${doc.pages ? ` · ${doc.pages} pages` : ''}
    ${doc.trimmed ? `<p class="note">This document has ${doc.original.toLocaleString()} words. To keep drafting fast and affordable, the first ${(13000).toLocaleString()} and last ${(5000).toLocaleString()} words are used.</p>` : ''}
    <p class="ai-peek">${esc(doc.text.slice(0, 360))}…</p></div>` : '';
  dlg.querySelector('[data-a=go]').disabled = !doc;
}
async function onChange(e) {
  if (e.target.id !== 'ai-file') return;
  const f = e.target.files[0]; if (!f) return;
  msg('Reading ' + f.name + '…'); doc = null; showDoc();
  try { const r = await window.LFAIX.read(f); doc = {...r, name: f.name}; showDoc(); msg(''); }
  catch (err) { msg(err && err.name === 'ImportError' ? err.message : 'This file could not be read. Try another format, or paste the text.', true); }
}
function onInput(e) {
  const t = e.target;
  if (draft && t.dataset.d) { setPath(t.dataset.d, t.type === 'checkbox' ? t.checked : t.value); if (t.dataset.d === 'two_level') review(); }
}

/* ---------- step 2: drafting ---------- */
async function go() {
  if (!doc || busy) return;
  if (window.LFPRO && !LFPRO.need('ai')) return;
  busy = true;
  const key = LFL.status().key;
  dlg.innerHTML = `<div class="ai-in">${head('Drafting your logframe…', false)}<div class="ai-spin" aria-hidden="true"></div>
    <p>Reading ${doc.words.toLocaleString()} words and drafting the results chain, indicators and theory of change. This usually takes under a minute.</p><p class="ai-msg" role="status" aria-live="polite"></p></div>`;
  try {
    const r = await fetch('/.netlify/functions/generate-from-report', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({key, text: doc.text})});
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.job) throw new Error(j.error || 'The AI draft could not be started. Please try again.');
    const t0 = Date.now();
    for (;;) {
      await new Promise(ok => setTimeout(ok, 2500));
      let s;
      try { const q = await fetch('/api/ai/result', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({key, job: j.job})}); s = await q.json(); }
      catch (e) { if (Date.now() - t0 > 6 * 60e3) throw new Error('Lost connection while drafting. Please try again.'); continue; }
      if (s.status === 'done') { draft = s.result; draft._truncated = s.truncated; break; }
      if (s.status === 'error' || s.error) throw new Error(s.error || 'The AI draft failed. Please try again.');
      if (Date.now() - t0 > 6 * 60e3) throw new Error('The AI is taking too long. Please try again in a few minutes.');
      const m = dlg.querySelector('.ai-msg'); if (m && Date.now() - t0 > 45e3) m.textContent = 'Still working on a long document…';
    }
    busy = false; review();
  } catch (e) {
    busy = false;
    dlg.innerHTML = `<div class="ai-in">${head('The draft could not be made')}<p>${esc(navigator.onLine ? e.message : 'You seem to be offline. Connect and try again.')}</p>
      <div class="row"><button type="button" class="pri" data-a="retry">Try again</button><button type="button" data-a="close">Close</button></div></div>`;
  }
}

/* ---------- step 3: review and adjust ---------- */
function getPath(path) { return path.split('.').reduce((o, k) => o == null ? o : o[k], draft); }
function setPath(path, v) { const ks = path.split('.'), last = ks.pop(), o = ks.reduce((o, k) => o[k], draft); o[last] = v; }
const indList = (list) => list && list.length ? `<ul class="ai-inds">${list.map(i => `<li>${esc(i.indicator)} <span class="mute">· baseline ${esc(i.baseline || '—')} · target ${esc(i.target || '—')}${/^\s*[\d.,]+\s*%?\s*$/.test(i.target || '') ? '' : ' <b class="ai-warn">(check: not a number)</b>'}</span></li>`).join('')}</ul>` : '<p class="mute ai-none">No indicators suggested.</p>';
function review() {
  const D = draft, two = D.two_level && D.long_term_outcomes.length;
  const ta = (path, rows = 2, label = '') => `<textarea data-d="${path}" rows="${rows}"${label ? ` aria-label="${esc(label)}"` : ''}>${esc(getPath(path) || '')}</textarea>`;
  const del = (path, label) => `<button type="button" class="ai-del" data-a="del" data-p="${path}" aria-label="Remove ${esc(label)}">Remove</button>`;
  const ltoSel = (i) => `<select data-d="outcomes.${i}.long_term_outcome_ref" aria-label="Contributes to">${D.long_term_outcomes.map((l, k) => `<option value="${esc(l.ref)}"${l.ref === D.outcomes[i].long_term_outcome_ref ? ' selected' : ''}>Long-term outcome ${k + 1}</option>`).join('')}</select>`;
  dlg.innerHTML = `<div class="ai-in">${head('Review the AI draft')}
    <p>Check and adjust the draft. Indicators, baselines and targets are suggestions: confirm them against the document and your donor's requirements. You can change everything in the builder after saving.</p>
    ${D.notes.length || D._truncated ? `<div class="ai-notes"><b>Things to check:</b><ul>${D._truncated ? '<li>The draft was cut short because the document is long; some later items may be missing.</li>' : ''}${D.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
    <div class="ai-grid">
      <label>Project title<input data-d="title" value="${esc(D.title)}"></label>
      <label>Sector<select data-d="sector">${Object.entries(SECTORS).map(([k, v]) => `<option value="${k}"${k === D.sector ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
      <label>Location<input data-d="location" value="${esc(D.location)}"></label>
      <label>Duration<input data-d="duration" value="${esc(D.duration)}"></label>
      <label>Target group<input data-d="target_group" value="${esc(D.target_group)}"></label>
      <label>Beneficiaries<input data-d="beneficiaries" inputmode="numeric" value="${esc(D.beneficiaries)}"></label>
    </div>
    <section class="ai-sec"><h3>Goal</h3>${ta('goal', 2, 'Goal')}${indList(D.goal_indicators)}</section>
    ${D.long_term_outcomes.length ? `<label class="row ai-two"><input type="checkbox" data-d="two_level"${D.two_level ? ' checked' : ''}> Use long-term and short-term outcomes</label>` : ''}
    ${two ? D.long_term_outcomes.map((l, k) => `<section class="ai-sec lto"><h3>Long-term outcome ${k + 1} ${del('long_term_outcomes.' + k, 'long-term outcome ' + (k + 1))}</h3>${ta(`long_term_outcomes.${k}.statement`, 2)}${indList(l.indicators)}</section>`).join('') : ''}
    ${D.outcomes.map((o, i) => `<section class="ai-sec oc"><h3>${two ? 'Short-term outcome' : 'Outcome'} ${i + 1} ${two ? ltoSel(i) : ''} ${del('outcomes.' + i, 'outcome ' + (i + 1))}</h3>${ta(`outcomes.${i}.statement`, 2)}${indList(o.indicators)}
      ${o.outputs.map((q, j) => `<div class="ai-out"><h4>Output ${i + 1}.${j + 1} ${del(`outcomes.${i}.outputs.${j}`, `output ${i + 1}.${j + 1}`)}</h4>${ta(`outcomes.${i}.outputs.${j}.statement`, 2)}${indList(q.indicators)}
        <label class="ai-acts">Activities, one per line<textarea data-a="acts" data-i="${i}" data-j="${j}" rows="${Math.max(2, q.activities.length)}">${esc(q.activities.join('\n'))}</textarea></label></div>`).join('')}</section>`).join('')}
    <section class="ai-sec"><h3>Theory of change</h3><label>Narrative${ta('theory_of_change.narrative', 6)}</label>
      <label>Causal pathways, one per line<textarea data-a="lines" data-p="theory_of_change.pathways" rows="4">${esc(D.theory_of_change.pathways.join('\n'))}</textarea></label>
      <label>Key assumptions, one per line<textarea data-a="lines" data-p="theory_of_change.assumptions" rows="3">${esc(D.theory_of_change.assumptions.join('\n'))}</textarea></label></section>
    <p class="note">Saved as a <b>new project</b>; your other projects are not changed.</p>
    <p class="ai-msg" role="status" aria-live="polite"></p>
    <div class="row ai-foot"><button type="button" class="pri" data-a="save">Save as new project</button><button type="button" data-a="discard">Discard draft</button></div></div>`;
  dlg.querySelectorAll('textarea[data-a=acts]').forEach(t => t.addEventListener('input', () => { draft.outcomes[+t.dataset.i].outputs[+t.dataset.j].activities = t.value.split('\n').map(x => x.trim()).filter(Boolean); }));
  dlg.querySelectorAll('textarea[data-a=lines]').forEach(t => t.addEventListener('input', () => setPath(t.dataset.p, t.value.split('\n').map(x => x.trim()).filter(Boolean))));
}

// Draft → LogframeKit project (schema 2). Indicators and assumptions become the rows' own content.
function toProject(D) {
  const p = LFP.blank({ocs: []}), ind = l => (l || []).map(i => ({t: i.indicator, b: i.baseline, m: '', tg: i.target, v: i.means_of_verification}));
  const row = (id, i, a) => { const r = {}; if (i && i.length) r.ind = ind(i).slice(0, 8); if (a && a.length) r.a = a.join('\n'); if (Object.keys(r).length) p.rows[id] = r; };
  p.title = D.title || 'AI draft'; p.sector = SECTORS[D.sector] ? D.sector : (opts.guessSector || 'wash'); p.loc = D.location; p.dur = D.duration; p.grp = D.target_group; p.ben = D.beneficiaries;
  p.goal = D.goal; row('goal', D.goal_indicators, D.goal_assumptions);
  const two = D.two_level && D.long_term_outcomes.length, refs = {};
  p.olv = two ? 'two' : 'one';
  if (two) D.long_term_outcomes.forEach(l => { const x = LFP.newLto(l.statement); p.ltos.push(x); refs[l.ref] = x.id; row(x.id, l.indicators, l.assumptions); });
  D.outcomes.forEach(o => {
    const oc = LFP.newOc(o.statement, two ? (refs[o.long_term_outcome_ref] || (p.ltos[0] && p.ltos[0].id) || '') : ''); oc.outs = [];
    row(oc.id, o.indicators, o.assumptions);
    o.outputs.forEach(q => { const out = LFP.newOut(q.statement, q.activities.join('\n')); oc.outs.push(out); row(out.id, q.indicators, q.assumptions); });
    if (!oc.outs.length) oc.outs.push(LFP.newOut());
    p.ocs.push(oc);
  });
  if (!p.ocs.length) p.ocs.push(LFP.newOc());
  const T = D.theory_of_change;
  p.tocn = [T.narrative, T.pathways.length ? 'Causal pathways:\n' + T.pathways.map(x => '• ' + x).join('\n') : ''].filter(Boolean).join('\n\n');
  p.asm = T.assumptions.join('\n');
  return LFP.normalize(p);
}
async function onClick(e) {
  if (e.target === dlg && !busy) return dlg.close();
  const b = e.target.closest('[data-a]'); if (!b || b.tagName === 'TEXTAREA') return;
  const a = b.dataset.a;
  if (a === 'close' && !busy) { if (draft && dlg.querySelector('[data-a=save]') && !confirm('Close without saving? This AI draft has already been counted.')) return; dlg.close(); }
  else if (a === 'go') go();
  else if (a === 'retry') start(opts);
  else if (a === 'usetext') {
    const t = dlg.querySelector('#ai-text').value, r = window.LFAIX.prepare(t);
    if (r.words < 80) return msg('Paste more text: at least a few paragraphs of the concept note or report.', true);
    doc = {...r, name: 'Pasted text'}; showDoc(); msg('');
  } else if (a === 'del') {
    const ks = b.dataset.p.split('.'), i = +ks.pop(), arr = ks.reduce((o, k) => o[k], draft);
    arr.splice(i, 1); review();
  } else if (a === 'discard') { if (confirm('Discard this AI draft? It has already been counted in your AI drafts.')) dlg.close(); }
  else if (a === 'save') {
    if (!draft.outcomes.length && !draft.goal) return msg('Add a goal or at least one outcome first.', true);
    b.disabled = true;
    try { await opts.onSave(toProject(draft)); dlg.close(); }
    catch (err) { b.disabled = false; msg(err && err.full ? 'Not saved: this browser\'s storage is full. Export a backup and delete old projects first.' : 'Not saved: ' + ((err && err.message) || 'something went wrong.'), true); }
  }
}
return {start, toProject};
})();
