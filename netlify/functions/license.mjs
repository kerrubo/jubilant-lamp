// GET /api/license?reference=...   Returns the licence key for a paid Paystack reference.
// Used by the success page and by "Recover my key". Safe to call repeatedly.
import {paystack} from '../lib/paystack.mjs';
import {keyForTransaction} from '../lib/issue.mjs';
import {json, configured, isRef} from '../lib/http.mjs';

const MSG = {
  not_paid: 'We have not received this payment yet.',
  unknown_plan: 'This payment is not for a LogframeKit plan.',
  amount: 'The amount paid does not match a LogframeKit plan. Please contact support.',
  refunded: 'This payment was refunded, so its key no longer works.',
  no_date: 'Paystack did not return a payment date. Please contact support.'
};
export default async (req) => {
  if (!configured()) return json(503, {error: 'Payments are not switched on yet.'});
  const ref = new URL(req.url).searchParams.get('reference') || '';
  if (!isRef(ref)) return json(400, {error: 'Enter the Paystack reference from your receipt (for example lfk_1a2b3c…).'});
  let tx;
  try { tx = await paystack('/transaction/verify/' + encodeURIComponent(ref)); }
  catch (e) { return json(e.status === 404 || e.status === 400 ? 404 : 502, {error: e.status === 404 || e.status === 400 ? 'No payment was found with that reference.' : 'Could not reach Paystack. Please try again.'}); }
  const r = await keyForTransaction(tx);
  if (r.error) return json(r.pending ? 202 : 402, {error: MSG[r.error] || 'This payment cannot be used.', pending: !!r.pending});
  const mask = e => e ? e.replace(/^(.).*(@.*)$/, '$1***$2') : '';
  return json(200, {key: r.key, plan: r.payload.plan, exp: r.payload.exp, renews: !!r.payload.sub, email: mask(r.email)});
};
export const config = {path: '/api/license'};
