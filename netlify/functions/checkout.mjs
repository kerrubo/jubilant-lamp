// POST /api/checkout  {plan: 'sprint'|'monthly', currency: 'KES'|'USD', method: 'mpesa'|'card', email, key?}
// Starts a Paystack payment and returns the Paystack checkout URL.
import crypto from 'node:crypto';
import {PLANS, CURRENCIES} from '../lib/plans.mjs';
import {priceFor, tierPlanCode} from '../lib/launch.mjs';
import {paystack} from '../lib/paystack.mjs';
import {verify} from '../lib/license.mjs';
import {json, siteUrl, configured, isEmail} from '../lib/http.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json(405, {error: 'Use POST.'});
  if (!configured()) return json(503, {error: 'Payments are not switched on yet. Please try again soon.'});
  let b; try { b = await req.json(); } catch (e) { return json(400, {error: 'Bad request.'}); }
  const plan = b.plan, cur = String(b.currency || '').toUpperCase(), email = String(b.email || '').trim().toLowerCase();
  let method = b.method === 'card' ? 'card' : 'mpesa';
  if (!PLANS[plan]) return json(400, {error: 'Choose a plan.'});
  if (!CURRENCIES.includes(cur)) return json(400, {error: 'Choose KES or USD.'});
  if (!isEmail(email)) return json(400, {error: 'Enter a valid email address. Your licence key and receipt are sent there.'});
  if (cur === 'USD') method = 'card';                      // M-Pesa is KES only
  // Launch or regular price, decided here on the server (see lib/launch.mjs).
  let price;
  try { price = await priceFor(plan, cur, email); } catch (e) { console.error('launch store', e.message); return json(503, {error: 'Payments are briefly unavailable. Please try again in a minute.'}); }
  const metadata = {app: 'logframekit', plan, method, tier: price.tier};
  // Renewing early: keep the unused days of a genuine current key.
  if (b.key) { const p = verify(b.key); if (p && p.exp > Date.now() / 1000) metadata.prev_exp = p.exp; }
  const reference = 'lfk_' + crypto.randomBytes(12).toString('hex');
  const body = {email, currency: cur, reference, callback_url: siteUrl(req) + '/pass-success.html', metadata: JSON.stringify(metadata)};
  if (plan === 'monthly' && method === 'card') {
    const code = tierPlanCode(cur, price.tier);
    if (!code) return json(503, {error: 'Card subscriptions are not set up yet. Please choose M-Pesa or the Sprint Pass.'});
    body.plan = code; body.amount = String(price.amount); body.channels = ['card'];
  } else {
    body.amount = String(price.amount);
    body.channels = cur === 'KES' ? (method === 'card' ? ['card', 'mobile_money'] : ['mobile_money', 'card']) : ['card'];
  }
  try {
    const d = await paystack('/transaction/initialize', {method: 'POST', body});
    return json(200, {url: d.authorization_url, reference: d.reference || reference, amount: price.amount / 100, currency: cur, tier: price.tier});
  } catch (e) {
    console.error('checkout', e.status, e.message);
    return json(502, {error: 'Paystack could not start the payment. Please try again in a moment.'});
  }
};
export const config = {path: '/api/checkout'};
