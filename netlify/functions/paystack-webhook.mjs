// POST /api/paystack-webhook   Set this URL in Paystack: Settings → API Keys & Webhooks.
// Checks Paystack's signature, emails licence keys after payments and renewals, and
// switches off keys for refunded payments.
import crypto from 'node:crypto';
import {keyForTransaction} from '../lib/issue.mjs';
import {keyEmail, sendEmail} from '../lib/email.mjs';
import {revoke} from '../lib/revoked.mjs';
import {json, siteUrl, configured} from '../lib/http.mjs';

export function validSignature(raw, header, secret) {
  if (!header || !secret) return false;
  const expected = crypto.createHmac('sha512', secret).update(raw).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(String(header));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export default async (req) => {
  if (req.method !== 'POST') return json(405, {error: 'Use POST.'});
  if (!configured()) return json(503, {error: 'Not configured.'});
  const raw = await req.text();
  if (!validSignature(raw, req.headers.get('x-paystack-signature'), process.env.PAYSTACK_SECRET_KEY)) return json(401, {error: 'Bad signature.'});
  let ev; try { ev = JSON.parse(raw); } catch (e) { return json(400, {error: 'Bad JSON.'}); }
  try {
    if (ev.event === 'charge.success') {
      const r = await keyForTransaction(ev.data);
      if (r.key && r.email) {
        const out = await sendEmail(r.email, keyEmail({key: r.key, payload: r.payload, site: siteUrl(req)}));
        if (!out.sent) console.log('licence email not sent:', out.reason);
      }
    } else if (ev.event === 'refund.processed') {
      const ref = ev.data && (ev.data.transaction_reference || (ev.data.transaction && ev.data.transaction.reference));
      if (ref) await revoke(ref, 'refund');
    }
  } catch (e) { console.error('webhook', ev.event, e.message); }
  return json(200, {ok: true});   // always acknowledge so Paystack does not keep retrying
};
export const config = {path: '/api/paystack-webhook'};
