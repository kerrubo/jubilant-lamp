// POST /.netlify/functions/generate-from-report  {key, text}
// Starts an AI draft of a logframe and theory of change from a document's text (extracted in the browser).
// Checks the Pro licence and the fair-use limit, then hands the text to the background worker and
// returns {job}. The browser then polls /api/ai/result. The text itself is never stored.
import {verify} from '../lib/license.mjs';
import {isRevoked} from '../lib/revoked.mjs';
import {reserve, release, periodKey} from '../lib/usage.mjs';
import {newJobId, putJob, delJob, token} from '../lib/jobs.mjs';
import {MAX_CHARS, aiConfigured} from '../lib/ai.mjs';
import {json, siteUrl, configured} from '../lib/http.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json(405, {error: 'Use POST.'});
  if (!configured() || !aiConfigured()) return json(503, {error: 'The AI drafting service is not switched on yet.'});
  let b; try { b = await req.json(); } catch (e) { return json(400, {error: 'Bad request.'}); }
  const p = verify(b.key);
  if (!p || p.exp < Date.now() / 1000) return json(402, {error: 'AI drafting is part of LogframeKit Pro. Your Pro key is missing or has expired.'});
  if (await isRevoked(p.ref)) return json(403, {error: 'This payment was refunded, so its key no longer works.'});
  const text = typeof b.text === 'string' ? b.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim() : '';
  if (text.length < 300) return json(400, {error: 'There is not enough text to work from. Upload or paste the full concept note or report (at least a few paragraphs).'});
  if (text.length > MAX_CHARS * 1.05) return json(413, {error: 'The text is too long. Keep it under about 18,000 words.'});
  let r;
  try { r = await reserve(p); } catch (e) { console.error('usage store', e.message); return json(503, {error: 'The AI service is not available right now. Please try again later.'}); }
  if (!r.ok) return json(429, r.reason === 'limit'
    ? {error: `You have used all ${r.limit} AI drafts included in your ${p.plan === 'monthly' ? '30-day Pro plan period' : '48-hour Sprint Pass'}. They reset with your next ${p.plan === 'monthly' ? 'month' : 'pass'}.`, used: r.used, limit: r.limit}
    : {error: 'The AI service is very busy today. Please try again tomorrow.', used: r.used, limit: r.limit});
  const job = newJobId(), usageKey = periodKey(p);
  try {
    await putJob(job, {ref: p.ref, status: 'queued', created: Date.now(), usageKey});
    const w = await fetch(siteUrl(req) + '/.netlify/functions/ai-worker-background', {method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify({job, token: token(job), text: text.slice(0, MAX_CHARS)})});
    if (w.status >= 400) throw new Error('worker ' + w.status);
  } catch (e) {
    console.error('ai start', e.message);
    await release(usageKey).catch(() => {}); await delJob(job).catch(() => {});
    return json(502, {error: 'The AI draft could not be started. Please try again.'});
  }
  return json(202, {job, used: r.used, limit: r.limit});
};
