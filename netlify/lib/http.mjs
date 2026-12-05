export const json = (status, body, extra = {}) => new Response(JSON.stringify(body), {
  status, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra}
});
export const siteUrl = req => (process.env.SITE_URL || process.env.URL || new URL(req.url).origin).replace(/\/$/, '');
export const configured = () => !!(process.env.PAYSTACK_SECRET_KEY && process.env.LICENSE_PRIVATE_KEY);
export const isEmail = s => typeof s === 'string' && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
export const isRef = s => typeof s === 'string' && /^[A-Za-z0-9._=-]{6,100}$/.test(s);
