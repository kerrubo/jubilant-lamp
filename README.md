# Logframe Kenya website

A static website: no server and no database. Every file in this folder is served as it is.

## What's in the folder

| File | What it is |
|---|---|
| `index.html` | Home page: what the tool does, sectors, pricing, questions |
| `generator.html` + `assets/generator.js` | The logframe builder |
| `indicators.html` | Public, searchable indicator bank (good for Google search traffic) |
| `privacy.html` | Privacy notice |
| `data/indicators.json` | **The indicator library.** Edit this file to add or change indicators |
| `assets/site.css` | Colours, fonts and layout shared by every page |
| `assets/common.js` | Shared helpers |
| `manifest.webmanifest`, `sw.js`, `assets/icon-*.png` | Let people install the site as a desktop or phone app and use it offline |

## Before going live

1. Replace `hello@example.com` in `index.html` and `privacy.html` with your real email.
2. If you choose a different name, search all files for `Logframe Kenya` and replace it.

## Deploy (free), the quick way: Netlify Drop

1. Go to https://app.netlify.com/drop and create a free account.
2. Drag this whole folder onto the page.
3. You get a live link like `https://something.netlify.app` in under a minute.
4. To update later, drag the folder again from **Deploys → Drag and drop**.

## Deploy, the better way: GitHub + Netlify (or Cloudflare Pages)

Every change saved to GitHub goes live automatically. This is the setup to use if Claude is going to keep editing the site for you.

1. Create a free GitHub account and a new **private** repository, e.g. `logframe-kenya`.
2. Upload these files to the repository (Add file → Upload files), keeping the folders.
3. In Netlify: **Add new site → Import an existing project → GitHub**, and pick the repository.
   Build command: leave empty. Publish directory: `/` (the root).
4. Every time a change is saved to the repository, Netlify publishes it within a minute.

## Your own domain (.co.ke)

1. Buy the domain from a KENIC-accredited registrar (search "KENIC accredited registrars").
2. In Netlify: **Domain management → Add a domain**, then follow its instructions to point the domain's DNS to Netlify.
3. Netlify issues the https certificate for you automatically. https is needed for the desktop app install to work.

## Installing as a desktop app

Once the site is on https, open it in Chrome or Edge and click the install icon in the address bar. On a phone, choose "Add to home screen". It opens in its own window and works offline.

When you change any file, raise the version in `sw.js` (`lf-v1` → `lf-v2`) so visitors receive the new copy.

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
- target: `p` (a percentage), `a` (a fixed number), `r` (a share of beneficiaries, e.g. 0.3), or `tg` (free text such as "Reduce by 30%")
- `d` disaggregation, `s` data source or tool, `f` collection frequency

## Planned next steps

- M-Pesa payments (Safaricom Daraja API). This will need a small serverless function (Netlify Functions) to keep the API keys secret.
- Word and Excel downloads.
- Theory of change diagram.
