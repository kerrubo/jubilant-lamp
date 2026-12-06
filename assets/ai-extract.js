// Text extraction for AI drafting, done entirely in the browser: the file itself never leaves the device.
//   PDF:  pdf.js (Apache-2.0), assets/vendor/pdfjs/
//   Word: LFI.docxText() in assets/importer.js (built-in unzip + XML)
//   Text: read as is
// Long documents are trimmed to about 18,000 words (start and end kept) so AI costs stay predictable.
//
// Public API (window.LFAIX): read(file) → {text, words, trimmed, pages?}; prepare(text) → same, for pasted text
window.LFAIX = (() => {
'use strict';
const MAX_WORDS = 18000, HEAD = 13000;
const fail = m => { const e = new Error(m); e.name = 'ImportError'; throw e; };
const tidy = s => String(s || '').replace(/\r\n?/g, '\n').replace(/ /g, ' ').replace(/(\w)-\n(\w)/g, '$1$2').replace(/[ \t]+/g, ' ')
  .replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
function prepare(raw) {
  const text = tidy(raw), words = text ? text.split(/\s+/) : [];
  if (words.length <= MAX_WORDS) return {text, words: words.length, trimmed: false};
  // Keep the start (background, objectives) and the end (results framework, budget notes are often last).
  const head = words.slice(0, HEAD).join(' '), tail = words.slice(words.length - (MAX_WORDS - HEAD)).join(' ');
  return {text: head + '\n\n[… part of the document was left out to keep it within the length limit …]\n\n' + tail, words: MAX_WORDS, trimmed: true, original: words.length};
}
async function pdfText(file) {
  if (file.size > 20 * 1024 * 1024) fail('That PDF is larger than 20 MB. Save a smaller version or copy and paste the text.');
  const pdfjs = await import(new URL('assets/vendor/pdfjs/pdf.min.mjs', document.baseURI).href);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('assets/vendor/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
  let doc, task;
  try { task = pdfjs.getDocument({data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false}); doc = await task.promise; }
  catch (e) { fail(e && e.name === 'PasswordException' ? 'This PDF is password-protected. Remove the password or paste the text instead.' : 'This PDF could not be read. Try the Word version, or copy and paste the text.'); }
  const pages = Math.min(doc.numPages, 200), parts = [];
  for (let i = 1; i <= pages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    parts.push(tc.items.map(it => (it.str || '') + (it.hasEOL ? '\n' : ' ')).join(''));
  }
  const numPages = doc.numPages;
  try { await task.destroy(); } catch (e) {}
  const text = parts.join('\n\n');
  if (text.replace(/\s/g, '').length < 200) fail('No text was found in this PDF. It may be a scanned image: use the Word version or paste the text instead.');
  return {text, pages: numPages};
}
async function read(file) {
  const name = String(file && file.name || '').toLowerCase();
  if (!file || !file.size) fail('That file is empty.');
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  let raw, pages;
  if (isPdf) ({text: raw, pages} = await pdfText(file));
  else if (isZip) { if (!window.LFI) fail('The Word reader did not load. Check your connection.'); raw = await window.LFI.docxText(file); }
  else if (/\.(txt|md|text)$/.test(name) || (file.type || '').startsWith('text/')) {
    if (file.size > 3 * 1024 * 1024) fail('That text file is too large (over 3 MB).');
    raw = await file.text();
  } else fail(/\.(doc)$/.test(name) ? 'This is an old Word file (.doc). Save it as .docx and try again.' : 'Upload a PDF, Word (.docx) or text (.txt) file, or paste the text.');
  const r = prepare(raw);
  if (r.words < 80) fail('There is very little text in this file. Upload the full concept note or report, or paste the text.');
  return {...r, pages};
}
return {read, prepare, MAX_WORDS};
})();
