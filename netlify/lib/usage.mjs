// Fair-use limits for the AI feature, stored in Netlify Blobs.
//   Per licence period: AI_MAX_RUNS drafts (default 10). A period is one paid pass or one paid month:
//   the key changes when a new period is paid for, so the count starts again.
//   Whole site per day: AI_DAILY_CAP drafts (default 300), a safety net for API spending.
// A failed draft gives its run back.
import crypto from 'node:crypto';
import {store} from './store.mjs';

export const maxRuns = () => Math.max(1, parseInt(process.env.AI_MAX_RUNS) || 10);
const dailyCap = () => Math.max(1, parseInt(process.env.AI_DAILY_CAP) || 300);
export const periodKey = p => 'k:' + crypto.createHash('sha256').update(`${p.ref}|${p.exp}`).digest('hex').slice(0, 32);
const dayKey = () => 'd:' + new Date().toISOString().slice(0, 10);
const S = () => store('lfk-ai-usage');

export async function used(p) { const r = await S().get(periodKey(p), {type: 'json'}); return (r && r.n) || 0; }
// Reserves one run. Returns {ok, used, limit, reason}.
export async function reserve(p) {
  const s = S(), k = periodKey(p), d = dayKey();
  const [cur, day] = await Promise.all([s.get(k, {type: 'json'}), s.get(d, {type: 'json'})]);
  const n = (cur && cur.n) || 0, dn = (day && day.n) || 0;
  if (n >= maxRuns()) return {ok: false, used: n, limit: maxRuns(), reason: 'limit'};
  if (dn >= dailyCap()) return {ok: false, used: n, limit: maxRuns(), reason: 'busy'};
  await Promise.all([s.setJSON(k, {n: n + 1, exp: p.exp}), s.setJSON(d, {n: dn + 1})]);
  return {ok: true, used: n + 1, limit: maxRuns()};
}
export async function release(key) {
  if (!key) return;
  const s = S(), cur = await s.get(key, {type: 'json'});
  if (cur && cur.n > 0) await s.setJSON(key, {...cur, n: cur.n - 1});
}
