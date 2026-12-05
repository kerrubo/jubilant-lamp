// Donor-ready downloads: Word (.docx), Excel (.xlsx) and PDF.
// Input is a "model" built by generator.js from the tables on screen, so cell edits are included:
// { title, meta, cols, rows: [{cls, cells: [{list, items: [{t, src}]}]}], tt: {cols, rows: [[text]]},
//   toc: {png: Blob|null, w, h, statement: [text]}, credit, file }
window.LFX = (() => {
const V = 'assets/vendor/';
const COLOR = {ink: '0B0B10', head: 'FFFFFF', line: 'BBBBBB', goal: 'EAFAF2', oc: 'F2FAF6', io: 'F8FCFA', act: '6B6F76', src: '00824C'};
const FILL = cls => cls.includes('goal') ? COLOR.goal : cls.includes('oc1') ? COLOR.oc : cls.includes('io') ? COLOR.io : null;
// Relative column widths by heading position (level, narrative, indicators, baseline, [milestone], target, source, assumptions).
const weights = n => n === 8 ? [1.1, 2.4, 3.1, 1.1, 1.1, 1.0, 1.9, 1.9] : [1.1, 2.6, 3.3, 1.2, 1.1, 2.0, 2.0];
const cellText = (c, num = true) => c.items.map((x, i) => (c.list && num ? `${i + 1}. ` : '') + x.t + (x.src ? ` [${x.src}]` : '')).join('\n');
const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); };
const CREDIT = 'Prepared with LogframeKit. Indicators adapted from published frameworks; check them against your donor\'s requirements.';

/* ---------------- Word (.docx) ---------------- */
async function word(m) {
  await LF.load(V + 'docx.min.js');
  const D = window.docx;
  const border = {style: D.BorderStyle.SINGLE, size: 4, color: COLOR.line};
  const borders = {top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border};
  const run = (t, o = {}) => new D.TextRun({text: t, font: 'Calibri', size: o.size || 18, bold: o.bold, color: o.color, italics: o.italics});
  const paras = (c, o = {}) => c.items.length ? c.items.map((x, i) => new D.Paragraph({spacing: {after: 60}, children: [
      run((c.list ? `${i + 1}. ` : '') + x.t, o), ...(x.src ? [run(` [${x.src}]`, {size: 15, color: COLOR.src, bold: true})] : [])]})) : [new D.Paragraph('')];
  const PAGE_W = 15398;   // usable width in twips: A4 landscape (16838) minus 0.5" margins
  const table = (cols, rows, wts) => {
    const tot = wts.reduce((a, b) => a + b, 0), widths = wts.map(w => Math.round(PAGE_W * w / tot));
    const head = new D.TableRow({tableHeader: true, cantSplit: true, children: cols.map((c, i) => new D.TableCell({width: {size: widths[i], type: D.WidthType.DXA},
      shading: {type: D.ShadingType.CLEAR, color: 'auto', fill: COLOR.ink}, margins: {top: 80, bottom: 80, left: 100, right: 100},
      children: [new D.Paragraph({children: [run(c, {bold: true, color: COLOR.head, size: 17})]})]}))});
    const body = rows.map(r => new D.TableRow({children: r.cells.map((c, i) => new D.TableCell({width: {size: widths[i], type: D.WidthType.DXA},
      verticalAlign: D.VerticalAlign.TOP, margins: {top: 80, bottom: 80, left: 100, right: 100},
      ...(FILL(r.cls) ? {shading: {type: D.ShadingType.CLEAR, color: 'auto', fill: FILL(r.cls)}} : {}),
      children: paras(c, {bold: i === 0, color: r.cls.includes('act') && i > 0 ? COLOR.act : undefined})}))}));
    return new D.Table({width: {size: PAGE_W, type: D.WidthType.DXA}, columnWidths: widths, layout: D.TableLayoutType.FIXED, borders, rows: [head, ...body]});
  };
  const h = (t, lvl) => new D.Paragraph({heading: lvl, spacing: {before: 240, after: 120}, children: [new D.TextRun({text: t, font: 'Calibri', bold: true, size: lvl === D.HeadingLevel.TITLE ? 36 : 26, color: COLOR.ink})]});
  const children = [h(m.title || 'Logframe', D.HeadingLevel.TITLE), new D.Paragraph({spacing: {after: 200}, children: [run(m.meta, {color: '555555'})]}),
    h('Logframe', D.HeadingLevel.HEADING_1), table(m.cols, m.rows, weights(m.cols.length))];
  if (m.toc && (m.toc.png || m.toc.statement.length)) {
    children.push(new D.Paragraph({pageBreakBefore: true, children: []}), h('Theory of change', D.HeadingLevel.HEADING_1));
    if (m.toc.png) {
      const w = 960, hgt = Math.round(w * m.toc.h / m.toc.w);
      const fit = hgt > 560 ? 560 / hgt : 1;   // keep the diagram on one landscape page
      children.push(new D.Paragraph({children: [new D.ImageRun({type: 'png', data: new Uint8Array(await m.toc.png.arrayBuffer()), transformation: {width: Math.round(w * fit), height: Math.round(hgt * fit)}})]}));
    }
    m.toc.statement.forEach(t => children.push(new D.Paragraph({spacing: {after: 120}, children: [run(t, {size: 20})]})));
  }
  if (m.tt.rows.length) {
    children.push(new D.Paragraph({pageBreakBefore: true, children: []}), h('Indicator tracking table', D.HeadingLevel.HEADING_1));
    children.push(table(m.tt.cols, m.tt.rows.map(r => ({cls: '', cells: r.map(t => ({list: false, items: [{t}]}))})), [3.2, 1.4, 1.4, 0.9, 1.7, 2.0, 1.4, 1.2]));
  }
  if (m.credit) children.push(new D.Paragraph({spacing: {before: 240}, children: [run(CREDIT, {size: 15, color: '777777'})]}));
  const doc = new D.Document({creator: 'LogframeKit', title: m.title || 'Logframe', sections: [{
    properties: {page: {size: {orientation: D.PageOrientation.LANDSCAPE, width: 11906, height: 16838}, margin: {top: 720, bottom: 720, left: 720, right: 720}}},
    footers: {default: new D.Footer({children: [new D.Paragraph({alignment: D.AlignmentType.RIGHT, children: [run(`${m.title || 'Logframe'} · page `, {size: 15, color: '777777'}), new D.TextRun({children: [D.PageNumber.CURRENT], size: 15, color: '777777', font: 'Calibri'})]})]})},
    children}]});
  save(await D.Packer.toBlob(doc), m.file + '.docx');
}

/* ---------------- Excel (.xlsx) ---------------- */
async function excel(m) {
  await LF.load(V + 'exceljs.min.js');
  const wb = new window.ExcelJS.Workbook();
  wb.creator = 'LogframeKit'; wb.created = new Date();
  const thin = {style: 'thin', color: {argb: 'FF' + COLOR.line}};
  const box = {top: thin, left: thin, bottom: thin, right: thin};
  // Excel does not grow wrapped rows by itself when a file is opened, so heights are estimated.
  const rowHeight = (texts, widths) => Math.max(18, Math.min(409, 15 * Math.max(...texts.map((t, i) =>
    String(t).split('\n').reduce((a, ln) => a + Math.max(1, Math.ceil(ln.length / Math.max(8, widths[i] * 1.15))), 0)))) + 6);
  const sheet = (name, title, meta, cols, rows, widths) => {
    const ws = wb.addWorksheet(name, {pageSetup: {orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: {left: .4, right: .4, top: .5, bottom: .5, header: .2, footer: .2}},
      views: [{state: 'frozen', ySplit: 4}]});
    ws.columns = widths.map(w => ({width: w}));
    ws.mergeCells(1, 1, 1, cols.length); ws.getCell(1, 1).value = title; ws.getCell(1, 1).font = {bold: true, size: 14, name: 'Calibri'};
    ws.mergeCells(2, 1, 2, cols.length); ws.getCell(2, 1).value = meta; ws.getCell(2, 1).font = {color: {argb: 'FF555555'}, name: 'Calibri', size: 10};
    const hr = ws.getRow(4); hr.values = cols; hr.height = 22;
    hr.eachCell(c => { c.font = {bold: true, color: {argb: 'FFFFFFFF'}, name: 'Calibri', size: 10}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF' + COLOR.ink}}; c.border = box; c.alignment = {wrapText: true, vertical: 'middle'}; });
    rows.forEach((r, i) => {
      const row = ws.getRow(5 + i); row.values = r.texts; row.height = rowHeight(r.texts, widths);
      for (let c = 1; c <= cols.length; c++) {
        const cell = row.getCell(c);
        cell.border = box; cell.alignment = {wrapText: true, vertical: 'top'};
        cell.font = {name: 'Calibri', size: 10, bold: c === 1, color: r.cls.includes('act') && c > 1 ? {argb: 'FF' + COLOR.act} : undefined};
        if (FILL(r.cls)) cell.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF' + FILL(r.cls)}};
      }
    });
    ws.pageSetup.printTitlesRow = '4:4';
    ws.headerFooter.oddFooter = '&L' + (title || '').replace(/&/g, '&&') + '&RPage &P of &N';
    return ws;
  };
  const tot = weights(m.cols.length), base = m.cols.length === 8 ? 150 : 140;
  const widths = tot.map(w => Math.round(base * w / tot.reduce((a, b) => a + b, 0)));
  sheet('Logframe', m.title || 'Logframe', m.meta, m.cols, m.rows.map(r => ({cls: r.cls, texts: r.cells.map(c => cellText(c))})), widths);
  if (m.tt.rows.length) sheet('Tracking table', (m.title || 'Logframe') + ': indicator tracking table', m.meta, m.tt.cols, m.tt.rows.map(t => ({cls: '', texts: t})), [46, 18, 18, 11, 24, 30, 20, 16]);
  if (m.toc && (m.toc.png || m.toc.statement.length)) {
    const ws = wb.addWorksheet('Theory of change', {pageSetup: {orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0}});
    ws.getColumn(1).width = 150;
    ws.getCell(1, 1).value = (m.title || 'Project') + ': theory of change'; ws.getCell(1, 1).font = {bold: true, size: 14, name: 'Calibri'};
    let r = 3;
    if (m.toc.png) {
      const id = wb.addImage({buffer: await m.toc.png.arrayBuffer(), extension: 'png'});
      const w = 1000, hgt = Math.round(w * m.toc.h / m.toc.w);
      ws.addImage(id, {tl: {col: 0, row: 2}, ext: {width: w, height: hgt}});
      r = 3 + Math.ceil(hgt / 20) + 1;
    }
    m.toc.statement.forEach(t => { const c = ws.getCell(r, 1); c.value = t; c.alignment = {wrapText: true, vertical: 'top'}; c.font = {name: 'Calibri', size: 11}; ws.getRow(r).height = rowHeight([t], [150]); r++; });
    if (m.credit) { ws.getCell(r + 1, 1).value = CREDIT; ws.getCell(r + 1, 1).font = {size: 9, color: {argb: 'FF777777'}}; }
  }
  const buf = await wb.xlsx.writeBuffer();
  save(new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), m.file + '.xlsx');
}

/* ---------------- PDF ---------------- */
// The built-in PDF fonts only cover basic Latin characters, so typographic symbols are simplified.
const pdfText = s => String(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')
  .replace(/[•·]/g, '-').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/→/g, '->').replace(/[^\x00-\xFF]/g, '');
async function pdf(m) {
  await LF.load(V + 'jspdf.umd.min.js');
  await LF.load(V + 'jspdf.plugin.autotable.min.js');
  const {jsPDF} = window.jspdf;
  const doc = new jsPDF({orientation: 'landscape', unit: 'pt', format: 'a4'});
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 32;
  const rgb = hex => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  const title = (t, y) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(11, 11, 16); doc.text(pdfText(t), M, y); };
  title(m.title || 'Logframe', M + 10);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(85, 85, 85); doc.text(pdfText(m.meta), M, M + 26);
  const grid = (cols, rows, wts, startY) => {
    const tot = wts.reduce((a, b) => a + b, 0), avail = W - 2 * M, colStyles = {};
    wts.forEach((w, i) => colStyles[i] = {cellWidth: avail * w / tot});
    doc.autoTable({startY, margin: {left: M, right: M, top: M, bottom: 36}, head: [cols.map(pdfText)], body: rows.map(r => r.texts.map(pdfText)),
      theme: 'grid', columnStyles: colStyles,
      styles: {font: 'helvetica', fontSize: 7.6, cellPadding: 4, valign: 'top', overflow: 'linebreak', lineColor: rgb(COLOR.line), lineWidth: 0.5, textColor: [20, 20, 24]},
      headStyles: {fillColor: rgb(COLOR.ink), textColor: [255, 255, 255], fontStyle: 'bold'},
      didParseCell: d => { if (d.section !== 'body') return; const cls = rows[d.row.index].cls;
        if (FILL(cls)) d.cell.styles.fillColor = rgb(FILL(cls));
        if (d.column.index === 0) d.cell.styles.fontStyle = 'bold';
        if (cls.includes('act') && d.column.index > 0) d.cell.styles.textColor = rgb(COLOR.act); }});
  };
  grid(m.cols, m.rows.map(r => ({cls: r.cls, texts: r.cells.map(c => cellText(c))})), weights(m.cols.length), M + 40);
  if (m.toc && (m.toc.png || m.toc.statement.length)) {
    doc.addPage(); title('Theory of change', M + 10);
    let y = M + 26;
    if (m.toc.png) {
      const url = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(m.toc.png); });
      let w = W - 2 * M, hgt = w * m.toc.h / m.toc.w;
      if (hgt > H - y - 60) { hgt = H - y - 60; w = hgt * m.toc.w / m.toc.h; }
      doc.addImage(url, 'PNG', M, y, w, hgt); y += hgt + 14;
    }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(20, 20, 24);
    m.toc.statement.forEach(t => { const ls = doc.splitTextToSize(pdfText(t), W - 2 * M); if (y + ls.length * 12 > H - 40) { doc.addPage(); y = M + 10; } doc.text(ls, M, y); y += ls.length * 12 + 6; });
  }
  if (m.tt.rows.length) { doc.addPage(); title('Indicator tracking table', M + 10); grid(m.tt.cols, m.tt.rows.map(t => ({cls: '', texts: t})), [3.2, 1.4, 1.4, 0.9, 1.7, 2.0, 1.4, 1.2], M + 24); }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(120, 120, 120);
    if (m.credit) doc.text(pdfText(CREDIT), M, H - 16);
    doc.text(`Page ${i} of ${n}`, W - M, H - 16, {align: 'right'});
  }
  save(doc.output('blob'), m.file + '.pdf');
}

return {word, excel, pdf, pdfText};
})();
