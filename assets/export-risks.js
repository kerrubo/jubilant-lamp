// Risk register downloads: Excel (.xlsx) and Word (.docx).
// Input: {title, meta, file, credit, risks} where risks comes from LFRISK.model() in assets/risks.js.
window.LFXR = (() => {
'use strict';
const K = () => window.LFXK;
const COLS = ['No.', 'Level', 'Assumption / risk', 'Category', 'Likelihood', 'Impact', 'Rating', 'Mitigation', 'Owner'];
const fillFor = r => { const C = K().COLOR; return r === 3 ? C.redSoft : r === 2 ? C.amberSoft : r === 1 ? C.greenSoft : null; };
const values = (x, L) => [String(x.n), x.where, x.t || '(not described)', x.cat || '', L[x.l], L[x.i], L[x.rating], x.mit || '', x.own || ''];

async function excel(m) {
  const ExcelJS = await K().excel(), C = K().COLOR, L = m.risks.LEVEL;
  const wb = new ExcelJS.Workbook(); wb.creator = 'LogframeKit';
  const ws = wb.addWorksheet('Risk register', {views: [{state: 'frozen', ySplit: 4}],
    pageSetup: {orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '4:4'}});
  ws.columns = [{width: 6}, {width: 20}, {width: 46}, {width: 14}, {width: 12}, {width: 12}, {width: 11}, {width: 46}, {width: 18}];
  ws.addRow([`${m.title}: risk register`]).font = {bold: true, size: 14};
  ws.addRow([m.meta]).font = {color: {argb: 'FF555555'}};
  ws.addRow(['Rating = likelihood × impact (Low 1–2, Medium 3–4, High 6–9).']).font = {italic: true, size: 9, color: {argb: 'FF777777'}};
  const head = ws.addRow(COLS);
  head.eachCell(c => { c.font = {bold: true, color: {argb: 'FFFFFFFF'}}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF' + C.ink}}; c.alignment = {vertical: 'middle', wrapText: true}; });
  const thin = {style: 'thin', color: {argb: 'FFD0D0D0'}};
  m.risks.rows.forEach(x => {
    const row = ws.addRow(values(x, L));
    row.eachCell({includeEmpty: true}, c => { c.alignment = {vertical: 'top', wrapText: true}; c.border = {top: thin, bottom: thin, left: thin, right: thin}; c.font = {size: 10}; });
    const f = fillFor(x.rating); if (f) row.getCell(7).fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF' + f}};
    row.getCell(7).font = {bold: true, size: 10};
    row.height = Math.max(16, Math.ceil(Math.max(x.t.length, (x.mit || '').length) / 50) * 13 + 4);
  });
  ws.autoFilter = {from: {row: 4, column: 1}, to: {row: 4, column: COLS.length}};
  if (m.credit) { ws.addRow([]); ws.addRow([K().CREDIT]).font = {size: 8, color: {argb: 'FF888888'}}; }
  K().save(await K().xlsxBlob(wb), m.file + '-risk-register.xlsx');
}

async function word(m) {
  const D = await K().docx(), C = K().COLOR, L = m.risks.LEVEL, use = K().PAGE.landscape.use;
  const wts = [0.5, 1.5, 3.4, 1.1, 1.0, 1.0, 1.0, 3.4, 1.4], tot = wts.reduce((a, b) => a + b, 0), widths = wts.map(w => Math.round(use * w / tot));
  const border = {style: D.BorderStyle.SINGLE, size: 4, color: 'BBBBBB'};
  const borders = {top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border};
  const run = (t, o = {}) => new D.TextRun({text: String(t), font: 'Calibri', size: o.size || 17, bold: o.bold, color: o.color, italics: o.italics});
  const cell = (t, w, o = {}) => new D.TableCell({width: {size: w, type: D.WidthType.DXA}, margins: {top: 50, bottom: 50, left: 80, right: 80},
    ...(o.fill ? {shading: {type: D.ShadingType.CLEAR, color: 'auto', fill: o.fill}} : {}),
    children: String(t || '').split('\n').map(x => new D.Paragraph({children: x ? [run(x, o)] : []}))});
  const head = new D.TableRow({tableHeader: true, cantSplit: true, children: COLS.map((c, i) => cell(c, widths[i], {bold: true, color: 'FFFFFF', fill: C.ink}))});
  const rows = m.risks.rows.map(x => new D.TableRow({cantSplit: true, children: values(x, L).map((v, i) => cell(v, widths[i], i === 6 ? {bold: true, fill: fillFor(x.rating)} : {}))}));
  const children = [
    new D.Paragraph({spacing: {after: 80}, children: [run(`${m.title}: risk register`, {bold: true, size: 32})]}),
    new D.Paragraph({spacing: {after: 80}, children: [run(m.meta, {color: '555555', size: 18})]}),
    new D.Paragraph({spacing: {after: 160}, children: [run('Rating = likelihood × impact (Low 1–2, Medium 3–4, High 6–9).', {italics: true, color: '777777', size: 16})]}),
    new D.Table({width: {size: use, type: D.WidthType.DXA}, columnWidths: widths, layout: D.TableLayoutType.FIXED, borders, rows: [head, ...rows]})
  ];
  if (m.credit) children.push(new D.Paragraph({spacing: {before: 200}, children: [run(K().CREDIT, {size: 14, color: '888888'})]}));
  const doc = new D.Document({creator: 'LogframeKit', title: m.title + ' risk register', sections: [K().wordSection(D, 'landscape', m.title + ' risk register', children)]});
  K().save(await D.Packer.toBlob(doc), m.file + '-risk-register.docx');
}
return {excel, word};
})();
