// GET /api/license-config   Public key for checking licence keys in the browser, and whether payments are on.
import {publicJwk} from '../lib/license.mjs';
import {PLANS, TEAM, LAUNCH_BADGE, planCode, aiLimit} from '../lib/plans.mjs';
import {json, configured} from '../lib/http.mjs';
export default async () => {
  if (!configured()) return json(200, {enabled: false});
  let jwk; try { jwk = publicJwk(); } catch (e) { console.error('LICENSE_PRIVATE_KEY is not a valid key'); return json(200, {enabled: false}); }
  return json(200, {enabled: true, jwk, cardMonthly: {KES: !!planCode('KES'), USD: !!planCode('USD')},
    prices: Object.fromEntries(Object.entries(PLANS).map(([k, v]) => [k, {name: v.name, hours: v.secs / 3600, ai: aiLimit(k),
      KES: v.KES / 100, USD: v.USD / 100, regular: {KES: v.regular.KES / 100, USD: v.regular.USD / 100}}])),
    team: {KES: TEAM.KES, USD: TEAM.USD}, badge: LAUNCH_BADGE},
    {'cache-control': 'public, max-age=300'});
};
export const config = {path: '/api/license-config'};
