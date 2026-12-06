// POST /api/ai/result {key, job}  →  {status: queued|running|done|error, result?, error?}
// Only the licence that started a job can collect it; a finished job is deleted once collected.
import {verify} from '../lib/license.mjs';
import {release} from '../lib/usage.mjs';
import {getJob, delJob, putJob, isJobId} from '../lib/jobs.mjs';
import {json} from '../lib/http.mjs';

const STALE = 15 * 60 * 1000;
export default async (req) => {
  if (req.method !== 'POST') return json(405, {error: 'Use POST.'});
  let b; try { b = await req.json(); } catch (e) { return json(400, {error: 'Bad request.'}); }
  const p = verify(b.key);
  if (!p || !isJobId(b.job)) return json(400, {error: 'Bad request.'});
  const job = await getJob(b.job).catch(() => null);
  if (!job || job.ref !== p.ref) return json(404, {error: 'This draft was not found. It may already have been collected.'});
  if ((job.status === 'queued' || job.status === 'running') && Date.now() - job.created > STALE) {
    await release(job.usageKey).catch(() => {}); await putJob(b.job, {ref: job.ref, status: 'error', error: 'The AI took too long. Your draft was not counted; please try again.', created: job.created});
    return json(200, {status: 'error', error: 'The AI took too long. Your draft was not counted; please try again.'});
  }
  if (job.status === 'done' || job.status === 'error') await delJob(b.job).catch(() => {});
  return json(200, {status: job.status, result: job.result, error: job.error, truncated: job.truncated});
};
export const config = {path: '/api/ai/result'};
