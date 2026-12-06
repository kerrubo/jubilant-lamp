# LogframeKit website

A static website plus a few small Netlify Functions for payments. There is no database: projects are saved in each visitor's browser, and Pro licence keys are digitally signed so the server does not need to store them.
Hosted on Netlify from the GitHub repository `kerrubo/jubilant-lamp` (branch `main`): every change pushed to `main` goes live within a minute or two.

**Switching on payments:** follow [SETUP-PAYMENTS.md](SETUP-PAYMENTS.md).

## What's in the folder

| File | What it is |
|---|---|
| `index.html` | Home page: features, sectors, pricing, questions |
| `generator.html` + `assets/generator.js` | The logframe builder |
| `theory-of-change.html` | Theory of change only (same builder code in "toc" mode). Projects are shared with the logframe builder |
| `assets/project.js` | Project format (version 2, stable IDs), upgrades old saves and backup files |
| `assets/store.js` | Saves projects in the browser (IndexedDB, falling back to localStorage), handles several open tabs and full storage |
| `assets/export.js` + `assets/vendor/` | Word (.docx), Excel (.xlsx) and PDF downloads (docx, ExcelJS, jsPDF + AutoTable, loaded only when needed) |
| `assets/importer.js` | **Importer (parsing only).** Reads a logframe from .xlsx (ExcelJS) or .docx (built-in unzip + XML), finds the header row and levels, and returns a project plus a report. Size, zip and structure limits are in `LIMITS` at the top |
| `assets/import-ui.js` | Import preview & confirm window, and the sample Excel template download |
| `assets/workplan.js` | **Work plan (Gantt).** Model and on-screen editor; timings stored in `project.plan` (months), matched to activity lines by text |
| `assets/export-kit.js` | Shared helpers for the Pro export modules (load libraries, save files) |
| `assets/export-workplan.js` | Work plan downloads: Excel and Word (Word switches to quarters beyond 24 months) |
| `assets/pirs.js` | **PIRS.** Indicator reference sheets: suggested fields worked out from each indicator, editable on screen; changes stored in `project.pirs` |
| `assets/export-pirs.js` | PIRS downloads: Word and PDF, one indicator per page |
| `assets/risks.js` | **Risk register.** Assumptions from the logframe plus extra risks, with likelihood, impact, rating, category, mitigation and owner; stored in `project.risks` |
| `assets/export-risks.js` | Risk register downloads: Excel and Word |
| `assets/ai-extract.js` | **AI drafting, step 1:** reads PDF (pdf.js), Word or text in the browser and trims to about 18,000 words |
| `assets/ai-ui.js` | **AI drafting, steps 2–3:** upload window with privacy notice, progress, "Review the AI draft" editor, save as a new project |
| `netlify/functions/generate-from-report.mjs` | Starts an AI draft: checks the Pro key, refund list and fair-use limit, then hands the text to the background worker |
| `netlify/functions/ai-worker-background.mjs`, `ai-result.mjs`, `ai-usage.mjs` | Background AI call; the browser collects the draft once; usage count |
| `netlify/lib/ai.mjs` | AI prompt, JSON schema, Anthropic/OpenAI calls and validation of the answer |
| `assets/toc.js` | Draws the theory of change diagrams and exports PNG/SVG |
| `assets/license.js` | Checks licence keys in the browser with the site's public key; `LF.paid()` is true only for a genuine, unexpired key |
| `assets/pro.js` | The "Unlock Pro" window (buy, "I have a key", "Recover my key") and the header badge |
| `pass-success.html` | Page Paystack returns to after payment: shows the key and switches Pro on |
| `netlify/functions/` | Payment functions: `checkout`, `license` (issue/recover), `license-refresh`, `license-status`, `license-config`, `paystack-webhook`, `admin-revoke` |
| `netlify/lib/` | Shared server code: plans and prices (`plans.mjs`), Paystack calls, key signing, email (Resend or SMTP), refund list |
| `terms.html`, `refund-policy.html`, `privacy.html` | Policy pages, **generated** by `tools/build_legal.py` from `tools/site_config.json` |
| `tools/site_config.json` | Business name, contact email, refund days. Edit, then run `python3 tools/build_legal.py` |
| `tools/keygen.html` | Owner tool: makes the private signing key in your browser (see SETUP-PAYMENTS.md) |
| `pirs-generator.html`, `report-to-logframe.html` | SEO landing pages for the PIRS generator and AI report-to-logframe (served at /pirs-generator and /report-to-logframe); `theory-of-change.html` doubles as the theory of change landing page. Questions inside `<div data-faq>` become FAQPage structured data automatically |
| `how-to-write-a-logframe.html`, `how-to-write-a-theory-of-change.html`, `theory-of-change-vs-logframe.html`, `guides.html` | Guides |
| `theory-of-change-examples.html`, `theory-of-change-example-*.html` | Examples, **generated** from `data/toc-examples.json` by `tools/build_pages.py` |
| `indicators.html`, `*-indicators.html` | Indicator bank; sector pages **generated** from `data/indicators.json` |
| `data/indicators.json` | **The indicator library.** Every indicator has a permanent `id` (e.g. `wash.o3`); never reuse or change an id |
| `assets/fonts/` | Inter and Space Grotesk, served from the site (no Google Fonts) |
| `_headers` | Security headers (content security policy and others) |
| `netlify.toml`, `package.json` | Netlify settings and the functions' dependencies |
| `manifest.webmanifest`, `sw.js`, `assets/icon-*.png` | App install and offline use |

## Third-party code

Only permissive licences (MIT, OFL). See [THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md).

## Free and Pro

| Free (KSh 0) | Pro: 48-Hour Proposal Sprint Pass (KSh 350 / $5 launch offer) or 30-Day Continuous Pro Plan (KSh 750 / $9 a month) |
|---|---|
| Build and edit, indicators, tracking table and quality check on screen | Word, Excel and PDF downloads |
| One saved project (imports always allowed, so nobody is locked out of their data) | Many projects |
| Standard format | EU, FCDO and USAID formats |
| Theory of change diagrams (PNG/SVG) with the credit | Copy the finished tables; remove the credit |
| Import preview and sample template | Import logframes from Excel and Word (always as a new project) |
| Plan the work plan on screen | Work plan downloads (Excel, Word) |
| Fill in indicator sheets (PIRS) on screen | PIRS downloads (Word, PDF) |
| Rate risks on screen | Risk register downloads (Excel, Word) |
| Read a document for AI drafting | AI drafts of a logframe and theory of change (3 per Sprint Pass, 12 per Pro month) |

Prices, key durations (48 hours / 30 days) and AI limits (3 / 12) live in `netlify/lib/plans.mjs` (amounts in Paystack's smallest units: KES 350 = 35000, USD 5 = 500). Paystack must charge exactly these amounts. The prices shown on the home page and in `assets/pro.js` must match; `tools/build_seo.py` reads them for the structured data. The NGO Team tier (KSh 3,000 / $35 a month) is contact-only. The founder's offer switches itself: `netlify/lib/launch.mjs` counts launch-price buyers by email hash in Netlify Blobs and charges regular prices after 25 (founders keep theirs); `assets/pricing.js` updates the pricing section. All downloads (logframe, work plan, PIRS, risk register, theory of change PNG/SVG) and copying are Pro; project backups (.json) stay free so people can always take their own data.
The paywall runs in the browser: a determined technical person could bypass it with developer tools. Signed keys stop the easy tricks (editing saved settings, sharing made-up keys); that is the normal trade-off for a tool that keeps users' data on their own device.

## Search engines and share previews

`tools/build_seo.py` writes canonical links (clean addresses without .html, which Netlify serves automatically), Open Graph/Twitter share tags and (on the home page) JSON-LD for SoftwareApplication, WebSite, Organization and FAQPage, then `sitemap.xml` and `robots.txt`. The site address is `site_url` in `tools/site_config.json`. Rebuild everything in this order after content changes:

```bash
python3 tools/build_pages.py && python3 tools/build_legal.py && python3 tools/build_seo.py
```

`tools/render_og.py` redraws the 1200×630 share image (`assets/og-image.png`).

## Before going live

See SETUP-PAYMENTS.md. When a custom domain is connected, set `site_url` in `tools/site_config.json`, run the three build scripts, and submit `sitemap.xml` in Google Search Console.

## Releasing changes

When you change any file, raise `VERSION` in `sw.js` (e.g. `lf-v10` → `lf-v11`) so visitors who installed the app receive the new copy.

## Adding indicators

Each indicator in `data/indicators.json` looks like this:

```json
{"t": "% of {g} using at least basic sanitation services",
 "src": "JMP service ladder",
 "kw": ["latrine", "sanitation", "toilet"],
 "u": "%", "p": 70,
 "d": "Location, disability",
 "s": "Household survey, observation",
 "f": "Annually"}
```

- `t` indicator text (`{g}` becomes the target group, `{l}` the location)
- `src` source code shown in green, e.g. `SDG 6.2.1`; use `Common practice` when there is no single source
- `kw` words that, when found in an outcome or output, make the builder choose this indicator
- `u` unit: `%` or `#`
- target: `p` (a percentage), `a` (a fixed number) or `r` (a share of beneficiaries, e.g. 0.3). Targets must always be a number or a percentage: word change indicators as "% reduction in…" or "Percentage-point increase in…" and add `"chg": true` (baseline shows 0, milestone is half the target). `"keep": true` marks a score whose milestone should not be halved
- `d` disaggregation, `s` data source or tool, `f` collection frequency

After editing, run `python3 tools/build_pages.py` so the sector pages match.

## Changing the theory of change examples

Edit `data/toc-examples.json`, then run `python3 tools/render_examples.py` (redraws the diagrams) and `python3 tools/build_pages.py` (rebuilds the pages).

## Still to do

- Have a Kenyan advocate review the terms, refund policy and privacy notice.
- Indicator library review and expansion (IASC humanitarian registry, full SDG list).
