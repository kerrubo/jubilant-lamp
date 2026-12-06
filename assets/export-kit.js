// Small shared helpers for the Pro export modules (work plan, PIRS, risk register).
// Each export module builds its own document; this file only loads libraries and saves files.
window.LFXK = (() => {
'use strict';
const V = 'assets/vendor/';
const COLOR = {ink: '0B0B10', line: 'BBBBBB', green: '00A862', mist: 'EAFAF2', soft: 'F2FAF6', mute: '6B6F76', amber: 'F4C430', red: 'E06666', amberSoft: 'FFF2CC', redSoft: 'F8D7D5', greenSoft: 'D9F2E6'};
const CREDIT = 'Prepared with LogframeKit.';
function save(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
const docx = async () => { await LF.load(V + 'docx.min.js'); return window.docx; };
const excel = async () => { await LF.load(V + 'exceljs.min.js'); return window.ExcelJS; };
const pdf = async () => { await LF.load(V + 'jspdf.umd.min.js'); await LF.load(V + 'jspdf.plugin.autotable.min.js'); return window.jspdf.jsPDF; };
const xlsxBlob = async wb => new Blob([await wb.xlsx.writeBuffer()], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
// jsPDF's built-in fonts only cover basic Latin characters.
const pdfSafe = s => String(s || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x00-\xff]/g, '');
// Word page setups (twips). Usable widths leave 0.5" margins.
const PAGE = {landscape: {w: 16838, h: 11906, use: 15398}, portrait: {w: 11906, h: 16838, use: 10466}};
function wordSection(D, orient, title, children) {
  const pg = PAGE[orient];
  return {properties: {page: {size: {orientation: orient === 'landscape' ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT, width: orient === 'landscape' ? 11906 : 11906, height: 16838}, margin: {top: 720, bottom: 720, left: 720, right: 720}}},
    footers: {default: new D.Footer({children: [new D.Paragraph({alignment: D.AlignmentType.RIGHT, children: [new D.TextRun({text: `${title} · page `, size: 15, color: '777777', font: 'Calibri'}), new D.TextRun({children: [D.PageNumber.CURRENT], size: 15, color: '777777', font: 'Calibri'})]})]})},
    children};
}
return {save, docx, excel, pdf, xlsxBlob, pdfSafe, COLOR, CREDIT, PAGE, wordSection};
})();
