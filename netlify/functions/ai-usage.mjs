// POST /api/ai/usage {key}  →  {enabled, used, limit}
import {verify} from '../lib/license.mjs';
import {used, maxRuns} from '../lib/usage.mjs';
import {aiConfigured} from '../lib/ai.mjs';
import {json, configured} from '../lib/http.mjs';
export default async (req) => {
  if (req.method !== 'POST') return json(405, {error: 'Use POST.'});
  if (!configured() || !aiConfigured()) return json(200, {enabled: false});
  let b; try { b = await req.json(); } catch (e) { return json(400, {error: 'Bad request.'}); }
  const p = verify(b.key);
  if (!p) return json(200, {enabled: true, used: 0, limit: maxRuns(), pro: false});
  try { return json(200, {enabled: true, used: await used(p), limit: maxRuns(), pro: p.exp > Date.now() / 1000}); }
  catch (e) { return json(200, {enabled: true, used: null, limit: maxRuns(), pro: p.exp > Date.now() / 1000}); }
};
export const config = {path: '/api/ai/usage'};
