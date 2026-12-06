// Prices are set here on the server. The browser only says which plan it wants,
// so nobody can change the amount they pay. Amounts are in the currency's smallest unit
// (KES 350 = 35000, USD 5 = 500). Paystack must charge exactly these amounts (see issue.mjs).
//   secs: how long a key lasts from payment.  ai: AI report-to-logframe drafts per key period.
export const HOUR = 3600, DAY = 86400;
export const PLANS = {
  sprint:  {name: '48-Hour Proposal Sprint Pass', short: '48-Hour Sprint Pass', secs: 48 * HOUR, ai: 3,  KES: 35000, USD: 500, regular: {KES: 80000,  USD: 1200}},
  monthly: {name: '30-Day Continuous Pro Plan',   short: '30-Day Pro Plan',     secs: 30 * DAY,  ai: 12, KES: 75000, USD: 900, regular: {KES: 180000, USD: 2200}}
};
// Shown on the pricing page only (no online checkout): "Contact us for a team pack".
export const TEAM = {name: 'NGO Team / Organization', KES: 3000, USD: 35};
export const LAUNCH_BADGE = "Founder's Launch Offer — First 25 Buyers Only";
export const CURRENCIES = ['KES', 'USD'];
export const GRACE_DAYS = 3;          // card subscriptions: extra days in case a renewal is a little late
// Paystack plan codes for card subscriptions (create them in the Paystack dashboard: KES 750 and USD 9, monthly interval).
export const planCode = cur => process.env['PAYSTACK_PLAN_MONTHLY_' + cur] || '';
// AI drafts allowed per key period; can be changed with AI_MAX_RUNS_SPRINT / AI_MAX_RUNS_MONTHLY.
export const aiLimit = plan => Math.max(0, parseInt(process.env['AI_MAX_RUNS_' + String(plan).toUpperCase()]) || (PLANS[plan] ? PLANS[plan].ai : 0));
