// Sends the licence key by email. Works with Resend (RESEND_API_KEY) or any SMTP server
// (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS). EMAIL_FROM sets the sender, e.g.
// "LogframeKit <support@yourdomain.com>". With neither configured, nothing is sent.
import {PLANS} from './plans.mjs';
const PLAN_NAMES = Object.fromEntries(Object.entries(PLANS).map(([k, v]) => [k, v.name]));
const fmt = ts => new Date(ts * 1000).toLocaleString('en-GB', {day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi', timeZoneName: 'short'});
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

export function keyEmail({key, payload, site}) {
  const plan = PLAN_NAMES[payload.plan] || 'LogframeKit Pro', until = fmt(payload.exp);
  const renew = payload.plan === 'monthly' && payload.sub ? 'Your card subscription renews automatically. You can cancel it at any time from the link in your Paystack receipt.'
    : payload.plan === 'monthly' ? 'M-Pesa payments do not renew automatically. To keep Pro, pay again before the date above; unused days carry over.'
    : 'This Sprint Pass lasts 48 hours and does not renew. Buy another pass whenever you need one.';
  const subject = `Your LogframeKit licence key (${plan})`;
  const text = `Thank you for buying ${plan}.\n\nYour licence key:\n${key}\n\nPro is active until ${until}.\n${renew}\n\nTo activate: open ${site}/generator.html, click "Unlock Pro", choose "I have a key" and paste the key.\nLost this email? Recover your key at ${site}/generator.html#recover with your Paystack reference: ${payload.ref}\n\nQuestions: reply to this email.\nLogframeKit`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#0b0b10;max-width:560px">
<p>Thank you for buying <strong>${esc(plan)}</strong>.</p><p>Your licence key:</p>
<p style="font-family:monospace;font-size:13px;background:#eafaf2;border:1px solid #7fd3a8;padding:12px;border-radius:8px;word-break:break-all">${esc(key)}</p>
<p>Pro is active until <strong>${esc(until)}</strong>.<br>${esc(renew)}</p>
<p>To activate: open <a href="${esc(site)}/generator.html">the logframe builder</a>, click <strong>Unlock Pro</strong>, choose <strong>I have a key</strong> and paste the key.</p>
<p style="color:#555">Lost this email? You can recover your key on the site with your Paystack reference: <strong>${esc(payload.ref)}</strong></p>
<p>Questions? Just reply to this email.<br>LogframeKit</p></div>`;
  return {subject, text, html};
}

export async function sendEmail(to, {subject, text, html}) {
  const from = process.env.EMAIL_FROM;
  if (!to || !from) return {sent: false, reason: 'not configured'};
  if (process.env.RESEND_API_KEY) {
    const r = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'content-type': 'application/json'},
      body: JSON.stringify({from, to: [to], subject, text, html, reply_to: process.env.EMAIL_REPLY_TO || undefined})});
    return {sent: r.ok, reason: r.ok ? '' : 'resend ' + r.status};
  }
  if (process.env.SMTP_HOST) {
    const nodemailer = (await import('nodemailer')).default;
    const t = nodemailer.createTransport({host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? {user: process.env.SMTP_USER, pass: process.env.SMTP_PASS} : undefined});
    await t.sendMail({from, to, subject, text, html, replyTo: process.env.EMAIL_REPLY_TO || undefined});
    return {sent: true};
  }
  return {sent: false, reason: 'no email provider configured'};
}
