# LogframeKit tests

Browser tests use Playwright (Python) against a local server that serves the site **and** runs the real Netlify Functions with Paystack simulated (no network calls to Paystack, a throwaway signing key is generated on each run).

```bash
npm install                      # in the repository root (function dependencies)
pip install playwright openpyxl python-docx pypdf && playwright install chromium
node tests/e2e-server.mjs &      # http://localhost:8773 with /api/* functions
node tests/functions.test.mjs    # payment functions (Node only)
python3 tests/phase1.py          # storage, migration, logframe logic
python3 tests/phase2.py          # Word / Excel / PDF exports
python3 tests/phase3.py          # payments, licence keys, Pro gating, policy pages
python3 tests/phase4_import.py   # Excel/Word importer
python3 tests/phase5_wp.py       # work plan (Gantt)
python3 tests/phase6_pirs.py     # PIRS
python3 tests/phase7_risk.py     # risk register
python3 tests/phase8_ai.py       # AI drafting (Claude simulated; fair-use limit set to 3 in the test server)
python3 tests/phase10_launch.py   # founder offer switch; all downloads Pro
python3 tests/phase9_seo.py      # titles, descriptions, canonicals, share cards, JSON-LD, sitemap
python3 tests/verify.py          # layout checks, footer pages, placeholder text
```

`fixtures/` holds sample logframes in different layouts and deliberately broken files; `make_fixtures.py` recreates them (it also makes a 6 MB `big.xlsx`, not committed).
`verify.py` reports the contact email placeholder (`support@yourdomain.com`) until `tools/site_config.json` is updated.
Known intermittent: phase1 test 14 occasionally sees a two-tab conflict message instead of the storage-full message (test timing between two tabs).
