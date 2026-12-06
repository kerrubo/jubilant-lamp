import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const R = new URL('../netlify/functions/', import.meta.url).pathname;
const {privateKey, publicKey} = crypto.generateKeyPairSync('ec', {namedCurve: 'P-256'});
process.env.LICENSE_PRIVATE_KEY = privateKey.export({type: 'pkcs8', format: 'pem'});
process.env.PAYSTACK_SECRET_KEY = 'sk_test_x';
process.env.SITE_URL = 'https://logframekit.example';
process.env.PAYSTACK_PLAN_MONTHLY_KES = 'PLN_kes';
// --- fake Paystack ---
let calls = [], TX = {}, SUBS = [];
globalThis.fetch = async (url, opt = {}) => {
  calls.push({url, opt});
  const u = new URL(url), ok = d => new Response(JSON.stringify({status: true, message: 'ok', data: d}), {status: 200});
  if (u.pathname === '/transaction/initialize') { const b = JSON.parse(opt.body); return ok({authorization_url: 'https://checkout.paystack.com/abc', reference: b.reference}); }
  if (u.pathname.startsWith('/transaction/verify/')) { const t = TX[decodeURIComponent(u.pathname.split('/').pop())]; return t ? ok(t) : new Response(JSON.stringify({status: false, message: 'Transaction reference not found'}), {status: 400}); }
  if (u.pathname === '/subscription') return ok(SUBS);
  return new Response('{}', {status: 404});
};
const req = (path, o = {}) => new Request('https://logframekit.example' + path, o);
const post = (path, body, headers = {}) => req(path, {method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: {'content-type': 'application/json', ...headers}});
const call = async (fn, r) => { const res = await (await import(R + fn)).default(r); return {s: res.status, b: await res.json()}; };
let n = 0; const t = (name, c) => { assert.ok(c, name); console.log('PASS', name); n++; };

// checkout
let r = await call('checkout.mjs', post('/api/checkout', {plan: 'sprint', currency: 'KES', method: 'mpesa', email: 'a@b.co'}));
t('checkout returns Paystack URL', r.s === 200 && r.b.url.startsWith('https://checkout.paystack.com'));
let init = JSON.parse(calls.at(-1).opt.body);
t('server sets the Sprint amount (KES 350 = 35000)', init.amount === '35000' && init.currency === 'KES');
t('M-Pesa offered first', init.channels[0] === 'mobile_money');
t('callback to success page', init.callback_url === 'https://logframekit.example/pass-success.html');
r = await call('checkout.mjs', post('/api/checkout', {plan: 'sprint', currency: 'KES', email: 'a@b.co', amount: 1}));
t('client cannot change the amount', JSON.parse(calls.at(-1).opt.body).amount === '35000');
r = await call('checkout.mjs', post('/api/checkout', {plan: 'monthly', currency: 'USD', method: 'mpesa', email: 'a@b.co'}));
t('USD monthly needs card plan code (not set) -> clear error', r.s === 503);
r = await call('checkout.mjs', post('/api/checkout', {plan: 'monthly', currency: 'KES', method: 'card', email: 'a@b.co'}));
init = JSON.parse(calls.at(-1).opt.body);
t('card monthly uses the plan code', r.s === 200 && init.plan === 'PLN_kes' && init.channels.join() === 'card');
r = await call('checkout.mjs', post('/api/checkout', {plan: 'sprint', currency: 'USD', email: 'a@b.co'}));
t('USD Sprint = $5 card (500)', JSON.parse(calls.at(-1).opt.body).amount === '500');
r = await call('checkout.mjs', post('/api/checkout', {plan: 'gold', currency: 'KES', email: 'a@b.co'}));
t('unknown plan rejected', r.s === 400);
r = await call('checkout.mjs', post('/api/checkout', {plan: 'sprint', currency: 'KES', email: 'not-an-email'}));
t('bad email rejected', r.s === 400);

// licence from a paid M-Pesa pass
const paidAt = '2026-12-05T10:00:00.000Z';
TX.lfk_pass1 = {status: 'success', reference: 'lfk_pass1', amount: 35000, currency: 'KES', channel: 'mobile_money', paid_at: paidAt, customer: {id: 9, email: 'kerubo@example.com'}, metadata: JSON.stringify({app: 'logframekit', plan: 'sprint', method: 'mpesa'})};
r = await call('license.mjs', req('/api/license?reference=lfk_pass1'));
t('paid Sprint Pass gives a key', r.s === 200 && r.b.key.startsWith('LFK1.') && r.b.plan === 'sprint');
t('Sprint key expires 48 hours after payment', r.b.exp === Date.parse(paidAt) / 1000 + 48 * 3600);
t('email masked', r.b.email === 'k***@example.com');
const key1 = r.b.key;
// signature verifies with the public key (as the browser does)
const [, body, sig] = key1.split('.');
t('key signature verifies with public key', crypto.verify('sha256', Buffer.from('LFK1.' + body), {key: publicKey, dsaEncoding: 'ieee-p1363'}, Buffer.from(sig, 'base64url')));
const forged = 'LFK1.' + Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(body, 'base64url')), exp: 4102444800})).toString('base64url') + '.' + sig;
const [, fb, fs] = forged.split('.');
t('edited key (longer expiry) fails verification', !crypto.verify('sha256', Buffer.from('LFK1.' + fb), {key: publicKey, dsaEncoding: 'ieee-p1363'}, Buffer.from(fs, 'base64url')));
r = await call('license.mjs', req('/api/license?reference=lfk_pass1'));
t('recover gives the same plan and expiry', r.s === 200 && r.b.exp === Date.parse(paidAt) / 1000 + 48 * 3600);
TX.lfk_low = {...TX.lfk_pass1, reference: 'lfk_low', amount: 100};
r = await call('license.mjs', req('/api/license?reference=lfk_low'));
t('underpaid amount refused', r.s === 402);
TX.lfk_pend = {...TX.lfk_pass1, reference: 'lfk_pend', status: 'ongoing'};
r = await call('license.mjs', req('/api/license?reference=lfk_pend'));
t('M-Pesa still pending -> 202 pending', r.s === 202 && r.b.pending);
r = await call('license.mjs', req('/api/license?reference=lfk_nope'));
t('unknown reference -> 404', r.s === 404);
r = await call('license.mjs', req('/api/license?reference=<script>'));
t('bad reference format rejected', r.s === 400);
TX.lfk_other = {...TX.lfk_pass1, reference: 'lfk_other', metadata: JSON.stringify({app: 'shop'})};
r = await call('license.mjs', req('/api/license?reference=lfk_other'));
t('payment for something else refused', r.s === 402);

// early M-Pesa monthly renewal keeps unused days
const prevExp = Math.floor(Date.now() / 1000) + 10 * 86400;
const {sign} = await import(new URL('../netlify/lib/license.mjs', import.meta.url).pathname);
const current = sign({v: 1, ref: 'lfk_old', plan: 'monthly', ch: 'mobile_money', iat: 1, exp: prevExp});
r = await call('checkout.mjs', post('/api/checkout', {plan: 'monthly', currency: 'KES', method: 'mpesa', email: 'a@b.co', key: current}));
const md = JSON.parse(JSON.parse(calls.at(-1).opt.body).metadata);
t('early renewal records current expiry', md.prev_exp === prevExp);
TX.lfk_renew = {status: 'success', reference: 'lfk_renew', amount: 75000, currency: 'KES', channel: 'mobile_money', paid_at: new Date().toISOString(), customer: {id: 9, email: 'k@e.com'}, metadata: JSON.stringify(md)};
r = await call('license.mjs', req('/api/license?reference=lfk_renew'));
t('renewal adds 30 days on top of remaining days', r.b.exp === prevExp + 30 * 86400);
const fake = current.slice(0, -4) + 'AAAA';
r = await call('checkout.mjs', post('/api/checkout', {plan: 'monthly', currency: 'KES', method: 'mpesa', email: 'a@b.co', key: fake}));
t('forged key does not add days', !('prev_exp' in JSON.parse(JSON.parse(calls.at(-1).opt.body).metadata)));

// card subscription: key runs to next payment date + grace, refresh works
const next = '2027-01-05T00:00:00.000Z';
SUBS = [{status: 'active', subscription_code: 'SUB_1', next_payment_date: next}];
TX.lfk_card = {status: 'success', reference: 'lfk_card', amount: 75000, currency: 'KES', channel: 'card', paid_at: paidAt, customer: {id: 77, email: 'c@d.com'}, plan: {id: 555, plan_code: 'PLN_kes'}, metadata: JSON.stringify({app: 'logframekit', plan: 'monthly', method: 'card'})};
r = await call('license.mjs', req('/api/license?reference=lfk_card'));
t('card monthly key renews and runs to next payment + 3 days', r.s === 200 && r.b.renews && r.b.exp === Date.parse(next) / 1000 + 3 * 86400);
const next2 = '2027-02-05T00:00:00.000Z'; SUBS = [{status: 'active', subscription_code: 'SUB_1', next_payment_date: next2}];
r = await call('license-refresh.mjs', post('/api/license/refresh', {key: r.b.key}));
t('refresh after renewal extends to the new date', r.s === 200 && r.b.exp === Date.parse(next2) / 1000 + 3 * 86400);
const refreshed = r.b.key;
SUBS = [{status: 'cancelled', subscription_code: 'SUB_1', next_payment_date: next2}];
r = await call('license-refresh.mjs', post('/api/license/refresh', {key: refreshed}));
t('cancelled subscription cannot refresh', r.s === 410);
r = await call('license-refresh.mjs', post('/api/license/refresh', {key: key1}));
t('a Sprint Pass cannot be refreshed', r.s === 409);
r = await call('license-refresh.mjs', post('/api/license/refresh', {key: 'LFK1.abc.def'}));
t('invalid key rejected by refresh', r.s === 400);

// strict amounts and monthly plan
TX.lfk_over = {...TX.lfk_pass1, reference: 'lfk_over', amount: 50000};
r = await call('license.mjs', req('/api/license?reference=lfk_over'));
t('Sprint paid with a different (higher) amount is refused', r.s === 402);
TX.lfk_oldpass = {...TX.lfk_pass1, reference: 'lfk_oldpass', metadata: JSON.stringify({app: 'logframekit', plan: 'pass'})};
r = await call('license.mjs', req('/api/license?reference=lfk_oldpass'));
t('old plan name not accepted', r.s === 402);
TX.lfk_usd = {...TX.lfk_pass1, reference: 'lfk_usd', amount: 500, currency: 'USD', channel: 'card'};
r = await call('license.mjs', req('/api/license?reference=lfk_usd'));
t('USD Sprint (500 cents) accepted', r.s === 200 && r.b.plan === 'sprint');
TX.lfk_month1 = {...TX.lfk_pass1, reference: 'lfk_month1', amount: 75000, metadata: JSON.stringify({app: 'logframekit', plan: 'monthly', method: 'mpesa'})};
r = await call('license.mjs', req('/api/license?reference=lfk_month1'));
t('M-Pesa Pro month (KES 750 = 75000) gives 30 days', r.s === 200 && r.b.plan === 'monthly' && r.b.exp === Date.parse(paidAt) / 1000 + 30 * 86400);
TX.lfk_month2 = {...TX.lfk_month1, reference: 'lfk_month2', amount: 35000};
r = await call('license.mjs', req('/api/license?reference=lfk_month2'));
t('Pro month paid at the Sprint price is refused', r.s === 402);
TX.lfk_monthusd = {...TX.lfk_month1, reference: 'lfk_monthusd', amount: 900, currency: 'USD'};
r = await call('license.mjs', req('/api/license?reference=lfk_monthusd'));
t('USD Pro month (900 cents) accepted', r.s === 200);
r = await call('checkout.mjs', post('/api/checkout', {plan: 'monthly', currency: 'KES', method: 'mpesa', email: 'a@b.co'}));
t('checkout charges KES 750 (75000) for an M-Pesa Pro month', JSON.parse(calls.at(-1).opt.body).amount === '75000');
r = await call('license-config.mjs', req('/api/license-config'));
t('config shows plan names, 48/720 hours and AI limits 3/12, team price', r.b.prices.sprint.hours === 48 && r.b.prices.monthly.hours === 720 && r.b.prices.sprint.ai === 3 && r.b.prices.monthly.ai === 12 && r.b.prices.sprint.KES === 350 && r.b.team.KES === 3000);

// webhook signature
const evt = JSON.stringify({event: 'charge.success', data: TX.lfk_pass1});
const good = crypto.createHmac('sha512', 'sk_test_x').update(evt).digest('hex');
r = await call('paystack-webhook.mjs', post('/api/paystack-webhook', evt, {'x-paystack-signature': good}));
t('webhook with valid signature accepted', r.s === 200);
r = await call('paystack-webhook.mjs', post('/api/paystack-webhook', evt, {'x-paystack-signature': 'a'.repeat(128)}));
t('webhook with bad signature rejected', r.s === 401);
r = await call('paystack-webhook.mjs', post('/api/paystack-webhook', evt));
t('webhook without signature rejected', r.s === 401);
// email via Resend when configured
process.env.EMAIL_FROM = 'LogframeKit <support@x.com>'; process.env.RESEND_API_KEY = 're_x';
const before = calls.length;
await call('paystack-webhook.mjs', post('/api/paystack-webhook', evt, {'x-paystack-signature': good}));
const sent = calls.slice(before).find(c => String(c.url).includes('api.resend.com'));
t('licence email sent through Resend with the key', sent && JSON.parse(sent.opt.body).text.includes('LFK1.'));
r = await call('license-config.mjs', req('/api/license-config'));
t('config publishes the public key only', r.b.enabled && r.b.jwk.x && !r.b.jwk.d);
// admin revoke protected
process.env.ADMIN_TOKEN = 'x'.repeat(32);
r = await call('admin-revoke.mjs', post('/api/admin/revoke', {reference: 'lfk_pass1'}, {authorization: 'Bearer wrong'}));
t('admin revoke needs the token', r.s === 401);
// not configured
delete process.env.PAYSTACK_SECRET_KEY;
r = await call('checkout.mjs', post('/api/checkout', {plan: 'sprint', currency: 'KES', email: 'a@b.co'}));
t('without keys, checkout says payments are off', r.s === 503);
console.log(`\n${n} passed`);
