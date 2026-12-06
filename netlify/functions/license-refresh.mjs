// POST /api/license/refresh {key}   For card subscriptions: returns a new key that runs to the next
// payment date (plus a few days' grace) while the subscription is live.
import {verify, sign} from '../lib/license.mjs';
import {findSubscription} from '../lib/issue.mjs';
import {isRevoked} from '../lib/revoked.mjs';
import {GRACE_DAYS, DAY} from '../lib/plans.mjs';
import {json, configured} from '../lib/http.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json(405, {error: 'Use POST.'});
  if (!configured()) return json(503, {error: 'Payments are not switched on yet.'});
  let b; try { b = await req.json(); } catch (e) { return json(400, {error: 'Bad request.'}); }
  const p = verify(b.key);
  if (!p) return json(400, {error: 'That licence key is not valid.'});
  if (await isRevoked(p.ref)) return json(403, {error: 'This payment was refunded, so its key no longer works.', revoked: true});
  if (!p.cus || !p.pl) return json(409, {error: p.plan === 'sprint' ? 'Sprint passes do not renew. Buy another pass when you need one.' : 'M-Pesa monthly plans renew when you pay again. Use "Pay for another month" to extend.'});
  const sub = await findSubscription(p.cus, p.pl);
  if (!sub) return json(410, {error: 'Your card subscription has ended. You can start a new one any time.'});
  const exp = Math.max(p.exp, Math.floor(Date.parse(sub.next_payment_date) / 1000) + GRACE_DAYS * DAY);
  const np = {...p, sub: sub.subscription_code, exp, iat: Math.floor(Date.now() / 1000)};
  return json(200, {key: sign(np), plan: np.plan, exp, renews: sub.status === 'active'});
};
export const config = {path: '/api/license/refresh'};
