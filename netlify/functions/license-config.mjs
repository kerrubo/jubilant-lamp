// GET /api/license-config   Public key for checking licence keys in the browser, and whether payments are on.
import {publicJwk} from '../lib/license.mjs';
import {PLANS, TEAM, LAUNCH_BADGE, planCode, aiLimit} from '../lib/plans.mjs';
import {json, configured} from '../lib/http.mjs';
import {status as launchStatus, tierPlanCode} from '../lib/launch.mjs';
export default async () => {
  if (!configured()) return json(200, {enabled: false});
  let jwk; try { jwk = publicJwk(); } catch (e) { console.error('LICENSE_PRIVATE_KEY is not a valid key'); return json(200, {enabled: false}); }
  let launch = {active: false, limit: 0, count: 0, remaining: 0};
  try { launch = await launchStatus(); } catch (e) { console.error('launch store', e.message); }
  // Prices a new buyer pays now: launch prices while founder places remain, regular prices after.
  const now = (v, cur) => (launch.active ? v[cur] : v.regular[cur]) / 100;
  return json(200, {enabled: true, jwk, launch, cardMonthly: {KES: !!tierPlanCode('KES', launch.active ? 'launch' : 'regular'), USD: !!tierPlanCode('USD', launch.active ? 'launch' : 'regular')},
    prices: Object.fromEntries(Object.entries(PLANS).map(([k, v]) => [k, {name: v.name, hours: v.secs / 3600, ai: aiLimit(k),
      KES: now(v, 'KES'), USD: now(v, 'USD'), launchPrice: {KES: v.KES / 100, USD: v.USD / 100}, regular: {KES: v.regular.KES / 100, USD: v.regular.USD / 100}}])),
    team: {KES: TEAM.KES, USD: TEAM.USD}, badge: LAUNCH_BADGE},
    {'cache-control': 'public, max-age=60'});
};
export const config = {path: '/api/license-config'};
