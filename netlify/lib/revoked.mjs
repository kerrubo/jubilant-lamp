// Refunded payments are listed in Netlify Blobs so their keys stop working.
// If Blobs is unavailable (e.g. local testing), the list is treated as empty.
async function store() {
  try { const {getStore} = await import('@netlify/blobs'); return getStore('lfk-revoked'); } catch (e) { return null; }
}
export async function isRevoked(ref) { const s = await store(); if (!s || !ref) return false; try { return !!(await s.get(ref)); } catch (e) { return false; } }
export async function revoke(ref, why) { const s = await store(); if (s && ref) await s.set(ref, JSON.stringify({why, at: new Date().toISOString()})); }
