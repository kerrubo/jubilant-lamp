// PIRS downloads: Word (.docx) and PDF, one indicator per page.
// Input: {title, meta, file, credit, sheets} where sheets come from LFPIRS.sheets() in assets/pirs.js.
window.LFXP = (() => {
'use strict';
const K = () => window.LFXK;
const rowsOf = sh => {
  const out = [{label: 'Indicator', value: sh.t, strong: true}, {label: 'Result measured', value: `${sh.lv}: ${sh.result || ''}`}];
  window.LFPIRS.FIELDS.forEach(([sec, fs]) => {
    out.push({section: sec});
    fs.forEach(([k, label]) => out.push({label, value: sh.f[k] || '—'}));
  });
  return out;
};

async function word(m) {
  const D = await K().docx(), C = K().COLOR, use = K().PAGE.portrait.use;
  const widths = [3000, use - 3000];
  const border = {style: D.BorderStyle.SINGLE, size: 4, color: 'BBBBBB'};
  const borders = {top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border};
  const run = (t, o = {}) => new D.TextRun({text: String(t), font: 'Calibri', size: o.size || 19, bold: o.bold, color: o.color, italics: o.italics});
  const paras = (t, o) => String(t || '').split('\n').map(x => new D.Paragraph({spacing: {after: 40}, children: [run(x, o)]}));
  const cell = (t, w, o = {}) => new D.TableCell({width: {size: w, type: D.WidthType.DXA}, columnSpan: o.span, margins: {top: 60, bottom: 60, left: 100, right: 100},
    ...(o.fill ? {shading: {type: D.ShadingType.CLEAR, color: 'auto', fill: o.fill}} : {}), children: paras(t, o)});
  const children = [
    new D.Paragraph({spacing: {after: 80}, children: [run(m.title, {bold: true, size: 36})]}),
    new D.Paragraph({spacing: {after: 120}, children: [run('Performance Indicator Reference Sheets (PIRS)', {bold: true, size: 26, color: C.green})]}),
    new D.Paragraph({spacing: {after: 200}, children: [run(m.meta, {color: '555555'})]}),
    new D.Paragraph({spacing: {after: 120}, children: [run(`Contents: ${m.sheets.length} indicator${m.sheets.length === 1 ? '' : 's'}`, {bold: true})]}),
    ...m.sheets.map(sh => new D.Paragraph({spacing: {after: 40}, children: [run(`PIRS ${sh.n}. ${sh.t} (${sh.lv})`, {size: 18})]}))
  ];
  m.sheets.forEach(sh => {
    children.push(new D.Paragraph({pageBreakBefore: true, spacing: {after: 120}, children: [run(`PIRS ${sh.n}: ${sh.t}`, {bold: true, size: 26})]}));
    const rows = rowsOf(sh).map(r => r.section
      ? new D.TableRow({cantSplit: true, children: [cell(r.section, use, {span: 2, bold: true, color: 'FFFFFF', fill: C.ink})]})
      : new D.TableRow({cantSplit: true, children: [cell(r.label, widths[0], {bold: true, fill: C.mist, size: 18}), cell(r.value, widths[1], {bold: r.strong})]}));
    children.push(new D.Table({width: {size: use, type: D.WidthType.DXA}, columnWidths: widths, layout: D.TableLayoutType.FIXED, borders, rows}));
    if (m.credit) children.push(new D.Paragraph({spacing: {before: 120}, children: [run(K().CREDIT, {size: 14, color: '888888'})]}));
  });
  const doc = new D.Document({creator: 'LogframeKit', title: m.title + ' PIRS', sections: [K().wordSection(D, 'portrait', m.title + ' PIRS', children)]});
  K().save(await D.Packer.toBlob(doc), m.file + '-PIRS.docx');
}

async function pdf(m) {
  const JsPDF = await K().pdf(), S = K().pdfSafe;
  const doc = new JsPDF({unit: 'pt', format: 'a4'}), W = doc.internal.pageSize.getWidth(), M = 40;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text(S(m.title), M, 60, {maxWidth: W - 2 * M});
  doc.setFontSize(13); doc.setTextColor(0, 130, 76); doc.text('Performance Indicator Reference Sheets (PIRS)', M, 84);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90); doc.text(S(m.meta), M, 102, {maxWidth: W - 2 * M});
  doc.setTextColor(0); let y = 130;
  m.sheets.forEach(sh => { const lines = doc.splitTextToSize(S(`PIRS ${sh.n}. ${sh.t} (${sh.lv})`), W - 2 * M); if (y + lines.length * 12 > 800) { doc.addPage(); y = 50; } doc.text(lines, M, y); y += lines.length * 12 + 4; });
  m.sheets.forEach(sh => {
    doc.addPage();
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); const head = doc.splitTextToSize(S(`PIRS ${sh.n}: ${sh.t}`), W - 2 * M); doc.text(head, M, 50);
    doc.autoTable({startY: 50 + head.length * 15 + 4, margin: {left: M, right: M}, theme: 'grid', styles: {font: 'helvetica', fontSize: 9, cellPadding: 4, valign: 'top', lineColor: 190, lineWidth: .5, textColor: 20},
      columnStyles: {0: {cellWidth: 150, fontStyle: 'bold', fillColor: [234, 250, 242]}},
      body: rowsOf(sh).map(r => r.section ? [{content: S(r.section), colSpan: 2, styles: {fillColor: [11, 11, 16], textColor: 255, fontStyle: 'bold'}}] : [S(r.label), S(r.value)])});
  });
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120); doc.text(S(`${m.title} PIRS · page ${i} of ${n}`) + (m.credit ? ' · ' + K().CREDIT : ''), M, doc.internal.pageSize.getHeight() - 20); }
  K().save(doc.output('blob'), m.file + '-PIRS.pdf');
}
return {word, pdf};
})();
