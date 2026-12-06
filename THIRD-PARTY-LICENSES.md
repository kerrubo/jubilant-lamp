# Third-party code in LogframeKit

LogframeKit's own code is proprietary. It includes only the permissively licensed libraries below (no GPL code is used).
Licence texts are in `assets/vendor/*-LICENSE.txt` and `assets/fonts/LICENSE-*.txt`.

| Library | Version | Licence | Where | Used for |
|---|---|---|---|---|
| ExcelJS | 4.4.0 | MIT | `assets/vendor/exceljs.min.js` | Excel downloads, reading .xlsx files to import, sample template |
| JSZip (bundled inside ExcelJS) | 3.10.1 | Dual MIT **or** GPLv3, used under **MIT** | inside `exceljs.min.js` | Zip handling for ExcelJS |
| pako (bundled inside ExcelJS/JSZip) | 1.x | MIT and Zlib | inside `exceljs.min.js` | Compression |
| pdf.js (pdfjs-dist, legacy build) | 6.5.438 | Apache-2.0 | `assets/vendor/pdfjs/` (licence: `assets/vendor/pdfjs-LICENSE.txt`) | Reading PDF text in the browser for AI drafting |
| docx | 9.x | MIT | `assets/vendor/docx.min.js` | Word downloads |
| jsPDF | 3.0.4 | MIT | `assets/vendor/jspdf.umd.min.js` | PDF downloads |
| jsPDF-AutoTable | 5.0.9 | MIT | `assets/vendor/jspdf.plugin.autotable.min.js` | Tables in PDFs |
| Inter (font) | — | SIL Open Font License 1.1 | `assets/fonts/` | Body text |
| Space Grotesk (font) | — | SIL Open Font License 1.1 | `assets/fonts/` | Headings |

Server functions (`netlify/`):

| Package | Licence | Used for |
|---|---|---|
| @netlify/blobs | MIT | List of refunded licence keys |
| nodemailer | MIT-0 | Sending licence emails by SMTP (optional) |

Word (.docx) files are read for importing and for AI drafting without any library (mammoth was not needed): `assets/importer.js` unzips them with the browser's built-in `DecompressionStream` and reads the XML with `DOMParser`.

Code that runs only on the owner's machine for building pages and tests (Python, Playwright, Pillow, openpyxl, python-docx) is not shipped with the website.

AI drafting calls the Anthropic Messages API (or optionally the OpenAI API) over HTTPS from `netlify/lib/ai.mjs`; no AI SDK is bundled.
