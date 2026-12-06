// LogframeKit importer: reads an existing logframe from an Excel (.xlsx) or Word (.docx) file
// and turns it into a LogframeKit project (schema 2, see assets/project.js).
//
// This file only parses. It has no screen code: assets/import-ui.js shows the preview.
// Libraries: ExcelJS (MIT) for .xlsx, loaded by the caller as window.ExcelJS.
// .docx files are read with the browser's own zip decompression (DecompressionStream) and XML parser.
//
// Steps:  file → safety checks → grid of cells → header row → level of each row → project tree.
//
// Public API (window.LFI):
//   parse(file)            → Promise<{project, report}>  or rejects with ImportError (plain-language .message)
//   guessSector(text, lib) → sector key whose indicator keywords best match the text
//   LIMITS                 → the size limits used
window.LFI = (() => {
'use strict';

const LIMITS = {
  fileBytes: 5 * 1024 * 1024,       // largest file accepted
  unzippedBytes: 30 * 1024 * 1024,  // largest total size after unzipping (stops "zip bombs")
  entryBytes: 15 * 1024 * 1024,     // largest single file inside the zip
  zipEntries: 3000,                 // most files inside the zip
  rows: 1000,                       // most table rows read
  cols: 30,                         // most table columns read
  cellChars: 5000,                  // longest cell text kept
  ltos: 20, ocs: 30, outs: 30, acts: 40, inds: 8, text: 3000
};

class ImportError extends Error { constructor(msg) { super(msg); this.name = 'ImportError'; } }
const fail = msg => { throw new ImportError(msg); };
const TEMPLATE_TIP = 'Download the sample Excel template, copy your logframe into it, and try again.';

/* ======================================================================
   1. Safety checks and zip reading
   ====================================================================== */

// Detects the real file type from its first bytes, not its name.
function sniff(bytes, name) {
  const ext = (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  const ole = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;   // old .xls/.doc, or encrypted Office files
  if (ole) fail(ext === 'doc' ? 'This is an old Word file (.doc). Open it in Word and use Save As → Word Document (.docx), then import that.'
    : ext === 'xls' ? 'This is an old Excel file (.xls). Open it in Excel and use Save As → Excel Workbook (.xlsx), then import that.'
    : 'This file is password-protected or in an old Office format. Remove the password or save it as .xlsx or .docx, then try again.');
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) fail('PDF files cannot be imported. Use the original Word or Excel file instead.');
  if (!zip) fail(ext === 'csv' ? 'CSV files are not supported yet. Open the file in Excel and save it as .xlsx.' : 'Only Excel (.xlsx) and Word (.docx) files can be imported.');
  return ext;
}

const u16 = (b, i) => b[i] | (b[i + 1] << 8);
const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

// Reads the zip's table of contents. Returns [{name, method, csize, usize, offset, flags}].
function zipEntries(b) {
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) fail('This file is damaged or not a real Office file (its contents could not be read).');
  const count = u16(b, eocd + 10), cdSize = u32(b, eocd + 12), cdOff = u32(b, eocd + 16);
  if (count === 0xffff || cdOff === 0xffffffff) fail('This file is too large or uses a zip format that is not supported.');
  if (count > LIMITS.zipEntries) fail('This file contains too many parts to be a normal logframe document.');
  if (cdOff + cdSize > b.length) fail('This file is damaged (it seems to be cut off). Try saving it again.');
  const out = [], dec = new TextDecoder();
  let p = cdOff, total = 0;
  for (let k = 0; k < count; k++) {
    if (p + 46 > b.length || u32(b, p) !== 0x02014b50) fail('This file is damaged (its table of contents is broken).');
    const flags = u16(b, p + 8), method = u16(b, p + 10), csize = u32(b, p + 20), usize = u32(b, p + 24);
    const nl = u16(b, p + 28), xl = u16(b, p + 30), cl = u16(b, p + 32), offset = u32(b, p + 42);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nl));
    if (flags & 1) fail('This file is password-protected. Remove the password in Word or Excel, save, and try again.');
    total += usize;
    if (usize > LIMITS.entryBytes || total > LIMITS.unzippedBytes) fail('This file unpacks to an unusually large size, so it was not opened. Save a copy with only the logframe table and try again.');
    out.push({name, method, csize, usize, offset, flags});
    p += 46 + nl + xl + cl;
  }
  return out;
}

// Unzips one entry, enforcing the declared size so a lying zip cannot fill memory.
async function unzip(b, e) {
  if (u32(b, e.offset) !== 0x04034b50) fail('This file is damaged (a part could not be found).');
  const start = e.offset + 30 + u16(b, e.offset + 26) + u16(b, e.offset + 28);
  if (start + e.csize > b.length) fail('This file is damaged (it seems to be cut off).');
  const data = b.subarray(start, start + e.csize);
  if (e.method === 0) return data;
  if (e.method !== 8) fail('This file uses a compression method that is not supported. Save it again from Word or Excel.');
  if (typeof DecompressionStream === 'undefined') fail('This browser is too old to read Word files. Update your browser, or use the Excel template instead.');
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = []; let size = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > e.usize || size > LIMITS.entryBytes) { reader.cancel(); fail('This file unpacks to an unusually large size, so it was not opened.'); }
      parts.push(value);
    }
  } catch (err) { if (err instanceof ImportError) throw err; fail('This file is damaged (part of it could not be unpacked).'); }
  const outb = new Uint8Array(size); let o = 0;
  for (const x of parts) { outb.set(x, o); o += x.length; }
  return outb;
}

/* ======================================================================
   2. Turning the file into a grid of cells
   Each cell: {t: text, m: true when it continues a merged cell above (or to the left)}
   ====================================================================== */

const clean = s => String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/ /g, ' ').replace(/[ \t]+/g, ' ')
  .split('\n').map(x => x.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, LIMITS.cellChars);

async function xlsxGrids(buf) {
  if (!window.ExcelJS) fail('The Excel reader did not load. Check your connection and try again.');
  const wb = new window.ExcelJS.Workbook();
  try { await wb.xlsx.load(buf); } catch (e) { fail('This Excel file could not be read. Open it in Excel, save it again as .xlsx, and retry.'); }
  const grids = [];
  wb.eachSheet(ws => {
    if (ws.state && ws.state !== 'visible') return;
    const rows = [];
    const nr = Math.min(ws.rowCount || 0, LIMITS.rows), nc = Math.min(ws.columnCount || 0, LIMITS.cols);
    for (let r = 1; r <= nr; r++) {
      const row = ws.getRow(r), cells = [];
      for (let c = 1; c <= nc; c++) {
        const cell = row.getCell(c);
        let t = '', m = false;
        try {
          if (cell.isMerged && cell.master && cell.master.address !== cell.address) { m = true; t = clean(cell.master.text); }
          else t = clean(cell.text);
        } catch (e) { t = ''; }
        cells.push({t, m});
      }
      rows.push(cells);
    }
    grids.push({name: ws.name, rows});
  });
  if (!grids.length) fail('This Excel file has no visible sheets.');
  return grids;
}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
async function docxGrids(bytes) {
  const entries = zipEntries(bytes), doc = entries.find(e => e.name === 'word/document.xml');
  if (!doc) fail(entries.some(e => e.name.startsWith('xl/')) ? 'This is an Excel file with a .docx name. Rename it to .xlsx and try again.' : 'This is not a Word document (.docx).');
  const xml = new TextDecoder().decode(await unzip(bytes, doc));
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) fail('This Word file contains unsupported content and was not opened.');
  const dom = new DOMParser().parseFromString(xml, 'application/xml');
  if (dom.getElementsByTagName('parsererror').length) fail('This Word file is damaged and could not be read. Open it in Word, save it again, and retry.');
  const kids = (el, name) => [...el.childNodes].filter(n => n.namespaceURI === W && n.localName === name);
  const textOf = tc => kids(tc, 'p').map(p => {
    let s = '';
    p.querySelectorAll('*').forEach(n => {
      if (n.namespaceURI !== W) return;
      if (n.localName === 't') s += n.textContent;
      else if (n.localName === 'tab') s += ' ';
      else if (n.localName === 'br' || n.localName === 'cr') s += '\n';
    });
    // Word list paragraphs lose their bullet symbol: mark them so lists split correctly.
    const isList = [...p.getElementsByTagNameNS(W, 'numPr')].length > 0;
    return (isList && s.trim() ? '• ' : '') + s;
  }).join('\n');
  const grids = [];
  // Only tables directly in the body or in body-level content controls, not tables nested inside cells.
  const body = dom.getElementsByTagNameNS(W, 'body')[0];
  const tables = body ? [...body.getElementsByTagNameNS(W, 'tbl')] : [];
  tables.filter(t => { let p = t.parentNode; while (p && p !== body) { if (p.localName === 'tc') return false; p = p.parentNode; } return true; })
    .forEach((tbl, k) => {
      const rows = [];
      for (const tr of kids(tbl, 'tr').slice(0, LIMITS.rows)) {
        const cells = [];
        for (const tc of kids(tr, 'tc')) {
          const pr = kids(tc, 'tcPr')[0];
          const span = pr && kids(pr, 'gridSpan')[0] ? Math.max(1, Math.min(LIMITS.cols, parseInt(kids(pr, 'gridSpan')[0].getAttributeNS(W, 'val')) || 1)) : 1;
          const vm = pr && kids(pr, 'vMerge')[0], vcont = vm && vm.getAttributeNS(W, 'val') !== 'restart';
          const col = cells.length;
          const t = vcont ? ((rows[rows.length - 1] || [])[col] || {t: ''}).t : clean(textOf(tc));
          cells.push({t, m: !!vcont});
          for (let s = 1; s < span; s++) cells.push({t, m: true, h: true});
          if (cells.length >= LIMITS.cols) break;
        }
        rows.push(cells);
      }
      grids.push({name: 'Table ' + (k + 1), rows});
    });
  if (!grids.length) fail('No table was found in this Word document. LogframeKit imports logframes laid out as a table. ' + TEMPLATE_TIP);
  return grids;
}

/* ======================================================================
   3. Header row and column meanings
   ====================================================================== */

// Order matters: the first match wins, so specific names come before general ones.
const COLS = [
  ['base', /\bbaselines?\b/],
  ['mil',  /\bmilestones?\b|\bmid[- ]?term\b/],
  ['tgt',  /\btargets?\b/],
  ['mov',  /means of verification|sources? (and|&|of) (means of )?verification|\bmov\b|verification|data sources?|^sources?\b|evidence/],
  ['asm',  /assumptions?|\brisks?\b/],
  ['ind',  /indicators?|\bovis?\b|objectively verifiable|\bmeasures?\b|\bkpis?\b/],
  ['lvl',  /^(level|levels|results? level|logframe level|hierarchy|type|category|result type)$|\blevel\b/],
  ['narr', /narrative|summary|intervention logic|results? chain|objectives?|description|statement|results?\b|project structure|hierarchy of|logic/]
];
function colType(t) {
  const s = t.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!s || s.length > 80) return null;
  for (const [k, re] of COLS) if (re.test(s)) return k;
  return null;
}
// Finds the header row: the first row that names a narrative or indicator column and at least one other kind.
function findHeader(rows) {
  let best = null;
  for (let r = 0; r < Math.min(rows.length, 25); r++) {
    const map = {}, seen = new Set();
    rows[r].forEach((c, i) => { if (c.h) return; const k = colType(c.t); if (k && !seen.has(k)) { map[k] = i; seen.add(k); } });
    const score = seen.size + (seen.has('narr') ? 1 : 0) + (seen.has('ind') ? 1 : 0);
    if (seen.size >= 2 && (seen.has('narr') || seen.has('ind')) && (!best || score > best.score)) best = {row: r, map, score};
    if (best && best.score >= 6) break;
  }
  if (!best) return null;
  const map = best.map;
  // Unlabelled first column holding level names (common in logframes).
  if (map.lvl === undefined) {
    const firsts = new Set(Object.values(map));
    for (let i = 0; i < (map.narr !== undefined ? map.narr : map.ind); i++) {
      if (firsts.has(i)) continue;
      const hits = rows.slice(best.row + 1, best.row + 40).filter(r => r[i] && levelOf(r[i].t)).length;
      if (hits >= 2) { map.lvl = i; break; }
    }
  }
  // No narrative column: the level column often holds the statement too ("Outcome 1: …").
  if (map.narr === undefined && map.lvl !== undefined) map.narr = map.lvl;
  if (map.narr === undefined) return null;
  return {row: best.row, map};
}

/* ======================================================================
   4. Levels
   ====================================================================== */

// Returns {lv, label, rest} when the text starts with a level name, else null.
//   lv: goal | lto | sto | oc | ir | subir | out | act
const LEVELS = [
  ['goal',  /^(overall goal|goal|impacts?|overall objectives?|development objectives?|wider objectives?|long[- ]term goal|vision)\b/],
  ['lto',   /^(long[- ]term outcomes?|ultimate outcomes?|end[- ]of[- ]program(me)? outcomes?|eopos?)\b/],
  ['sto',   /^(short[- ]term outcomes?|intermediate outcomes?|immediate outcomes?|medium[- ]term outcomes?)\b/],
  ['subir', /^(sub[- ]?ir|sub[- ]intermediate results?)\b/],
  ['ir',    /^(intermediate results?|ir(?=\s*\d|\s*[:\-–(]|$))/],
  ['oc',    /^(outcomes?|purposes?|specific objectives?|project objectives?|immediate objectives?|expected results?|results?|objectives?|strategic objectives?)\b(?!\s*area)/],
  ['out',   /^(outputs?|deliverables?|op)\b/],
  ['act',   /^(activit(y|ies)|key activit(y|ies)|main activit(y|ies)|inputs?|tasks?|actions?)\b/]
];
// Level numbers: "1.2" or "3" followed by punctuation. A plain number ("50 households") is not a level number.
const NUM = /^\s*(?:(\d+(?:\.\d+){1,3})[a-z]?(?:[.):\-–]\s*|\s+(?=[A-Z%#(]))|(\d+)[a-z]?(?:[.):]\s+|\s[-–]\s+))/;
const numOf = s => { const m = String(s || '').match(NUM); return m ? (m[1] || m[2]) : ''; };
const stripNum = s => String(s || '').replace(NUM, '');
// strict: for statements. The label must be followed by a number, ":" or "-" (so "Outputs delivered on time" is not a level).
function levelOf(text, strict) {
  const t = String(text || '').trim();
  if (!t) return null;
  const s = t.toLowerCase().replace(/^[\s•\-*–]+/, '');
  for (const [lv, re] of LEVELS) {
    const m = s.match(re);
    if (!m) continue;
    // Label, optional brackets, optional number, then ":" or "-" or the end.
    let rest = t.replace(/^[\s•\-*–]+/, '').slice(m[0].length);
    rest = rest.replace(/^\s*\([^)]{0,60}\)/, '');                                  // "Outcome (specific objective)"
    const nm = rest.match(/^\s*(\d+(?:\.\d+){0,3})[a-z]?/i), num = nm ? nm[1] : '';
    if (nm) rest = rest.slice(nm[0].length);
    // A hyphen joined to the word ("Results-based") is not a separator; " - " and ":" are.
    const sep = /^\s*[:.)–]|^\s+-\s|^-\s|^\s*$/.test(rest);
    if (strict && !num && !sep && rest.trim()) return null;
    if (!num && !sep && rest.trim() && /^-\S/.test(rest)) return null;
    rest = rest.replace(/^\s*[:.\-–)]?\s*/, '');
    return {lv, num, rest: rest.trim(), word: m[1]};
  }
  // Short codes such as "OC1", "OP 1.2:", "A1.1.1", "O1".
  const m = t.match(/^(oc|op|o|so|a|act|g|ir|sir)(\d+(?:\.\d+){0,3})\s*[:.\-–)]?\s+(.*)$/is) || t.match(/^(oc|op|o|so|a|act|g|ir|sir)\s+(\d+(?:\.\d+){0,3})\s*[:.\-–)]\s*(.*)$/is);
  if (m) {
    const code = m[1].toLowerCase(), num = m[2], depth = num.split('.').length;
    const lv = code === 'g' ? 'goal' : code === 'a' || code === 'act' ? 'act' : code === 'op' ? 'out' : code === 'ir' ? 'ir' : code === 'sir' ? 'subir' : depth >= 2 ? 'out' : 'oc';
    return {lv, num, rest: m[3].trim(), word: code};
  }
  return null;
}
// "OUTPUTS", "Activities:", "Outcome level" on their own make a section heading.
function sectionOf(text) {
  const s = String(text || '').toLowerCase().replace(/[:\s]+$/, '').replace(/\s+level$/, '').trim();
  if (!s || s.length > 50) return null;
  const l = levelOf(s, true);
  return l && !l.rest && !l.num ? l.lv : null;
}
const sectionWord = text => { const l = levelOf(String(text || '').replace(/[:\s]+$/, ''), true); return l ? l.word : ''; };
// Splits a cell into list items: new lines, bullets and numbering start new items.
function items(text) {
  return String(text || '').split('\n')
    .map(x => stripNum(x.replace(/^\s*([•▪◦●○■□➢►\-*–]|\(?[a-z]\)|\(?[ivx]{1,4}\)|\(\d+\))\s+/i, '')).trim())
    .filter(x => x && !/^(n\/?a|none|-|–|tbd|to be determined)$/i.test(x));
}

/* ======================================================================
   5. Rows → tree → project
   ====================================================================== */

function readRows(grid, hdr) {
  const {map} = hdr, out = [], skipped = [];
  const get = (r, k) => map[k] !== undefined && r[map[k]] ? r[map[k]] : {t: '', m: false};
  let section = null, sectionW = '', prevLevelText = null;
  for (let ri = hdr.row + 1; ri < grid.rows.length; ri++) {
    const r = grid.rows[ri], human = ri + 1;
    const nonEmpty = r.filter(c => c.t && !c.h);
    if (!nonEmpty.length) continue;
    // Repeated header row (logframes split across pages): every filled cell is a column name.
    if (nonEmpty.length >= 2 && nonEmpty.every(c => colType(c.t)) && findHeader([r])) continue;
    // A heading row such as "OUTPUTS" spanning the table.
    const uniq = [...new Set(nonEmpty.map(c => c.t))];
    if (uniq.length === 1 && sectionOf(uniq[0])) { section = sectionOf(uniq[0]); sectionW = sectionWord(uniq[0]); prevLevelText = null; continue; }

    const L = get(r, 'lvl'), N = get(r, 'narr');
    const lvlText = map.lvl !== undefined && map.lvl !== map.narr ? L.t : '';
    let lv = null, num = '', word = '', narr = N.m ? '' : N.t;
    // Level from the level column ("Outcome 1"), a section heading, or the statement itself ("Output 1.2: …").
    let fromCol = lvlText ? (levelOf(lvlText) || (sectionOf(lvlText) ? {lv: sectionOf(lvlText), num: '', rest: '', word: sectionWord(lvlText)} : null)) : null;
    if (fromCol) { lv = fromCol.lv; num = fromCol.num; word = fromCol.word; if (fromCol.rest && !narr) narr = fromCol.rest; }
    const inText = narr ? levelOf(narr, true) : null;
    if (inText && (!lv || inText.lv === lv)) { lv = inText.lv; num = inText.num || num; word = word || inText.word; narr = inText.rest; }
    // A vertically merged level cell ("Outputs" spanning rows) acts like a section.
    if (lv && L.m && lvlText === prevLevelText && !num) section = lv;
    if (lvlText) prevLevelText = lvlText;
    if (!lv && narr && section) { lv = section; word = sectionW; }
    if (narr && numOf(narr)) { num = num || numOf(narr); narr = stripNum(narr); }
    const contRow = N.m || (!narr && L.m);

    const row = {human, lv, num, word: String(word || '').toLowerCase(), n: narr, ind: items(get(r, 'ind').m ? '' : get(r, 'ind').t),
      b: items(get(r, 'base').m ? '' : get(r, 'base').t), mil: items(get(r, 'mil').m ? '' : get(r, 'mil').t),
      tg: items(get(r, 'tgt').m ? '' : get(r, 'tgt').t), v: items(get(r, 'mov').m ? '' : get(r, 'mov').t),
      a: items(get(r, 'asm').m ? '' : get(r, 'asm').t)};
    if (contRow || (!narr && !lv)) { out.push({...row, cont: true}); continue; }                 // more indicators for the row above
    if (!lv) { skipped.push({row: human, text: narr.slice(0, 120)}); continue; }
    out.push(row);
  }
  return {rows: out, skipped};
}

function buildTree(rows, warn) {
  const T = {goal: null, ltos: [], ocs: [], goalExtra: []};
  const hasOut = rows.some(r => r.lv === 'out'), hasSub = rows.some(r => r.lv === 'subir');
  // Classic EC/LFA logframes: Goal → Purpose (or Specific objective) → Results → Activities. There, "Results" are outputs.
  const hasPurpose = rows.some(r => r.lv === 'oc' && /purpose|specific objective|project objective|immediate objective/.test(r.word || ''));
  if (hasPurpose && !hasOut) rows.forEach(r => { if (!r.cont && r.lv === 'oc' && /^(expected )?results?$/.test(r.word || '')) r.lv = 'out'; });
  // US results frameworks: IR → outcome and Sub-IR → output, unless outputs are listed too.
  const map = lv => lv === 'ir' ? (hasOut && hasSub ? 'lto' : 'oc') : lv === 'subir' ? (hasOut ? 'sto' : 'out') : lv;
  rows.forEach(r => { if (!r.cont) r.lv = map(r.lv); });
  const hasLto = rows.some(r => r.lv === 'lto'), hasSto = rows.some(r => r.lv === 'sto');
  const twoLevel = hasLto && (hasSto || rows.some(r => r.lv === 'oc'));
  // In two-level files a plain "Outcome" is a short-term outcome; in one-level files every outcome is an outcome.
  rows.forEach(r => { if (r.cont) return; if (twoLevel && r.lv === 'oc') r.lv = 'sto'; if (!twoLevel && (r.lv === 'lto' || r.lv === 'sto')) r.lv = 'oc'; });

  const node = r => ({n: r.n, num: r.num, ind: r.ind, b: r.b, mil: r.mil, tg: r.tg, v: r.v, a: r.a, row: r.human});
  let last = null, curLto = null, curOc = null, curOut = null;
  const findBy = (list, num) => num ? list.find(x => x.num === num) : null;
  const ensureOc = row => { if (!curOc) { curOc = {...node({n: '', num: '', ind: [], b: [], mil: [], tg: [], v: [], a: [], human: row}), outs: [], lto: curLto}; T.ocs.push(curOc); warn(`Row ${row}: an output came before any outcome, so an empty outcome was added above it.`); } return curOc; };
  for (const r of rows) {
    if (r.cont) {
      if (!last) continue;
      ['ind', 'b', 'mil', 'tg', 'v', 'a'].forEach(k => last[k] = last[k].concat(r[k]));
      continue;
    }
    if (r.lv === 'goal') {
      if (!T.goal) { T.goal = node(r); last = T.goal; } else { T.goalExtra.push(r.n); last = T.goal; ['ind', 'b', 'mil', 'tg', 'v', 'a'].forEach(k => T.goal[k] = T.goal[k].concat(r[k])); }
    } else if (r.lv === 'lto') {
      curLto = node(r); T.ltos.push(curLto); curOc = null; curOut = null; last = curLto;
    } else if (r.lv === 'oc' || r.lv === 'sto') {
      if (twoLevel && r.num && r.num.includes('.')) curLto = findBy(T.ltos, r.num.split('.')[0]) || curLto;
      curOc = {...node(r), outs: [], lto: twoLevel ? curLto : null}; T.ocs.push(curOc); curOut = null; last = curOc;
    } else if (r.lv === 'out') {
      const parentNum = r.num && r.num.split('.').slice(0, -1).join('.');
      const parent = (parentNum && findBy(T.ocs, parentNum)) || ensureOc(r.human);
      curOut = {...node(r), acts: []}; parent.outs.push(curOut); curOc = parent; last = curOut;
    } else if (r.lv === 'act') {
      const outOf = num => {
        const pn = num && num.split('.').slice(0, -1).join('.');
        if (!pn) return null;
        return (curOc && curOc.outs.find(q => q.num === pn)) || T.ocs.flatMap(o => o.outs).find(q => q.num === pn) || null;
      };
      const fallback = () => {
        if (curOut) return curOut;
        const oc = ensureOc(r.human);
        curOut = {n: '', num: '', ind: [], b: [], mil: [], tg: [], v: [], a: [], acts: [], row: r.human}; oc.outs.push(curOut);
        warn(`Row ${r.human}: activities came before any output, so an empty output was added for them.`);
        return curOut;
      };
      // One cell may hold several activities, one per line; a numbered line ("1.2.1 …") goes to its own output.
      const raw = String(r.n).split('\n').map(x => x.trim()).filter(Boolean);
      const list = raw.length > 1 ? raw : [r.n];
      const rowParent = outOf(r.num);
      const touched = new Set();
      for (const line of list) {
        const ln = numOf(line.replace(/^\s*[•▪◦●○■□➢►\-*–]\s*/, ''));
        const parent = (ln && outOf(ln)) || rowParent || fallback();
        const text = items(line)[0] || '';
        if (text) parent.acts.push(text);
        touched.add(parent);
      }
      for (const parent of touched) { parent.actV = (parent.actV || []).concat(r.v); parent.actA = (parent.actA || []).concat(r.a); }
      last = null;
    }
  }
  return {T, twoLevel};
}

// Turns custom indicator lists into LogframeKit row content: [{t, b, m, tg, v}].
function indicatorsOf(nd, warn, label) {
  const n = Math.min(nd.ind.length, LIMITS.inds);
  if (nd.ind.length > LIMITS.inds) warn(`${label}: only the first ${LIMITS.inds} indicators were kept.`);
  const pick = (arr, i) => arr.length === n ? (arr[i] || '') : arr.length === 1 && n > 1 && i === 0 ? arr[0] : arr.length > n && i === n - 1 ? arr.slice(i).join('; ') : (arr[i] || '');
  const out = [];
  for (let i = 0; i < n; i++) out.push({t: nd.ind[i].slice(0, LIMITS.text), b: pick(nd.b, i), m: pick(nd.mil, i), tg: pick(nd.tg, i), v: pick(nd.v, i)});
  return out;
}

function toProject({T, twoLevel}, meta, warn) {
  const P = window.LFP, p = P.blank({ocs: []}), cut = s => String(s || '').slice(0, LIMITS.text);
  p.title = meta.title; p.fmt = meta.fmt; p.olv = twoLevel ? 'two' : 'one'; p.rows = {};
  const rowData = (id, nd, label, actRow) => {
    const d = {};
    if (!actRow && nd.ind && nd.ind.length) d.ind = indicatorsOf(nd, warn, label);
    const v = actRow ? nd.actV : null, a = actRow ? nd.actA : nd.a;
    if (actRow && v && v.length) d.v = cut(v.join('\n'));
    if (a && a.length) d.a = cut(a.join('\n'));
    if (Object.keys(d).length) p.rows[id] = d;
  };
  if (T.goal) {
    p.goal = cut([T.goal.n, ...T.goalExtra].filter(Boolean).join(' '));
    if (T.goalExtra.length) warn('More than one goal row was found; they were joined into one goal.');
    rowData('goal', T.goal, 'Goal');
  }
  const ltoIds = new Map();
  T.ltos.slice(0, LIMITS.ltos).forEach((l, k) => { const x = P.newLto(cut(l.n)); p.ltos.push(x); ltoIds.set(l, x.id); rowData(x.id, l, `Long-term outcome ${k + 1}`); });
  if (T.ltos.length > LIMITS.ltos) warn(`Only the first ${LIMITS.ltos} long-term outcomes were kept.`);
  T.ocs.slice(0, LIMITS.ocs).forEach((o, k) => { let j = 0;
    const oc = P.newOc(cut(o.n), o.lto ? ltoIds.get(o.lto) || '' : ''); oc.outs = [];
    rowData(oc.id, o, `Outcome ${k + 1}`);
    o.outs.slice(0, LIMITS.outs).forEach(q => {
      if ((q.acts || []).length > LIMITS.acts) warn(`An output had more than ${LIMITS.acts} activities; only the first ${LIMITS.acts} were kept.`);
      const out = P.newOut(cut(q.n), (q.acts || []).slice(0, LIMITS.acts).map(cut).join('\n'));
      oc.outs.push(out); j++; rowData(out.id, q, `Output ${k + 1}.${j}`); rowData(out.id + ':acts', q, '', true);
    });
    if (o.outs.length > LIMITS.outs) warn(`An outcome had more than ${LIMITS.outs} outputs; only the first ${LIMITS.outs} were kept.`);
    if (!oc.outs.length) oc.outs.push(P.newOut());
    p.ocs.push(oc);
  });
  if (T.ocs.length > LIMITS.ocs) warn(`Only the first ${LIMITS.ocs} outcomes were kept.`);
  if (!p.ocs.length) p.ocs.push(P.newOc());
  return p;
}

function guessFormat(headerTexts, hadIR, labels) {
  const h = headerTexts.join(' ').toLowerCase(), l = labels.join(' ').toLowerCase();
  if (hadIR) return 'us';
  if (/milestone/.test(h)) return 'fcdo';
  if (/intervention logic|sources? and means|overall objective|specific objective/.test(h + ' ' + l)) return 'eu';
  return 'std';
}

// Picks a grid by how many rows look like logframe rows.
function scoreGrid(g) {
  const hdr = findHeader(g.rows);
  if (!hdr) return {g, hdr: null, score: 0};
  const lv = g.rows.slice(hdr.row + 1).filter(r => r.some(c => levelOf(c.t) || sectionOf(c.t))).length;
  return {g, hdr, score: 10 + lv + Object.keys(hdr.map).length};
}

async function parse(file) {
  if (!file || typeof file.size !== 'number') fail('No file was selected.');
  if (file.size === 0) fail('That file is empty.');
  if (file.size > LIMITS.fileBytes) fail(`That file is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${LIMITS.fileBytes / 1048576} MB: save a copy with only the logframe table.`);
  const buf = await file.arrayBuffer(), bytes = new Uint8Array(buf);
  const ext = sniff(bytes, file.name);
  // Peek inside to know which Office file it really is, whatever its name.
  const entries = zipEntries(bytes);
  const kind = entries.some(e => e.name === 'word/document.xml') ? 'docx' : entries.some(e => e.name === 'xl/workbook.xml') ? 'xlsx' : null;
  if (!kind) fail(entries.some(e => e.name.startsWith('ppt/')) ? 'PowerPoint files cannot be imported. Use the Word or Excel version of your logframe.' : 'Only Excel (.xlsx) and Word (.docx) files can be imported.');
  const grids = kind === 'xlsx' ? await xlsxGrids(buf) : await docxGrids(bytes);

  const scored = grids.map(scoreGrid).sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best || !best.hdr) fail('We could not find the logframe columns (such as "Narrative summary", "Indicators" or "Means of verification"). ' + TEMPLATE_TIP);
  // Word logframes split across pages: add later tables with the same columns.
  let grid = best.g;
  if (kind === 'docx') {
    const width = best.g.rows[best.hdr.row].length, idx = grids.indexOf(best.g);
    const extra = grids.slice(idx + 1).filter(g => g.rows.length && g.rows[0].length === width);
    if (extra.length) grid = {name: best.g.name, rows: best.g.rows.concat(...extra.map(g => g.rows))};
  }
  const warnings = [], warn = m => { if (!warnings.includes(m) && warnings.length < 40) warnings.push(m); };
  const {rows, skipped} = readRows(grid, best.hdr);
  if (!rows.some(r => !r.cont)) fail('The columns were found, but no rows were recognised as Goal, Outcome, Output or Activity. Add a "Level" column or start each statement with its level (for example "Output 1.1: …"). ' + TEMPLATE_TIP);
  if (!rows.some(r => ['goal', 'lto', 'sto', 'oc', 'ir'].includes(r.lv))) warn('No goal or outcome rows were found. Check the levels in the preview.');
  const hadIR = rows.some(r => r.lv === 'ir' || r.lv === 'subir');
  const labels = grid.rows.slice(best.hdr.row + 1, best.hdr.row + 80).map(r => (r[best.hdr.map.lvl !== undefined ? best.hdr.map.lvl : best.hdr.map.narr] || {t: ''}).t.slice(0, 60));
  const tree = buildTree(rows, warn);
  if (skipped.length) warn(`${skipped.length} row${skipped.length > 1 ? 's were' : ' was'} skipped because the level could not be recognised.`);

  const headerRow = grid.rows[best.hdr.row].map(c => c.t);
  // Title: a "Project title: …" cell above the header, else the file name.
  let title = '';
  for (const r of grid.rows.slice(0, best.hdr.row)) for (const c of r) {
    const m = c.t.match(/^(project (title|name)|title)\s*[:\-–]\s*(.+)$/i); if (m && !title) title = m[3];
  }
  if (!title) title = String(file.name).replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const fmt = guessFormat(headerRow, hadIR, labels);
  const project = toProject(tree, {title: title.slice(0, 200), fmt}, warn);

  const n = {goal: project.goal ? 1 : 0, ltos: project.ltos.length, ocs: project.ocs.length,
    outs: project.ocs.reduce((a, o) => a + o.outs.filter(q => q.t).length, 0),
    acts: project.ocs.reduce((a, o) => a + o.outs.reduce((b, q) => b + LFP.lines(q.acts).length, 0), 0),
    inds: Object.values(project.rows).reduce((a, r) => a + (r.ind ? r.ind.length : 0), 0)};
  const used = Object.entries(best.hdr.map).map(([k, i]) => ({k, i, h: headerRow[i] || ''}));
  return {project, report: {file: file.name, kind, where: grid.name, headerRow: best.hdr.row + 1, columns: used, counts: n,
    warnings, skipped: skipped.slice(0, 50), fmt, twoLevel: tree.twoLevel}};
}

function guessSector(text, lib) {
  const t = String(text || '').toLowerCase();
  let best = null, top = 0;
  for (const [key, L] of Object.entries(lib || {})) {
    const kws = new Set(['goal', 'outcome', 'output'].flatMap(lv => (L[lv] || []).flatMap(i => i.kw || [])));
    let s = 0; kws.forEach(k => { if (k.length > 3 && t.includes(k)) s++; });
    if (s > top) { top = s; best = key; }
  }
  return best;
}

// Plain text of a .docx (paragraphs and tables, in order), for AI drafting. Same safety limits as parse().
async function docxText(file) {
  if (!file || file.size > LIMITS.fileBytes * 4) fail('That Word file is too large. The limit is 20 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  sniff(bytes, file.name);
  const entries = zipEntries(bytes), doc = entries.find(e => e.name === 'word/document.xml');
  if (!doc) fail('This is not a Word document (.docx).');
  const xml = new TextDecoder().decode(await unzip(bytes, doc));
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) fail('This Word file contains unsupported content and was not opened.');
  const dom = new DOMParser().parseFromString(xml, 'application/xml');
  if (dom.getElementsByTagName('parsererror').length) fail('This Word file is damaged and could not be read.');
  const body = dom.getElementsByTagNameNS(W, 'body')[0]; if (!body) return '';
  const para = p => { let s = ''; p.querySelectorAll('*').forEach(n => { if (n.namespaceURI !== W) return;
    if (n.localName === 't') s += n.textContent; else if (n.localName === 'tab') s += ' '; else if (n.localName === 'br' || n.localName === 'cr') s += '\n'; }); return s; };
  const out = [];
  const walk = el => { for (const n of el.childNodes) {
    if (n.namespaceURI !== W) continue;
    if (n.localName === 'p') out.push(para(n));
    else if (n.localName === 'tbl') [...n.childNodes].filter(r => r.localName === 'tr').forEach(tr =>
      out.push([...tr.childNodes].filter(c => c.localName === 'tc').map(tc => [...tc.childNodes].filter(x => x.localName === 'p').map(para).join(' ').trim()).join(' | ')));
    else if (n.localName === 'sdt' || n.localName === 'sdtContent') walk(n);
  } };
  walk(body);
  return out.join('\n');
}
return {parse, guessSector, levelOf, items, docxText, LIMITS, ImportError};
})();
