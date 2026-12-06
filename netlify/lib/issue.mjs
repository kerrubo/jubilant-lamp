// Turns a successful Paystack payment into a signed licence key.
// The same payment always gives the same plan and expiry date, so a key can be recovered at any time
// from its Paystack reference without storing anything.
import {PLANS, DAY, GRACE_DAYS, planCode} from './plans.mjs';
import {paystack} from './paystack.mjs';
import {sign} from './license.mjs';
import {record, allPlanCodes} from './launch.mjs';
import {isRevoked} from './revoked.mjs';

const meta = m => { if (!m) return {}; if (typeof m === 'string') { try { return JSON.parse(m) || {}; } catch (e) { return {}; } } return m; };
const planOf = tx => tx.plan_object && tx.plan_object.plan_code ? tx.plan_object : tx.plan && typeof tx.plan === 'object' ? tx.plan : null;

// Finds the customer's live card subscription to the monthly plan, if any.
export async function findSubscription(customerId, planId) {
  if (!customerId || !planId) return null;
  const subs = await paystack(`/subscription?customer=${encodeURIComponent(customerId)}&plan=${encodeURIComponent(planId)}&perPage=20`).catch(() => []);
  const live = (subs || []).filter(s => ['active', 'non-renewing', 'attention'].includes(s.status) && s.next_payment_date);
  live.sort((a, b) => Date.parse(b.next_payment_date) - Date.parse(a.next_payment_date));
  return live[0] || null;
}

export async function keyForTransaction(tx) {
  if (!tx || tx.status !== 'success') return {error: 'not_paid', pending: !!tx && ['ongoing', 'pending', 'processing', 'queued'].includes(tx.status)};
  const md = meta(tx.metadata), po = planOf(tx), cur = String(tx.currency || '').toUpperCase();
  let plan = md.plan;
  if (!plan && po && allPlanCodes().includes(po.plan_code)) plan = 'monthly';   // card renewals carry the plan, not our metadata
  if (!PLANS[plan]) return {error: 'unknown_plan'};
  // The amount must match the plan exactly, at the launch or the regular price (the server chose which
  // when the payment started); any other amount means a different or tampered payment.
  const amt = Number(tx.amount), launch = PLANS[plan][cur], regular = PLANS[plan].regular[cur];
  if (!launch || (amt !== launch && amt !== regular)) return {error: 'amount'};
  if (await isRevoked(tx.reference)) return {error: 'refunded'};
  const paid = Math.floor(Date.parse(tx.paid_at || tx.paidAt || tx.transaction_date || tx.created_at) / 1000);
  if (!paid) return {error: 'no_date'};
  // Paying early (e.g. renewing a monthly M-Pesa plan, or a second sprint, before it ends) keeps the unused time.
  const prev = Number(md.prev_exp) || 0, start = prev > paid ? prev : paid;
  const payload = {v: 1, ref: tx.reference, plan, ch: tx.channel || '', iat: Math.floor(Date.now() / 1000), exp: start + PLANS[plan].secs};
  if (plan === 'monthly' && po) {
    payload.cus = tx.customer && tx.customer.id; payload.pl = po.id;
    const sub = await findSubscription(payload.cus, payload.pl);
    if (sub) { payload.sub = sub.subscription_code; payload.exp = Math.max(payload.exp, Math.floor(Date.parse(sub.next_payment_date) / 1000) + GRACE_DAYS * DAY); }
  }
  // A successful launch-price payment takes (or keeps) a founder's place.
  if (amt === launch && md.tier !== 'regular') await record(tx.customer && tx.customer.email, tx.reference).catch(e => console.error('launch record', e.message));
  return {key: sign(payload), payload, email: tx.customer && tx.customer.email};
}
