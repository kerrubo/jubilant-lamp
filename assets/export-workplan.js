// Work plan (Gantt chart) downloads: Excel (.xlsx) and Word (.docx).
// Input: {title, meta, file, credit, plan} where plan comes from LFWP.model() in assets/workplan.js.
window.LFXW = (() => {
'use strict';
const K = () => window.LFXK;

async function excel(m) {
  const ExcelJS = await K().excel(), C = K().COLOR, wp = m.plan;
  const wb = new ExcelJS.Workbook(); wb.creator = 'LogframeKit'; wb.created = new Date();
  const fixed = 4, n = wp.periods.length;
  const ws = wb.addWorksheet('Work plan', {views: [{state: 'frozen', xSplit: fixed, ySplit: 4}],
    pageSetup: {orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '4:4', margins: {left: .4, right: .4, top: .5, bottom: .5, header: .3, footer: .3}}});
  ws.columns = [{width: 8}, {width: 46}, {width: 16}, {width: 16}, ...wp.periods.map(() => ({width: wp.unit === 'quarter' ? 7 : 5.2}))];
  const title = ws.addRow([`${m.title}: activity work plan`]); title.font = {bold: true, size: 14};
  ws.addRow([m.meta]).font = {color: {argb: 'FF555555'}};
  ws.addRow([wp.unit === 'quarter' ? 'Shown by quarter.' : 'Shown by month.' + (wp.start ? '' : ' M1 is the first month of the project.')]).font = {italic: true, color: {argb: 'FF777777'}, size: 9};
  const head = ws.addRow(['No.', 'Activity', 'Start', 'End', ...wp.periods.map(p => p.label + (p.sub ? '\n' + p.sub : ''))]);
  head.height = wp.periods.some(p => p.sub) ? 30 : 18;
  head.eachCell(c => { c.font = {bold: true, color: {argb: 'FFFFFFFF'}, size: 9}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF' + C.ink}};
    c.alignment = {horizontal: 'center', vertical: 'middle', wrapText: true}; });
  head.getCell(2).alignment = {vertical: 'middle'};
  const thin = {style: 'thin', color: {argb: 'FFD0D0D0'}}, border = {top: thin, bottom: thin, left: thin, right: thin};
  wp.rows.forEach(r => {
    if (r.type === 'out') {
      const row = ws.addRow([r.num, `${r.label} ${r.num}: ${r.t}`]);
      ws.mergeCells(row.number, 2, row.number, fixed + n);
      row.eachCell({includeEmpty: true}, c => { c.font = {bold: true, size: 10}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF' + C.mist}}; c.border = border; c.alignment = {vertical: 'top', wrapText: true}; });
      return;
    }
    const [s, e] = r.s ? r.when.split(' – ') : ['Not scheduled', ''];
    const row = ws.addRow([r.num, r.t, s, e || s, ...r.cells.map(() => '')]);
    row.eachCell({includeEmpty: true}, (c, i) => {
      c.border = border; c.font = {size: 10}; c.alignment = {vertical: 'top', wrapText: i <= fixed};
      if (i > fixed && r.cells[i - fixed - 1]) c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF' + C.green}};
    });
    if (!r.s) row.getCell(3).font = {italic: true, color: {argb: 'FF999999'}, size: 10};
    // Rough row height so wrapped activity text is visible.
    row.height = Math.max(16, Math.ceil(r.t.length / 52) * 13 + 4);
  });
  if (m.credit) { ws.addRow([]); ws.addRow([K().CREDIT]).font = {size: 8, color: {argb: 'FF888888'}}; }
  K().save(await K().xlsxBlob(wb), m.file + '-work-plan.xlsx');
}

async function word(m) {
  const D = await K().docx(), C = K().COLOR;
  // Long month-by-month plans do not fit a page across: Word uses quarters beyond 24 months.
  let wp = m.plan, note = '';
  if (wp.unit === 'month' && wp.periods.length > 24 && m.quarterModel) { wp = m.quarterModel; note = 'This plan is longer than 24 months, so the Word version is shown by quarter.'; }
  const n = wp.periods.length, use = K().PAGE.landscape.use;
  const fixedW = [700, 4300, 1500, 1500], left = use - fixedW.reduce((a, b) => a + b, 0);
  const pw = Math.max(180, Math.floor(left / n)), widths = [...fixedW, ...Array(n).fill(pw)];
  const border = {style: D.BorderStyle.SINGLE, size: 4, color: 'C8C8C8'};
  const borders = {top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border};
  const run = (t, o = {}) => new D.TextRun({text: String(t), font: 'Calibri', size: o.size || 16, bold: o.bold, color: o.color, italics: o.italics});
  const cell = (t, w, o = {}) => new D.TableCell({width: {size: w, type: D.WidthType.DXA}, columnSpan: o.span, verticalAlign: o.center ? D.VerticalAlign.CENTER : D.VerticalAlign.TOP,
    margins: {top: 40, bottom: 40, left: 60, right: 60}, ...(o.fill ? {shading: {type: D.ShadingType.CLEAR, color: 'auto', fill: o.fill}} : {}),
    children: String(t).split('\n').map(x => new D.Paragraph({alignment: o.center ? D.AlignmentType.CENTER : D.AlignmentType.LEFT, children: x ? [run(x, o)] : []}))});
  const head = new D.TableRow({tableHeader: true, cantSplit: true, children: ['No.', 'Activity', 'Start', 'End', ...wp.periods.map(p => p.label + (p.sub ? '\n' + p.sub : ''))]
    .map((t, i) => cell(t, widths[i], {bold: true, color: 'FFFFFF', fill: C.ink, size: n > 18 && i >= 4 ? 12 : 15, center: i >= 4}))});
  const rows = wp.rows.map(r => {
    if (r.type === 'out') return new D.TableRow({cantSplit: true, children: [cell(r.num, widths[0], {bold: true, fill: C.mist}), cell(`${r.label} ${r.num}: ${r.t}`, widths.slice(1).reduce((a, b) => a + b, 0), {bold: true, fill: C.mist, span: n + 3})]});
    const [s, e] = r.s ? r.when.split(' – ') : ['Not scheduled', ''];
    return new D.TableRow({cantSplit: true, children: [cell(r.num, widths[0]), cell(r.t, widths[1]), cell(s, widths[2], {italics: !r.s, color: r.s ? undefined : '999999'}), cell(e || s, widths[3], {italics: !r.s, color: r.s ? undefined : '999999'}),
      ...r.cells.map((on, i) => cell('', widths[4 + i], on ? {fill: C.green} : {}))]});
  });
  const children = [
    new D.Paragraph({spacing: {after: 80}, children: [run(`${m.title}: activity work plan`, {bold: true, size: 32})]}),
    new D.Paragraph({spacing: {after: 160}, children: [run(m.meta, {color: '555555', size: 18})]}),
    ...(note ? [new D.Paragraph({spacing: {after: 120}, children: [run(note, {italics: true, color: '777777', size: 16})]})] : []),
    new D.Table({width: {size: use, type: D.WidthType.DXA}, columnWidths: widths, layout: D.TableLayoutType.FIXED, borders, rows: [head, ...rows]})
  ];
  if (m.credit) children.push(new D.Paragraph({spacing: {before: 200}, children: [run(K().CREDIT, {size: 14, color: '888888'})]}));
  const doc = new D.Document({creator: 'LogframeKit', title: m.title + ' work plan', sections: [K().wordSection(D, 'landscape', m.title + ' work plan', children)]});
  K().save(await D.Packer.toBlob(doc), m.file + '-work-plan.docx');
}
return {excel, word};
})();
