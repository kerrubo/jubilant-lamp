// Founder's launch offer: the first LAUNCH_LIMIT buyers (default 25) pay the launch prices in plans.mjs;
// after that, new checkouts are charged the regular prices automatically.
//   - A "buyer" is a distinct email address whose payment at the launch price succeeded.
//   - Founders keep the launch price on later purchases and M-Pesa renewals (card subscriptions stay on
//     the launch-price Paystack plan they started on).
//   - LAUNCH_OFFER=off ends the offer at once; LAUNCH_LIMIT changes the number of places.
// Stored in Netlify Blobs ("lfk-launch"). Only hashes of email addresses are kept, never the addresses.
// If several people pay at the same moment as the last place goes, the count can go slightly over the limit.
import crypto from 'node:crypto';
import {store} from './store.mjs';
import {PLANS, planCode} from './plans.mjs';

const S = () => store('lfk-launch');
export const limit = () => Math.max(0, parseInt(process.env.LAUNCH_LIMIT ?? '25', 10) || 0);
const off = () => /^(off|false|0|no|ended)$/i.test(process.env.LAUNCH_OFFER || '');
const hash = email => crypto.createHash('sha256').update('lfk-founder|' + String(email || '').trim().toLowerCase()).digest('hex');

async function read() {
  const s = await S().get('state', {type: 'json'}).catch(() => null);
  return s && Array.isArray(s.buyers) ? s : {buyers: [], refs: []};
}
// {active, limit, count, remaining}
export async function status() {
  const st = await read(), n = st.buyers.length, lim = limit();
  const active = !off() && n < lim;
  return {active, limit: lim, count: n, remaining: active ? lim - n : 0};
}
export async function isFounder(email) { return !!email && (await read()).buyers.includes(hash(email)); }

// The price for a new checkout: {amount, tier: 'launch'|'regular'} in Paystack's smallest unit.
export async function priceFor(plan, cur, email) {
  const P = PLANS[plan];
  if ((await status()).active || await isFounder(email)) return {amount: P[cur], tier: 'launch'};
  return {amount: P.regular[cur], tier: 'regular'};
}
// Paystack plan code for card subscriptions at each tier:
//   launch:  PAYSTACK_PLAN_MONTHLY_KES / _USD          (KES 750 / USD 9)
//   regular: PAYSTACK_PLAN_MONTHLY_REGULAR_KES / _USD  (KES 1,800 / USD 22)
export const tierPlanCode = (cur, tier) => tier === 'launch' ? planCode(cur) : (process.env['PAYSTACK_PLAN_MONTHLY_REGULAR_' + cur] || '');
export const allPlanCodes = () => ['KES', 'USD'].flatMap(c => [tierPlanCode(c, 'launch'), tierPlanCode(c, 'regular')]).filter(Boolean);

// Records a successful launch-price payment (safe to call many times for the same payment).
export async function record(email, ref) {
  if (!email || !ref) return;
  const st = await read();
  if (st.refs.includes(ref)) return;
  const h = hash(email);
  if (!st.buyers.includes(h)) st.buyers.push(h);
  st.refs.push(ref);
  if (st.refs.length > 2000) st.refs = st.refs.slice(-2000);
  await S().setJSON('state', st);
}
