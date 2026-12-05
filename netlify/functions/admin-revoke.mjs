// POST /api/admin/revoke {reference}   Header: Authorization: Bearer <ADMIN_TOKEN>
// Manually switches off the key for a payment (e.g. after a refund made outside Paystack's webhook).
import crypto from 'node:crypto';
import {revoke} from '../lib/revoked.mjs';
import {json, isRef} from '../lib/http.mjs';
export default async (req) => {
  const token = process.env.ADMIN_TOKEN || '', got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (req.method !== 'POST' || token.length < 24 || got.length !== token.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(token))) return json(401, {error: 'Not allowed.'});
  let b; try { b = await req.json(); } catch (e) { return json(400, {error: 'Bad request.'}); }
  if (!isRef(b.reference)) return json(400, {error: 'Bad reference.'});
  await revoke(b.reference, b.reason || 'manual');
  return json(200, {ok: true, revoked: b.reference});
};
export const config = {path: '/api/admin/revoke'};
