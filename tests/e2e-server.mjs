import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, ''), PORT = 8773;
const {privateKey} = crypto.generateKeyPairSync('ec', {namedCurve: 'P-256'});
Object.assign(process.env, {ANTHROPIC_API_KEY: 'sk-ant-test', LFK_DEV_MEMORY_STORE: '1', LICENSE_PRIVATE_KEY: Buffer.from(privateKey.export({type: 'pkcs8', format: 'pem'})).toString('base64'), PAYSTACK_SECRET_KEY: 'sk_test_x', SITE_URL: 'http://localhost:' + PORT, PAYSTACK_PLAN_MONTHLY_KES: 'PLN_kes'});
const TX = {}; const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opt = {}) => {
  const u = new URL(url);
  if (u.hostname === 'api.anthropic.com') return fakeClaude(JSON.parse(opt.body));
  if (u.hostname !== 'api.paystack.co') return realFetch(url, opt);
  const ok = d => new Response(JSON.stringify({status: true, data: d}));
  if (u.pathname === '/transaction/initialize') { const b = JSON.parse(opt.body);
    TX[b.reference] = {status: 'success', reference: b.reference, amount: Number(b.amount), currency: b.currency, channel: 'mobile_money', paid_at: new Date().toISOString(), customer: {id: 1, email: b.email}, metadata: b.metadata};
    return ok({authorization_url: `http://localhost:${PORT}/pass-success.html?reference=${b.reference}`, reference: b.reference}); }
  if (u.pathname.startsWith('/transaction/verify/')) { const t = TX[u.pathname.split('/').pop()]; return t ? ok(t) : new Response(JSON.stringify({status: false, message: 'not found'}), {status: 400}); }
  if (u.pathname === '/subscription') return ok([]);
  return new Response('{}', {status: 404});
};
// Simulated Claude: answers with a save_logframe tool call built from the document. Test words in the text
// trigger failures: FAILTEST (server error), LONGTEST (answer cut short).
export const AI_CALLS = [];
globalThis.AI_CALLS = AI_CALLS;
async function fakeClaude(body) {
  AI_CALLS.push({model: body.model, tool_choice: body.tool_choice, chars: body.messages[0].content.length, system: body.system.slice(0, 60)});
  await new Promise(ok => setTimeout(ok, 1200));
  const doc = body.messages[0].content;
  if (doc.includes('FAILTEST')) return new Response(JSON.stringify({type: 'error', error: {type: 'overloaded_error'}}), {status: 529});
  const ind = (t, b, tg, v) => ({indicator: t, baseline: b, target: tg, means_of_verification: v});
  const input = {title: 'Kilifi Girls Education Project', sector: 'edu', location: 'Kilifi County', duration: '3 years', target_group: 'girls aged 10-17', beneficiaries: '4,500',
    goal: 'Girls in Kilifi County complete primary and secondary education', goal_indicators: [ind('Secondary school completion rate for girls', '41%', '60%', 'County education statistics')], goal_assumptions: ['National education policy remains supportive'],
    two_level: true,
    long_term_outcomes: [{ref: 'L1', statement: 'Increased retention of girls in school', indicators: [ind('Dropout rate among girls', '12%', '5%', 'School records')], assumptions: []},
                         {ref: 'L2', statement: 'Improved learning outcomes for girls', indicators: [ind('% of girls reaching minimum proficiency in reading', '35%', 'about half', 'Learning assessment')], assumptions: []}],
    outcomes: [{statement: 'Safer and more girl-friendly schools', long_term_outcome_ref: 'L1', indicators: [ind('% of schools meeting girl-friendly standards', 'To be set at baseline', '80%', 'School audit')], assumptions: ['Head teachers support changes'],
      outputs: [{statement: 'Gender-separated latrines built', indicators: [ind('Number of latrine blocks built', '0', '30', 'Completion certificates')], assumptions: [], activities: ['Assess school sanitation', 'Construct latrine blocks', 'Train school WASH clubs']}]},
     {statement: 'Improved teaching quality in target schools', long_term_outcome_ref: 'L2', indicators: [ind('% of teachers using learner-centred methods', '20%', '65%', 'Classroom observation')], assumptions: [],
      outputs: [{statement: 'Teachers trained in gender-responsive pedagogy', indicators: [ind('Number of teachers trained', '0', '240', 'Training records')], assumptions: ['Teachers are released for training'], activities: ['Develop training modules', 'Run teacher training']}]}],
    theory_of_change: {narrative: 'Many girls in Kilifi leave school early because schools are unsafe and teaching does not meet their needs. The project makes schools safer and improves teaching so that girls stay and learn.',
      pathways: ['If schools are safer, then girls attend more regularly because they feel protected.', 'If teachers use learner-centred methods, then girls learn more because lessons engage them.'],
      assumptions: ['Families value girls\' education', 'County funding for schools continues']},
    notes: ['No baseline was found for school standards.']};
  return new Response(JSON.stringify({content: [{type: 'tool_use', name: 'save_logframe', input}], stop_reason: doc.includes('LONGTEST') ? 'max_tokens' : 'tool_use', usage: {input_tokens: 12000, output_tokens: 2500}}));
}
const fns = {};
for (const f of fs.readdirSync(ROOT + '/netlify/functions')) {
  const m = await import(ROOT + '/netlify/functions/' + f), name = f.replace(/\.mjs$/, '');
  const h = m.config && m.config.background ? req => { m.default(req).catch(e => console.error(e)); return new Response('', {status: 202}); } : m.default;
  if (m.config && m.config.path) fns[m.config.path] = h; else fns['/.netlify/functions/' + name] = h;
}
const hdr = fs.readFileSync(ROOT + '/_headers', 'utf8').match(/Content-Security-Policy: (.*)/)[1];
const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml'};
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost:' + PORT);
  if (u.pathname === '/__test/env') { for (const [k, v] of u.searchParams) { if (v === '') delete process.env[k]; else process.env[k] = v; } res.writeHead(200); res.end('ok'); return; }
  if (u.pathname === '/__test/ai-calls') { res.writeHead(200, {'content-type': 'application/json'}); res.end(JSON.stringify(AI_CALLS)); return; }
  if (fns[u.pathname]) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await fns[u.pathname](new Request(u, {method: req.method, headers: req.headers, body: req.method === 'GET' ? undefined : Buffer.concat(chunks)}));
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); return;
  }
  let p = path.join(ROOT, decodeURIComponent(u.pathname)); if (p.endsWith('/')) p += 'index.html';
  // Like Netlify: /page serves page.html.
  if (!path.extname(p) && fs.existsSync(p + '.html')) p += '.html';
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, {'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'content-security-policy': hdr}); fs.createReadStream(p).pipe(res);
}).listen(PORT, () => console.log('ready'));
