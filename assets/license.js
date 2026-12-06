// Licence keys in the browser. A key is "LFK1.<payload>.<signature>"; the signature is checked with
// the site's public key (from /api/license-config), so keys cannot be made or edited in the browser.
// LF.paid() is true only while a genuine, unexpired key is stored.
window.LFL = (() => {
const KEY = 'lfk-license', JWK = 'lfk-jwk', CHECKED = 'lfk-license-checked';
const ls = {get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} }};
let state = {key: null, p: null, valid: false, reason: 'none'}, config = null;
const now = () => Math.floor(Date.now() / 1000);
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
function parse(key) {
  const m = String(key || '').trim().replace(/\s+/g, '').match(/^LFK1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/);
  if (!m) return null;
  try { return {body: m[1], sig: m[2], p: JSON.parse(new TextDecoder().decode(b64u(m[1])))}; } catch (e) { return null; }
}
async function getConfig(fresh) {
  if (config && !fresh) return config;
  try { const r = await fetch('/api/license-config', {cache: fresh ? 'no-store' : 'default'}); config = r.ok ? await r.json() : {enabled: false}; }
  catch (e) { config = {enabled: false, offline: true}; }
  if (config.jwk) ls.set(JWK, JSON.stringify(config.jwk));
  return config;
}
async function jwk(fresh) {
  if (!fresh) { try { const j = JSON.parse(ls.get(JWK)); if (j && j.x) return j; } catch (e) {} }
  const c = await getConfig(true); return c.jwk || null;
}
async function verifySig(parsed, key) {
  if (!window.crypto || !crypto.subtle) return false;
  const k = await crypto.subtle.importKey('jwk', key, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']);
  return crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, k, b64u(parsed.sig), new TextEncoder().encode('LFK1.' + parsed.body));
}
// Checks a key: {ok, p, reason}. reason: format | signature | expired | offline
async function check(key) {
  const parsed = parse(key);
  if (!parsed || !parsed.p || parsed.p.v !== 1 || !parsed.p.exp) return {ok: false, reason: 'format'};
  let pub = await jwk(false);
  if (!pub) return {ok: false, reason: 'offline', p: parsed.p};
  let good = await verifySig(parsed, pub).catch(() => false);
  if (!good) { pub = await jwk(true); good = pub ? await verifySig(parsed, pub).catch(() => false) : false; }   // the site's key may have changed
  if (!good) return {ok: false, reason: 'signature'};
  if (parsed.p.exp < now()) return {ok: false, reason: 'expired', p: parsed.p};
  return {ok: true, p: parsed.p};
}
function emit() { if (window.LF) LF._paid = state.valid; window.dispatchEvent(new CustomEvent('lfk-plan', {detail: status()})); }
function status() {
  const p = state.p;
  return {paid: state.valid, plan: p && p.plan, exp: p && p.exp, ref: p && p.ref, renews: !!(p && p.cus && p.pl), reason: state.reason,
    daysLeft: p ? Math.max(0, Math.ceil((p.exp - now()) / 86400)) : 0, hoursLeft: p ? Math.max(0, Math.ceil((p.exp - now()) / 3600)) : 0,
    // Short label for what is left: "47h" under two days, otherwise "12d".
    left: p ? ((p.exp - now()) <= 2 * 86400 ? Math.max(0, Math.ceil((p.exp - now()) / 3600)) + 'h' : Math.ceil((p.exp - now()) / 86400) + 'd') : '', key: state.key};
}
async function load() {
  const key = ls.get(KEY);
  if (!key) { state = {key: null, p: null, valid: false, reason: 'none'}; return emit(); }
  const r = await check(key);
  state = {key, p: r.p || (parse(key) || {}).p || null, valid: r.ok, reason: r.ok ? 'ok' : r.reason};
  emit();
  background();
}
async function activate(key) {
  key = String(key || '').trim().replace(/\s+/g, '');
  const r = await check(key);
  if (!r.ok) return r;
  ls.set(KEY, key); state = {key, p: r.p, valid: true, reason: 'ok'}; emit();
  return r;
}
function remove() { ls.del(KEY); state = {key: null, p: null, valid: false, reason: 'none'}; emit(); }
// Card subscriptions get a fresh key near the end of each period. Refunded keys are switched off.
async function refresh() {
  if (!state.key) return {ok: false};
  try {
    const r = await fetch('/api/license/refresh', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({key: state.key})});
    const j = await r.json();
    if (r.ok && j.key) { await activate(j.key); return {ok: true, ...j}; }
    if (j.revoked) remove();
    return {ok: false, error: j.error};
  } catch (e) { return {ok: false, error: 'You seem to be offline. Try again when connected.'}; }
}
async function background() {
  if (!state.p || !navigator.onLine) return;
  const last = Number(ls.get(CHECKED)) || 0;
  if (Date.now() - last < 20 * 3600e3) return;
  ls.set(CHECKED, String(Date.now()));
  try { const r = await fetch('/api/license/status?reference=' + encodeURIComponent(state.p.ref)); if (r.ok && (await r.json()).revoked) { remove(); return; } } catch (e) {}
  const s = status();
  if (s.renews && (s.daysLeft <= 5 || !state.valid)) await refresh();
}
return {load, activate, remove, refresh, status, check, getConfig, parse};
})();
LFL.ready = LFL.load().catch(() => {});
