// Netlify Blobs stores used by the AI feature (usage counts and job results).
// For local tests only, LFK_DEV_MEMORY_STORE=1 swaps in an in-memory store. In production, if Blobs
// cannot be reached the AI feature refuses to run (so usage limits can never be skipped).
import {getStore} from '@netlify/blobs';

const mem = new Map();
function memoryStore(name) {
  const k = key => name + '/' + key;
  return {
    async get(key, o) { const v = mem.get(k(key)); return v === undefined ? null : (o && o.type === 'json' ? JSON.parse(v) : v); },
    async setJSON(key, v) { mem.set(k(key), JSON.stringify(v)); },
    async delete(key) { mem.delete(k(key)); }
  };
}
export function store(name) {
  if (process.env.LFK_DEV_MEMORY_STORE === '1') return memoryStore(name);
  return getStore({name, consistency: 'strong'});
}
