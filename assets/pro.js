// "Unlock Pro" window: buy a pass or monthly plan through Paystack, paste a licence key,
// or recover a key with the Paystack reference. Also adds the plan badge to the page header.
// Needs common.js and license.js first.
window.LFPRO = (() => {
const esc = s => LF.esc(s);
// Shown until /api/license-config answers; the server's prices (netlify/lib/plans.mjs) are what Paystack charges.
const PRICES = {sprint: {KES: 350, USD: 5, ai: 3, regular: {KES: 800, USD: 12}}, monthly: {KES: 750, USD: 9, ai: 12, regular: {KES: 1800, USD: 22}}};
const TEAM = {KES: 3000, USD: 35}, BADGE = "Founder's Launch Offer — First 25 Buyers Only";
const NAMES = {sprint: '48-Hour Proposal Sprint Pass', monthly: '30-Day Continuous Pro Plan'};
const contactHref = () => { const a = document.querySelector('a[data-contact]'); return a ? a.getAttribute('href') : 'mailto:support@yourdomain.com'; };
const REASONS = {
  export: 'Word, Excel and PDF downloads are part of Pro.',
  copy: 'Copying finished tables and statements is part of Pro.',
  diagram: 'Downloading theory of change diagrams (PNG and SVG) is part of Pro. You can build and preview them for free.',
  projects: 'The free plan keeps one project in this browser. Pro lets you keep as many as you need.',
  format: 'EU, FCDO and USAID formats are part of Pro. The standard format stays free.',
  credit: 'Removing the "Made with LogframeKit" credit is part of Pro.',
  import: 'Importing logframes from Excel and Word is part of Pro. The preview you just saw is free.',
  ai: 'Drafting a logframe and theory of change from a report with AI is part of Pro: up to 3 drafts with a 48-hour Sprint Pass, 12 with each 30-day Pro month.'
};
const fmtMoney = (cur, n) => cur === 'KES' ? 'KSh ' + Number(n).toLocaleString('en-KE') : '$' + n;
const fmtDate = (ts, time) => new Date(ts * 1000).toLocaleString('en-GB', time ? {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'} : {day: 'numeric', month: 'short', year: 'numeric'});
const aiOf = k => (cfg && cfg.prices && cfg.prices[k] && cfg.prices[k].ai) || PRICES[k].ai;
let cur = (() => { try { const s = localStorage.getItem('lfk-cur'); if (s) return s; } catch (e) {}
  const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || ''); return /Nairobi/.test(tz) || /-KE$/i.test(navigator.language || '') ? 'KES' : 'USD'; })();
let dlg, tab = 'buy', cfg = null, reasonText = '', extra = null;

function build() {
  dlg = document.createElement('dialog'); dlg.className = 'pro'; dlg.setAttribute('aria-labelledby', 'pro-h');
  document.body.appendChild(dlg);
  dlg.addEventListener('click', e => {
    if (e.target === dlg) return dlg.close();
    const b = e.target.closest('[data-pro-act]'); if (!b) return;
    const a = b.dataset.proAct;
    if (a === 'close') dlg.close();
    else if (a === 'tab') { tab = b.dataset.tab; draw(); }
    else if (a === 'cur') { cur = b.dataset.cur; try { localStorage.setItem('lfk-cur', cur); } catch (e) {} draw(); }
    else if (a === 'buy') buy(b.dataset.plan);
    else if (a === 'activate') activate();
    else if (a === 'recover') recover();
    else if (a === 'remove') { if (confirm('Remove the licence key from this browser? Keep a copy of the key if you want to use it again.')) { LFL.remove(); draw(); } }
    else if (a === 'refresh') refresh(b);
    else if (a === 'copykey') navigator.clipboard.writeText(LFL.status().key || '').then(() => msg('Key copied.'), () => msg('Copy was blocked. Select the key and copy it.'));
    else if (a === 'extra' && extra) { dlg.close(); extra.run(); }
  });
  dlg.addEventListener('change', e => { if (e.target.name === 'pro-method') draw(true); });
}
const msg = (t, bad) => { const m = dlg.querySelector('.pro-msg'); if (m) { m.textContent = t; m.classList.toggle('bad', !!bad); } };
const val = sel => (dlg.querySelector(sel) || {}).value || '';

function statusBlock(s) {
  if (!s.paid) {
    if (s.reason === 'expired') return `<div class="pro-st warn">Your ${s.plan === 'monthly' ? '30-day Pro plan' : 'Sprint Pass'} ended on ${fmtDate(s.exp)}. Pay again to switch Pro back on. Your projects are all still here.</div>`;
    if (s.reason === 'signature' || s.reason === 'format') return `<div class="pro-st warn">The saved licence key is not valid. Paste the key from your email, or recover it below.</div>`;
    return '';
  }
  const name = NAMES[s.plan] || 'LogframeKit Pro';
  const how = s.renews ? 'Your card renews automatically.' : s.plan === 'monthly' ? 'M-Pesa plans do not renew by themselves. Pay again before the end date; unused days carry over.' : 'The Sprint Pass does not renew.';
  const left = s.left.endsWith('h') ? `${s.hoursLeft} hour${s.hoursLeft === 1 ? '' : 's'}` : `${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'}`;
  return `<div class="pro-st ok"><strong>Pro is active.</strong> ${esc(name)}, ${left} left (until ${fmtDate(s.exp, true)}). ${how}
    <div class="row"><button type="button" data-pro-act="copykey">Copy my key</button>${s.renews ? '<button type="button" data-pro-act="refresh">Check renewal</button>' : ''}<button type="button" data-pro-act="remove">Remove from this browser</button></div></div>`;
}
// Launch prices with the regular price struck through while founder places remain; regular prices after.
const launchOn = () => !cfg || !cfg.launch || cfg.launch.active;
function planCard(k, name, per, items, method) {
  const p = (cfg && cfg.prices && cfg.prices[k]) || PRICES[k];
  return `<div class="pro-plan"><h3>${name}</h3>
    <div class="pro-amt">${launchOn() && p.regular[cur] !== p[cur] ? `<s>${fmtMoney(cur, p.regular[cur])}</s> ` : ''}<strong>${fmtMoney(cur, p[cur])}</strong>${per}</div>
    <ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>${method || ''}
    <button type="button" class="pri" data-pro-act="buy" data-plan="${k}">${k === 'sprint' ? 'Buy the Sprint Pass' : 'Start the Pro plan'}</button></div>`;
}
function draw(keepInputs) {
  const s = LFL.status(), on = cfg && cfg.enabled;
  const saved = keepInputs ? {email: val('#pro-email'), m: (dlg.querySelector('[name=pro-method]:checked') || {}).value} : {};
  const method = saved.m || 'mpesa';
  const tabs = [['buy', s.paid ? 'Extend' : 'Buy'], ['key', 'I have a key'], ['recover', 'Recover my key']];
  let body = '';
  if (tab === 'buy') {
    if (!on) body = `<p class="pro-st warn">${cfg && cfg.offline ? 'You seem to be offline. Connect to the internet to buy Pro.' : 'Payments open very soon. If you already have a key, use "I have a key".'}</p>`;
    else {
      const mm = cur === 'KES' ? `<fieldset class="pro-method"><legend>Pay monthly with</legend>
        <label><input type="radio" name="pro-method" value="mpesa" ${method === 'mpesa' ? 'checked' : ''}> M-Pesa (you renew each month)</label>
        <label><input type="radio" name="pro-method" value="card" ${method === 'card' ? 'checked' : ''} ${cfg.cardMonthly && cfg.cardMonthly.KES ? '' : 'disabled'}> Card (renews automatically, cancel any time)</label></fieldset>`
        : `<p class="note">Paid by card. Renews automatically; cancel any time.</p>`;
      body = `<div class="pro-cur" role="group" aria-label="Currency"><button type="button" data-pro-act="cur" data-cur="KES" aria-pressed="${cur === 'KES'}">KES (M-Pesa or card)</button><button type="button" data-pro-act="cur" data-cur="USD" aria-pressed="${cur === 'USD'}">USD (card)</button></div>
        ${!launchOn() ? '<p class="note">The founder\'s launch offer has ended. Founders keep their launch price: pay with the same email address you used before.</p>' : ''}
        ${launchOn() ? `<p class="pro-early">${esc((cfg && cfg.badge) || BADGE)}${cfg && cfg.launch && cfg.launch.limit ? ` · ${cfg.launch.remaining} of ${cfg.launch.limit} places left` : ''}</p>` : ''}
        <div class="pro-plans">
        ${planCard('sprint', NAMES.sprint, ' once', ['Full Pro for 48 hours from payment', 'Word, Excel and PDF exports', 'EU, FCDO and USAID templates', 'Unlimited projects', 'Gantt work plan, PIRS sheets and risk register', `Up to ${aiOf('sprint')} AI report-to-logframe drafts`, 'One payment, no renewal'])}
        ${planCard('monthly', NAMES.monthly, ' / month', ['All Pro features for 30 days', `Up to ${aiOf('monthly')} AI report-to-logframe drafts`, 'Cards renew automatically; M-Pesa renews when you pay (unused days carry over)', ...(launchOn() ? ['Keeps the launch price while you stay subscribed'] : [])], mm)}
        </div>
        <div class="pro-team"><b>NGO Team / Organization</b> ${fmtMoney(cur, (cfg && cfg.team && cfg.team[cur]) || TEAM[cur])} / month · Multi-user team packs and custom donor templates. <a class="btn" href="${esc(contactHref())}?subject=LogframeKit%20team%20pack">Contact us for a team pack</a></div>
        <label>Email for your key and receipt<input type="email" id="pro-email" autocomplete="email" placeholder="you@example.org" value="${esc(saved.email || '')}"></label>
        <p class="note">Payments are handled by Paystack (M-Pesa and cards). LogframeKit never sees your card or M-Pesa PIN. By paying you agree to the <a href="terms.html" target="_blank">terms</a> and <a href="refund-policy.html" target="_blank">refund policy</a>.</p>`;
    }
  } else if (tab === 'key') {
    body = `<label>Licence key<textarea id="pro-key" rows="4" spellcheck="false" autocomplete="off" placeholder="LFK1…"></textarea></label>
      <button type="button" class="pri" data-pro-act="activate">Activate</button>
      <p class="note">Your key is in the payment email and on the page you saw after paying. It works in any browser: paste it on each device you use.</p>`;
  } else {
    body = `<label>Paystack reference<input id="pro-ref" autocomplete="off" spellcheck="false" placeholder="lfk_…"></label>
      <button type="button" class="pri" data-pro-act="recover">Recover my key</button>
      <p class="note">Find the reference in your Paystack receipt email (it starts with <code>lfk_</code>). We will show your key again and switch Pro on in this browser.</p>`;
  }
  dlg.innerHTML = `<div class="pro-in"><div class="pro-head"><h2 id="pro-h">LogframeKit Pro</h2><button type="button" class="pro-x" data-pro-act="close" aria-label="Close">✕</button></div>
    ${reasonText && !s.paid ? `<p class="pro-why">${esc(reasonText)}</p>` : ''}
    ${extra && !s.paid ? `<p><button type="button" data-pro-act="extra">${esc(extra.label)}</button></p>` : ''}
    ${statusBlock(s)}
    <div class="pro-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-pro-act="tab" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
    <div class="pro-body">${body}</div><p class="pro-msg" role="status" aria-live="polite"></p></div>`;
}
async function buy(plan) {
  const email = val('#pro-email').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg('Enter your email first. Your licence key is sent there.', true); dlg.querySelector('#pro-email').focus(); return; }
  const method = cur === 'USD' ? 'card' : plan === 'sprint' ? 'mpesa' : (dlg.querySelector('[name=pro-method]:checked') || {}).value || 'mpesa';
  msg('Opening Paystack…');
  dlg.querySelectorAll('[data-pro-act=buy]').forEach(b => b.disabled = true);
  try {
    const s = LFL.status();
    const r = await fetch('/api/checkout', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({plan, currency: cur, method, email, key: s.paid ? s.key : undefined})});
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Error(j.error || 'Could not start the payment. Please try again.');
    try { localStorage.setItem('lfk-pending', JSON.stringify({ref: j.reference, at: Date.now(), back: location.pathname})); } catch (e) {}
    location.href = j.url;
  } catch (e) { msg(navigator.onLine ? e.message : 'You seem to be offline. Connect and try again.', true); dlg.querySelectorAll('[data-pro-act=buy]').forEach(b => b.disabled = false); }
}
const WHY = {format: 'That is not a LogframeKit licence key. Copy the whole key, starting with LFK1.', signature: 'That key is not valid. Check you copied all of it.',
  expired: 'That key has expired. Buy a new pass or pay for another month.', offline: 'Connect to the internet once to check the key.'};
async function activate() {
  const k = val('#pro-key');
  if (!k.trim()) return msg('Paste your key first.', true);
  msg('Checking…');
  const r = await LFL.activate(k);
  if (r.ok) { tab = 'buy'; draw(); msg('Pro is on. Thank you!'); } else msg(WHY[r.reason] || 'That key did not work.', true);
}
async function recover() {
  const ref = val('#pro-ref').trim();
  if (!ref) return msg('Enter the Paystack reference.', true);
  msg('Looking up your payment…');
  try {
    const r = await fetch('/api/license?reference=' + encodeURIComponent(ref)), j = await r.json().catch(() => ({}));
    if (!r.ok || !j.key) return msg(j.error || 'No key was found for that reference.', true);
    const a = await LFL.activate(j.key);
    if (!a.ok) return msg(WHY[a.reason] || 'The key could not be activated.', true);
    tab = 'buy'; draw(); msg('Key recovered and Pro switched on.' + (j.email ? ` (Payment by ${j.email}.)` : ''));
  } catch (e) { msg('Could not reach the server. Check your connection.', true); }
}
async function refresh(b) {
  b.disabled = true; msg('Checking with Paystack…');
  const r = await LFL.refresh();
  draw(); msg(r.ok ? 'Up to date.' : r.error || 'Could not check right now.', !r.ok);
}
async function open(reason, opts) {
  if (!dlg) build();
  reasonText = REASONS[reason] || reason || ''; extra = opts && opts.extra || null;
  tab = location.hash === '#recover' ? 'recover' : opts && opts.tab || 'buy';
  draw(); if (!dlg.open) dlg.showModal();
  if (!cfg || !cfg.enabled) { cfg = await LFL.getConfig(); if (dlg.open) draw(); }
}
// Returns true when Pro is active; otherwise opens the window explaining why and returns false.
function need(reason, opts) { if (LF.paid()) return true; open(reason, opts); return false; }

// Header badge.
function badge() {
  const nav = document.querySelector('.top nav'); if (!nav) return;
  let b = document.getElementById('probadge');
  if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'probadge'; b.className = 'probadge'; b.addEventListener('click', () => open('')); nav.appendChild(b); }
  const s = LFL.status();
  b.textContent = s.paid ? `Pro · ${s.left} left` : s.reason === 'expired' ? 'Pro ended · Renew' : 'Unlock Pro';
  b.classList.toggle('on', s.paid);
}
window.addEventListener('lfk-plan', () => { badge(); if (dlg && dlg.open) draw(true); });
document.addEventListener('click', e => { const a = e.target.closest('[data-unlock]'); if (a) { e.preventDefault(); open(a.dataset.unlock || ''); } });
badge();
setInterval(badge, 60000);   // keeps the hours/days left up to date
if (location.hash === '#recover') open('', {tab: 'recover'});
return {open, need, badge};
})();
