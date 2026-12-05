# LogframeKit website

A static website: no server and no database. Every file in this folder is served as it is.
Hosted on Netlify from the GitHub repository `kerrubo/jubilant-lamp` (branch `main`): every change pushed to `main` goes live within a minute.

## What's in the folder

| File | What it is |
|---|---|
| `index.html` | Home page: features, sectors, pricing, questions |
| `theory-of-change.html` | Theory of change only (same builder code in "toc" mode: diagram, statement, quality check, own assumptions). Projects are shared with the logframe builder |
| `generator.html` + `assets/generator.js` | The logframe builder (projects, donor formats, quality check, theory of change, Word and Excel downloads) |
| `how-to-write-a-logframe.html` | Logframe guide |
| `how-to-write-a-theory-of-change.html` | Theory of change guide |
| `theory-of-change-vs-logframe.html` | Comparison page (theory of change, logframe, logic model, results framework) |
| `guides.html` | Guides hub (in the top menu) |
| `theory-of-change-examples.html`, `theory-of-change-example-*.html` | Seven illustrative examples, **generated** from `data/toc-examples.json` by `tools/build_pages.py` |
| `data/toc-examples.json` | The example projects. A link such as `theory-of-change.html#ex-wash` opens an example as a new project |
| `assets/examples/*.png`, `*.svg` | Example diagrams, drawn by `tools/render_examples.py` (needs Playwright and Pillow) |
| `indicators.html` | Searchable indicator bank |
| `*-indicators.html` | One page per sector, **generated** from `data/indicators.json` by `tools/build_pages.py` (do not edit by hand) |
| `privacy.html` | Privacy notice |
| `data/indicators.json` | **The indicator library.** Edit this file to add or change indicators, then run the build script |
| `tools/build_pages.py` | Rebuilds the sector pages and `sitemap.xml` |
| `assets/toc.js` | Draws the theory of change graphics and exports them as PNG/SVG |
| `assets/site.css`, `assets/common.js` | Shared styles and helpers |
| `assets/vendor/xlsx.full.min.js` | SheetJS 0.18.5 (Apache 2.0 licence), used for Excel downloads |
| `manifest.webmanifest`, `sw.js`, `assets/icon-*.png` | Desktop/phone app install and offline use |
| `robots.txt` | Lets search engines crawl the site |

## Builder features

- **My projects:** several projects saved in the browser; duplicate, delete, and "Save to file" / "Open file" to move a project between devices.
- **Outcome levels:** "Outcomes only", or "Long-term and intermediate outcomes" (list long-term outcomes, then link each intermediate outcome to one with "Contributes to"). Numbering becomes Long-term outcome 1 → Intermediate outcome 1.1 → Output 1.1.1. Each donor format has its own names for the extra level (e.g. US-style: IR → Sub-IR → Output).
- **Donor formats:** standard logframe, EU logframe matrix, FCDO-style (with milestones), US-style results framework.
- **Quality check:** flags outcomes written as activities, outputs that read like outcomes, outcomes without outputs, activities without outputs, too many outcomes or outputs, missing goal, location or beneficiaries, repeated statements.
- **Theory of change:** four drawn templates (results chain, outcome tree, logic model, staircase pathway) in four colour schemes (LogframeKit green, donor blue, warm earth, black and white for printing), downloadable as PNG or SVG (`assets/toc.js`), plus an "if… then…" statement.
- **Credit:** diagrams and Word files carry "Made with LogframeKit". Removing it is a paid-plan feature: `LF.paid()` in `assets/common.js` must return true, which only the future M-Pesa payment step should set.
- **Downloads:** Word (.doc, landscape, includes logframe, theory of change and tracking table) and Excel (.xlsx, two sheets). Cell edits made on screen are included.
- Opening `generator.html#wash` (or any sector key) starts a new project in that sector.

## Before going live

1. Replace `hello@example.com` in `index.html` and `privacy.html` with the real contact email.
2. When the domain is live, set `SITE_URL` in `tools/build_pages.py` and run `python3 tools/build_pages.py` to create `sitemap.xml` and canonical links. Add `Sitemap: https://YOURDOMAIN/sitemap.xml` to `robots.txt`.
3. Register the domain in Google Search Console and submit the sitemap.

## Custom domain

In Netlify: **Domain management → Add a domain**. Buying through Netlify sets up DNS and https automatically. https is needed for app install to work.

## Releasing changes

When you change any file, raise `VERSION` in `sw.js` (e.g. `lf-v7` → `lf-v8`) so visitors who installed the app receive the new copy.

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

- M-Pesa payments (Safaricom Daraja API). Needs a Safaricom paybill or till number and Daraja app credentials, and a small Netlify Function to keep the keys secret.
- Indicator library review and expansion (IASC humanitarian registry, full SDG list).
