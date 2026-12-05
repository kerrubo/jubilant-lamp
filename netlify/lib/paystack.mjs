// Minimal Paystack API client. The secret key stays on the server (environment variable).
const API = 'https://api.paystack.co';
export async function paystack(path, {method = 'GET', body} = {}) {
  const res = await fetch(API + path, {
    method, headers: {authorization: 'Bearer ' + process.env.PAYSTACK_SECRET_KEY, 'content-type': 'application/json'},
    body: body ? JSON.stringify(body) : undefined
  });
  let data = null; try { data = await res.json(); } catch (e) {}
  if (!res.ok || !data || data.status !== true) { const err = new Error((data && data.message) || 'Paystack request failed'); err.status = res.status; err.data = data; throw err; }
  return data.data;
}
