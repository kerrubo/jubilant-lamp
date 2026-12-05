// Prices are set here on the server. The browser only says which plan it wants,
// so nobody can change the amount they pay. Amounts are in the currency's smallest unit.
export const PLANS = {
  pass:    {name: '30-Day Proposal Pass', days: 30, KES: 50000, USD: 700, regular: {KES: 100000, USD: 1400}},
  monthly: {name: 'Early Bird Monthly',   days: 30, KES: 50000, USD: 900, regular: {KES: 100000, USD: 1500}}
};
export const CURRENCIES = ['KES', 'USD'];
export const GRACE_DAYS = 3;          // card subscriptions: extra days in case a renewal is a little late
export const DAY = 86400;
// Paystack plan codes for card subscriptions (create them in the Paystack dashboard, monthly interval).
export const planCode = cur => process.env['PAYSTACK_PLAN_MONTHLY_' + cur] || '';
