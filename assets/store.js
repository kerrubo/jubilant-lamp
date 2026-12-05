// Project storage in this browser.
// Uses IndexedDB (one record per project). Falls back to localStorage (one key per project),
// then to memory only. Old data (one big "lfk-projects" key) is migrated and never deleted,
// and a damaged save is kept aside instead of being overwritten.
window.LFS = (() => {
const DB = 'logframekit', STORE = 'projects', LS_PREFIX = 'lfk-p:';
let db = null, mode = 'memory';
const mem = new Map();
const chan = 'BroadcastChannel' in window ? new BroadcastChannel('lfk') : null;

const lsOk = (() => { try { const k = '__lfk_test'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; } })();
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { localStorage.setItem(k, v); };   // throws when full: callers handle it

function openDb() {
  return new Promise((ok, no) => {
    if (!('indexedDB' in window)) return no(new Error('no idb'));
    let req;
    try { req = indexedDB.open(DB, 1); } catch (e) { return no(e); }
    req.onupgradeneeded = () => { const d = req.result; if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, {keyPath: 'id'}); };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(req.error);
    req.onblocked = () => no(new Error('blocked'));
    setTimeout(() => no(new Error('timeout')), 4000);
  });
}
const tx = (m, fn) => new Promise((ok, no) => {
  const t = db.transaction(STORE, m), s = t.objectStore(STORE); let out;
  Promise.resolve(fn(s, v => out = v)).catch(no);
  t.oncomplete = () => ok(out); t.onerror = () => no(t.error); t.onabort = () => no(t.error || new Error('aborted'));
});
const reqP = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

async function init() {
  try { db = await openDb(); mode = 'idb'; }
  catch (e) { mode = lsOk ? 'local' : 'memory'; }
  await migrateLegacy();
  return mode;
}

// Moves projects saved by earlier versions into the new storage, once.
async function migrateLegacy() {
  if (!lsOk || lsGet('lfk-migrated-v2')) return;
  const found = [];
  const raw = lsGet('lfk-projects');
  if (raw) {
    try { const all = JSON.parse(raw); for (const [id, r] of Object.entries(all || {})) if (r && r.data) found.push({data: r.data, updated: r.updated || Date.now()}); }
    catch (e) { try { lsSet('lfk-projects-damaged-backup', raw); } catch (e2) {} }
  }
  const single = lsGet('lfg-site');
  if (single && !found.length) { try { const d = JSON.parse(single); if (d && d.ocs) found.push({data: d, updated: Date.now()}); } catch (e) {} }
  for (const r of found) { const p = LFP.normalize(r.data); await put(LFP.uid('p'), p, null, r.updated); }
  try { lsSet('lfk-migrated-v2', '1'); } catch (e) {}
}

async function list() {
  let recs = [];
  if (mode === 'idb') recs = await tx('readonly', (s, set) => reqP(s.getAll()).then(set));
  else if (mode === 'local') { try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(LS_PREFIX)) { try { recs.push(JSON.parse(localStorage.getItem(k))); } catch (e) {} } } } catch (e) {} }
  else recs = [...mem.values()];
  return (recs || []).filter(r => r && r.id && r.data).sort((a, b) => (b.updated || 0) - (a.updated || 0));
}
async function get(id) {
  if (mode === 'idb') return tx('readonly', (s, set) => reqP(s.get(id)).then(set));
  if (mode === 'local') { const v = lsGet(LS_PREFIX + id); try { return v ? JSON.parse(v) : undefined; } catch (e) { return undefined; } }
  return mem.get(id);
}
// Saves a project. expectRev: the revision this tab last saw (null for new projects).
// Rejects with {conflict: true, theirs} if another tab saved a newer revision in the meantime,
// and with {full: true} when the browser's storage is full.
async function put(id, data, expectRev, updated) {
  const write = async () => {
    const old = await get(id);
    if (old && expectRev !== null && expectRev !== undefined && old.rev !== expectRev) throw {conflict: true, theirs: old};
    const rec = {id, data, updated: updated || Date.now(), rev: (old ? old.rev || 0 : 0) + 1};
    if (mode === 'idb') await tx('readwrite', s => reqP(s.put(rec)));
    else if (mode === 'local') lsSet(LS_PREFIX + id, JSON.stringify(rec));
    else mem.set(id, rec);
    if (chan) chan.postMessage({type: 'saved', id, rev: rec.rev});
    return rec;
  };
  try { return await write(); }
  catch (e) {
    if (e && e.conflict) throw e;
    const full = e && (e.name === 'QuotaExceededError' || e.code === 22 || /quota|full|space/i.test(String(e.message || e)));
    throw {full, error: e};
  }
}
async function del(id) {
  const old = await get(id);
  if (mode === 'idb') await tx('readwrite', s => reqP(s.delete(id)));
  else if (mode === 'local') { try { localStorage.removeItem(LS_PREFIX + id); } catch (e) {} }
  else mem.delete(id);
  if (chan) chan.postMessage({type: 'deleted', id});
  return old;
}
const current = id => { if (id === undefined) return lsGet('lfk-current'); try { lsSet('lfk-current', id); } catch (e) {} };
const onMessage = fn => { if (chan) chan.onmessage = e => fn(e.data || {}); };

return {init, list, get, put, del, current, onMessage, mode: () => mode};
})();
