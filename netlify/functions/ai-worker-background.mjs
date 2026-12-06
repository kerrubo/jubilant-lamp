// Background worker (Netlify runs files ending in -background for up to 15 minutes).
// Called only by generate-from-report with a signed job token. Sends the text to the AI provider,
// validates the answer and stores the draft for the browser to collect. Never logs or stores the text.
import {draft, clean} from '../lib/ai.mjs';
import {release} from '../lib/usage.mjs';
import {getJob, putJob, isJobId, tokenOk} from '../lib/jobs.mjs';

export default async (req) => {
  let b; try { b = await req.json(); } catch (e) { return new Response('', {status: 400}); }
  if (!isJobId(b.job) || !tokenOk(b.job, b.token) || typeof b.text !== 'string') return new Response('', {status: 401});
  const job = await getJob(b.job);
  if (!job || job.status !== 'queued') return new Response('', {status: 409});
  await putJob(b.job, {...job, status: 'running', started: Date.now()});
  const fail = async (msg, refund = true) => { if (refund) await release(job.usageKey).catch(() => {}); await putJob(b.job, {ref: job.ref, status: 'error', error: msg, created: job.created}); };
  try {
    const t0 = Date.now(), r = await draft(b.text);
    const data = clean(r.data);
    console.log('ai draft', {ms: Date.now() - t0, usage: r.usage, ok: !!data, truncated: r.truncated});
    if (!data) return await fail('The AI could not find a project in this document. Try a concept note or proposal with clear objectives.'), new Response('');
    await putJob(b.job, {ref: job.ref, status: 'done', result: data, created: job.created, truncated: !!r.truncated});
  } catch (e) {
    console.error('ai worker', e.name, e.status || '', e.message.slice(0, 120));
    await fail(e.name === 'AbortError' ? 'The AI took too long. Please try again, or use a shorter document.' : 'The AI service had a problem. Your draft was not counted; please try again.');
  }
  return new Response('');
};
export const config = {background: true};
