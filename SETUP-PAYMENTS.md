# Switching on payments (Paystack)

Until these steps are done the site works as normal, and the "Unlock Pro" window says payments open soon. Test everything with Paystack **test** keys first, then switch to live keys.

## 1. Paystack account

1. Sign up at paystack.com and choose Kenya. Complete the business verification (business or personal ID, KRA PIN, bank or M-Pesa settlement details). Live payments only work after Paystack approves the account.
2. Make sure **M-Pesa** and **cards** are enabled under Settings → Preferences → Payment channels. To accept dollars, ask Paystack to enable **USD** for your account.

## 2. Monthly plans (card renewals)

In Paystack: **Products → Plans → Create plan**
- "30-Day Continuous Pro Plan KES": **KES 750**, interval Monthly. Copy its code (starts with `PLN_`).
- "30-Day Continuous Pro Plan USD": **USD 9**, interval Monthly (only once USD is enabled).

Also create the **regular-price** plans used automatically after the founder's offer ends:
- "30-Day Continuous Pro Plan KES (regular)": **KES 1,800**, Monthly → `PAYSTACK_PLAN_MONTHLY_REGULAR_KES`
- "30-Day Continuous Pro Plan USD (regular)": **USD 22**, Monthly → `PAYSTACK_PLAN_MONTHLY_REGULAR_USD`

The launch-plan amounts must be exactly KES 750 and USD 9: the site only issues a key when Paystack charged exactly the plan price (75000 / 900 in Paystack's smallest units). M-Pesa monthly payments do not need a plan: they are one-off payments of KES 750 that add 30 days. The 48-Hour Proposal Sprint Pass (KES 350 / USD 5) is a one-off payment and needs no plan.

Prices live in `netlify/lib/plans.mjs` (founder's launch offer: Sprint KES 350 / USD 5, Pro KES 750 / USD 9 a month; regular KES 800 / USD 12 and KES 1,800 / USD 22). **Founder's launch offer switch (automatic).** The server counts buyers who paid the launch price (one place per email address; only a hash of the address is stored, in Netlify Blobs). After 25, new checkouts are charged the regular prices (KES 800 / USD 12 Sprint, KES 1,800 / USD 22 a month) and the pricing page and Unlock Pro window switch on their own. Founders keep the launch price when they buy again or renew with the same email. Settings: `LAUNCH_LIMIT` (default `25`), `LAUNCH_OFFER=off` to end the offer early. To see the count: `curl -X POST https://YOUR-SITE/api/admin/launch -H "Authorization: Bearer YOUR_ADMIN_TOKEN"`. When the offer has ended, set `"launch_offer": false` in `tools/site_config.json` and run `python3 tools/build_seo.py` so search results show the regular prices.

## 3. Your private signing key

Open `https://YOUR-SITE/tools/keygen.html`, click **Make a new key** and copy the text. Make this key once only: changing it later stops existing customers' keys until they recover them.

## 4. Netlify environment variables

Netlify → your site → **Site configuration → Environment variables → Add a variable**. Mark secrets as secret.

| Name | Value |
|---|---|
| `PAYSTACK_SECRET_KEY` | Paystack → Settings → API Keys & Webhooks → Secret key (`sk_test_…` first, later `sk_live_…`) |
| `LICENSE_PRIVATE_KEY` | The text from keygen.html |
| `PAYSTACK_PLAN_MONTHLY_KES` | The KES plan code (`PLN_…`) |
| `PAYSTACK_PLAN_MONTHLY_USD` | The USD plan code (leave out until USD is enabled) |
| `PAYSTACK_PLAN_MONTHLY_REGULAR_KES` / `_USD` | Plan codes for KES 1,800 / USD 22 monthly, used after the founder's offer |
| `LAUNCH_LIMIT` / `LAUNCH_OFFER` | Optional: founder places (default 25); `off` ends the offer early |
| `SITE_URL` | Your site address without a slash at the end, e.g. `https://logframekit.com` |
| `EMAIL_FROM` | e.g. `LogframeKit <support@yourdomain.com>` |
| `RESEND_API_KEY` | From resend.com after verifying your domain (simplest option) |
| *or* `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Your email provider's SMTP settings, instead of Resend |
| `ADMIN_TOKEN` | Optional: a long random password for the manual "switch off a key" call |

After adding them, go to **Deploys → Trigger deploy → Deploy site** so the functions pick them up.

## 5. Webhook

Paystack → Settings → API Keys & Webhooks → **Webhook URL**: `https://YOUR-SITE/api/paystack-webhook` (set it for both test and live mode). The webhook emails keys, handles card renewals and switches off keys when you refund a payment from the Paystack dashboard.

## 6. Test

1. Open the site, click **Unlock Pro**, buy the pass with a Paystack test card (Paystack shows test card numbers on the checkout page in test mode).
2. You should land on the "Pro is on" page with a key, and receive the email.
3. Try **Recover my key** in another browser with the reference (`lfk_…`).
4. Refund the test payment in Paystack and check the key stops working within a day (or straight away after reopening the Pro window and choosing "Remove", then recovering: recovery refuses refunded payments).

Then replace the test secret key with the live one, update the webhook in live mode, redeploy, and make one small real M-Pesa payment yourself.

## 7. Contact email and policies

Edit `tools/site_config.json` (contact email, business or legal name), run `python3 tools/build_legal.py`, and commit. Have the terms, refund policy and privacy notice checked by a Kenyan advocate before launch. If you register as a data controller with the ODPC or register for VAT, update the pages.

## Refunds and support

- Refund from the Paystack dashboard: the key is switched off automatically by the webhook.
- To switch off a key manually: `curl -X POST https://YOUR-SITE/api/admin/revoke -H "Authorization: Bearer YOUR_ADMIN_TOKEN" -H "content-type: application/json" -d '{"reference":"lfk_…"}'`
- A customer who lost their key: they use **Recover my key** with the Paystack reference from their receipt. You can find it in Paystack → Transactions by searching their email.

## AI drafting from a report (optional, Pro feature)

The "Draft from a report" button sends the document's text to an AI model. It stays switched off until you add a key.

1. Create an account at console.anthropic.com, add billing, and create an API key.
2. In the Anthropic console, set a **monthly spend limit** for the workspace (for example USD 20) as a safety net.
3. In Netlify → Environment variables add:

| Name | Value |
|---|---|
| `ANTHROPIC_API_KEY` | The key from step 1 (mark as secret) |
| `AI_MODEL` | Optional. Default `claude-haiku-5-5` (fast and cheapest) |
| `AI_MAX_RUNS_SPRINT` / `AI_MAX_RUNS_MONTHLY` | Optional. AI drafts per Sprint Pass (default `3`) and per 30-day Pro period (default `12`) |
| `AI_DAILY_CAP` | Optional. Drafts per day for the whole site, default `300` |
| `AI_PROVIDER` / `OPENAI_API_KEY` | Optional alternative: set `AI_PROVIDER=openai`, `OPENAI_API_KEY` and an `AI_MODEL` such as `gpt-4o-mini` |

4. Redeploy. Each draft is checked against the buyer's licence and counted in Netlify Blobs (3 per Sprint Pass, 12 per Pro period); failed drafts are not counted.

Rough cost with Claude Haiku 5.5 (from USD 0.10 per million input tokens and 0.50 per million output tokens): a 15,000-word document is about 20,000 input tokens and a draft about 4,000 output tokens, so roughly USD 0.004 (under KES 1) per draft. Three drafts with a Sprint Pass cost about KES 3 against KES 350, and twelve with a Pro month about KES 12 against KES 750. Check current prices at platform.claude.com/docs/en/about-claude/pricing.

The AI work runs in a background function (`ai-worker-background`), so drafts that take longer than a normal function's time limit still finish.
