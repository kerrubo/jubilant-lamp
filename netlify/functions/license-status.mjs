// GET /api/license/status?reference=...   Tells the browser whether a key's payment was refunded.
import {isRevoked} from '../lib/revoked.mjs';
import {json, isRef} from '../lib/http.mjs';
export default async (req) => {
  const ref = new URL(req.url).searchParams.get('reference') || '';
  if (!isRef(ref)) return json(400, {error: 'Bad reference.'});
  return json(200, {revoked: await isRevoked(ref)});
};
export const config = {path: '/api/license/status'};
