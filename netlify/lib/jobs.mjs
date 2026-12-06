// AI jobs: the start function creates a job, the background worker fills in the result, and the
// browser collects it once. Jobs hold only the generated logframe (never the document text) and are
// deleted when collected. The worker accepts a job only with a token signed by the server.
import crypto from 'node:crypto';
import {store} from './store.mjs';

const S = () => store('lfk-ai-jobs');
const secret = () => crypto.createHash('sha256').update('lfk-ai-jobs|' + (process.env.LICENSE_PRIVATE_KEY || '')).digest();
export const newJobId = () => crypto.randomBytes(16).toString('hex');
export const isJobId = s => typeof s === 'string' && /^[a-f0-9]{32}$/.test(s);
export const token = job => crypto.createHmac('sha256', secret()).update(job).digest('hex');
export function tokenOk(job, t) {
  const a = Buffer.from(token(job)), b = Buffer.from(String(t || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export const getJob = id => S().get('j:' + id, {type: 'json'});
export const putJob = (id, v) => S().setJSON('j:' + id, v);
export const delJob = id => S().delete('j:' + id);
