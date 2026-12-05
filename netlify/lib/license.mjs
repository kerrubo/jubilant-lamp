// Licence keys: "LFK1.<payload>.<signature>", where the payload is JSON (base64url) and the
// signature is ECDSA P-256 / SHA-256 made with LICENSE_PRIVATE_KEY (kept only on the server).
// The browser checks keys with the matching public key, so valid keys can't be made in the browser.
import crypto from 'node:crypto';

const b64u = buf => Buffer.from(buf).toString('base64url');
let cached = null;
function keys() {
  if (cached) return cached;
  let pem = process.env.LICENSE_PRIVATE_KEY || '';
  if (!pem.includes('BEGIN')) pem = Buffer.from(pem, 'base64').toString('utf8');   // allow base64-encoded PEM
  pem = pem.replace(/\\n/g, '\n');
  const priv = crypto.createPrivateKey(pem);
  const pub = crypto.createPublicKey(priv);
  cached = {priv, pub, jwk: pub.export({format: 'jwk'})};
  return cached;
}
export const publicJwk = () => { const {kty, crv, x, y} = keys().jwk; return {kty, crv, x, y}; };
export function sign(payload) {
  const body = b64u(JSON.stringify(payload));
  const sig = crypto.sign('sha256', Buffer.from('LFK1.' + body), {key: keys().priv, dsaEncoding: 'ieee-p1363'});
  return `LFK1.${body}.${b64u(sig)}`;
}
// Returns the payload if the key is genuine (expired or not), otherwise null.
export function verify(key) {
  if (typeof key !== 'string' || key.length > 2000) return null;
  const m = key.trim().match(/^LFK1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/); if (!m) return null;
  const ok = crypto.verify('sha256', Buffer.from('LFK1.' + m[1]), {key: keys().pub, dsaEncoding: 'ieee-p1363'}, Buffer.from(m[2], 'base64url'));
  if (!ok) return null;
  try { return JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8')); } catch (e) { return null; }
}
