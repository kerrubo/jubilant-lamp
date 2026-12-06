import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, ''), PORT = 8773;
const {privateKey} = crypto.generateKeyPairSync('ec', {namedCurve: 'P-256'});
Object.assign(process.env, {LICENSE_PRIVATE_KEY: Buffer.from(privateKey.export({type: 'pkcs8', format: 'pem'})).toString('base64'), PAYSTACK_SECRET_KEY: 'sk_test_x', SITE_URL: 'http://localhost:' + PORT, PAYSTACK_PLAN_MONTHLY_KES: 'PLN_kes'});
const TX = {}; const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opt = {}) => {
  const u = new URL(url); if (u.hostname !== 'api.paystack.co') return realFetch(url, opt);
  const ok = d => new Response(JSON.stringify({status: true, data: d}));
  if (u.pathname === '/transaction/initialize') { const b = JSON.parse(opt.body);
    TX[b.reference] = {status: 'success', reference: b.reference, amount: Number(b.amount), currency: b.currency, channel: 'mobile_money', paid_at: new Date().toISOString(), customer: {id: 1, email: b.email}, metadata: b.metadata};
    return ok({authorization_url: `http://localhost:${PORT}/pass-success.html?reference=${b.reference}`, reference: b.reference}); }
  if (u.pathname.startsWith('/transaction/verify/')) { const t = TX[u.pathname.split('/').pop()]; return t ? ok(t) : new Response(JSON.stringify({status: false, message: 'not found'}), {status: 400}); }
  if (u.pathname === '/subscription') return ok([]);
  return new Response('{}', {status: 404});
};
const fns = {};
for (const f of fs.readdirSync(ROOT + '/netlify/functions')) { const m = await import(ROOT + '/netlify/functions/' + f); fns[m.config.path] = m.default; }
const hdr = fs.readFileSync(ROOT + '/_headers', 'utf8').match(/Content-Security-Policy: (.*)/)[1];
const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml'};
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost:' + PORT);
  if (fns[u.pathname]) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await fns[u.pathname](new Request(u, {method: req.method, headers: req.headers, body: req.method === 'GET' ? undefined : Buffer.concat(chunks)}));
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); return;
  }
  let p = path.join(ROOT, decodeURIComponent(u.pathname)); if (p.endsWith('/')) p += 'index.html';
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, {'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'content-security-policy': hdr}); fs.createReadStream(p).pipe(res);
}).listen(PORT, () => console.log('ready'));
