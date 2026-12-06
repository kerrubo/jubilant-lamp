// POST /api/admin/launch   Header: Authorization: Bearer <ADMIN_TOKEN>
// Shows how many founder's-offer places have been taken: {active, limit, count, remaining}.
import crypto from 'node:crypto';
import {status} from '../lib/launch.mjs';
import {json} from '../lib/http.mjs';
export default async (req) => {
  const token = process.env.ADMIN_TOKEN || '', got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (req.method !== 'POST' || token.length < 24 || got.length !== token.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(token))) return json(401, {error: 'Not allowed.'});
  return json(200, await status());
};
export const config = {path: '/api/admin/launch'};
