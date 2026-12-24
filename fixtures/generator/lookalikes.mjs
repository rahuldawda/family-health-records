// STORY-007: made-up pages that look removable but hold a result (must be kept), and true removable pages, for the page-removal classifier.
// Rule: a page showing any result (a number, or a word such as "Reactive") is kept. Each case page sits beside a normal value page.
// held-back/ is NOT for calibration or threshold tuning: measure on it only. Deterministic: fixed PDF dates, no clock, random or network input.
// No real person, lab or report. Run: npm ci && node lookalikes.mjs [--out <dir>]   (default: ../lookalikes)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb, pushGraphicsState, popGraphicsState, beginText, endText, setFontAndSize, moveText, showText, PDFHexString } from 'pdf-lib';
import { Fixture, R, PW, PH } from './builder.mjs';
import { glyph } from './font.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const argOut = process.argv.indexOf('--out');
const outRoot = path.resolve(argOut > 0 ? process.argv[argOut + 1] : path.join(here, '..', 'lookalikes'));
const DATE = new Date('2026-01-01T00:00:00Z');

// ---------- extra drawing: outlines (no text layer), Devanagari, form XObject
const outline = (p, x, y, s, size = 9) => p.ops.push({ t: 'outline', x, y, s, size });
const deva = (p, x, y, s, size = 10) => p.ops.push({ t: 'deva', x, y, s, size });
const results = (p, ...list) => { p.results = list; };

// A Type0 font with a ToUnicode map and no font program: the text layer reads as Devanagari and no font file is needed (a viewer substitutes its own).
function devaFont(pdf, chars) {
  const hex = (n) => n.toString(16).padStart(4, '0').toUpperCase();
  const cmap = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Adobe-Identity-UCS def /CMapType 2 def\n1 begincodespacerange <0000> <FFFF> endcodespacerange\n${chars.length} beginbfchar\n${chars.map((c) => `<${hex(c.codePointAt(0))}> <${hex(c.codePointAt(0))}>`).join('\n')}\nendbfchar\nendcmap CMapName currentdict /CMap defineresource pop end end`;
  const c = pdf.context;
  const desc = c.register(c.obj({ Type: 'FontDescriptor', FontName: 'SyntheticDeva', Flags: 4, FontBBox: [0, -200, 1000, 900], ItalicAngle: 0, Ascent: 900, Descent: -200, CapHeight: 700, StemV: 80 }));
  const cid = c.register(c.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'SyntheticDeva', CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Identity'), Supplement: 0 }, FontDescriptor: desc, DW: 500, CIDToGIDMap: 'Identity' }));
  return c.register(c.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'SyntheticDeva', Encoding: 'Identity-H', DescendantFonts: [cid], ToUnicode: c.register(c.stream(cmap)) }));
}

function drawOps(page, ops, fonts) {
  const g = (v) => rgb(v, v, v);
  for (const o of ops) {
    if (o.t === 'text') page.drawText(o.s, { x: o.x, y: PH - o.y - o.size * 0.8, size: o.size, font: o.bold ? fonts.bold : fonts.reg, color: g(o.gray) });
    else if (o.t === 'line') page.drawLine({ start: { x: o.x1, y: PH - o.y1 }, end: { x: o.x2, y: PH - o.y2 }, thickness: o.w, color: g(o.gray) });
    else if (o.t === 'rect') {
      const opt = { x: o.x, y: PH - o.y - o.h, width: o.w, height: o.h };
      if (o.fill != null) opt.color = g(o.fill);
      if (o.stroke != null) { opt.borderColor = g(o.stroke); opt.borderWidth = o.sw; }
      page.drawRectangle(opt);
    } else if (o.t === 'outline') { // one filled path per character, as a print driver that converts text to curves does
      const k = o.size * 0.11;
      [...o.s].forEach((ch, i) => {
        let d = '';
        glyph(ch).forEach((row, ry) => row.forEach((on, rx) => { if (on) d += `M${(rx * k).toFixed(2)} ${(ry * k).toFixed(2)}h${k.toFixed(2)}v${k.toFixed(2)}h-${k.toFixed(2)}z`; }));
        if (d) page.drawSvgPath(d, { x: o.x + i * 6 * k, y: PH - o.y, color: g(0), borderWidth: 0 });
      });
    } else if (o.t === 'deva') {
      const name = page.node.newFontDictionary('Deva', fonts.deva);
      page.pushOperators(pushGraphicsState(), beginText(), setFontAndSize(name, o.size), moveText(o.x, PH - o.y - o.size * 0.8), showText(PDFHexString.of([...o.s].map((c) => c.codePointAt(0).toString(16).padStart(4, '0')).join(''))), endText(), popGraphicsState());
    }
  }
}

async function render(id, fx) {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.setTitle(id); pdf.setProducer('fixtures-generator'); pdf.setCreator('fixtures-generator'); pdf.setCreationDate(DATE); pdf.setModificationDate(DATE);
  const chars = [...new Set(fx.pages.flatMap((p) => p.ops.filter((o) => o.t === 'deva').flatMap((o) => [...o.s])))].sort();
  const fonts = { reg: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold), deva: chars.length ? devaFont(pdf, chars) : null };
  for (const p of fx.pages) {
    const page = pdf.addPage([PW, PH]);
    if (p.xobject) { // the page's body is a form XObject, the footer is drawn on the page itself
      const src = await PDFDocument.create({ updateMetadata: false });
      const sf = { reg: await src.embedFont(StandardFonts.Helvetica), bold: await src.embedFont(StandardFonts.HelveticaBold) };
      drawOps(src.addPage([PW, PH]), p.ops, sf);
      const [form] = await pdf.embedPdf(await src.save(), [0]);
      page.drawPage(form, { x: 0, y: 0 });
    } else drawOps(page, p.ops, fonts);
  }
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

// ---------- the page every document carries beside its case page
function valuePage(f) {
  const p = f.page(); let y = p.header(); y = p.title(y, 'LIPID PROFILE'); y = p.section(y, 'Lipid Profile');
  p.rows(y, [R('CHOL_TOTAL', 'Total Cholesterol', '212', 'mg/dL', '< 200', 'H'), R('TG', 'Triglycerides', '168', 'mg/dL', '< 150', 'H'), R('HDL_C', 'HDL Cholesterol', '42', 'mg/dL', '> 40'), R('LDL_C', 'LDL Cholesterol', '136', 'mg/dL', '< 100', 'H')]);
  p.results = ['212', '168', '42', '136'];
}
const keepPage = (f, kind) => f.page(kind);
const dropPage = (f, kind) => f.page(kind, { keep: false, removed: true });
const body = (p, title) => { const y = p.header(true); return title ? p.title(y, title, 13) : y + 10; };
const prose = (kind, title, lines, found) => (f) => { const p = keepPage(f, kind); p.paragraph(40, body(p, title), lines, 10, 16); results(p, ...found); };
const noResult = (kind, title, lines) => (f) => { const p = dropPage(f, kind); p.paragraph(40, body(p, title), lines, 10, 16); };
const monthly = (labels, v) => labels.map((label, i) => ({ label, v: v[i] }));
const pointLabels = (p, x, y, w, h, data, ticks) => { // the number printed above each point of Page.lines
  const bh = h - 44, top = y + 22, [mn, mx] = [ticks[0], ticks[ticks.length - 1]], step = (w - 60) / (data.length - 1);
  data.forEach((d, i) => p.text(x + 46 + i * step, top + bh - ((d.v - mn) / (mx - mn)) * bh - 12, String(d.v), { size: 8, align: 'c' }));
};
const card = (title, rows) => (f) => { const p = keepPage(f, 'values'); const y = body(p, title); rows.forEach(([k, v], i) => { p.text(180, y + 20 + i * 22, k, { size: 11, bold: true }); p.text(330, y + 20 + i * 22, v, { size: 11 }); }); results(p, ...rows.map((r) => r[1])); };
const outlineTable = (title, rows, textNames) => (f) => {
  const p = keepPage(f, 'values'); p.footer = !!textNames; let y = 90;
  const draw = (x, yy, s, size) => (textNames ? p.text(x, yy, s, { size }) : outline(p, x, yy, s, size));
  draw(40, 50, title, 13);
  for (const [name, value, unit, ref] of rows) { draw(40, y, name, 10); outline(p, 260, y, value, 10); draw(330, y, unit, 10); draw(440, y, ref, 10); y += 20; }
  if (!textNames) outline(p, 40, 812, 'SYNTHETIC TEST DOCUMENT - NOT A REAL REPORT', 8);
  results(p, ...rows.map((r) => r[1]));
};
const xobjectTable = (title, rows) => (f) => { const p = keepPage(f, 'values'); p.xobject = true; let y = p.header(); y = p.title(y, title); y = p.section(y, title); p.rows(y, rows.map(([n, v, u, r]) => R(null, n, v, u, r))); results(p, ...rows.map((r) => r[1])); };
const lineGraph = (kind, title, data, ticks, opts) => (f) => {
  const keep = opts.points || opts.latest; const p = keep ? keepPage(f, 'graph') : dropPage(f, 'graph'); const y = body(p);
  p.lines(60, y + 20, 480, 260, title, data, ticks);
  if (opts.points) { pointLabels(p, 60, y + 20, 480, 260, data, ticks); results(p, ...data.map((d) => String(d.v))); }
  if (opts.latest) { p.text(60, y + 300, opts.latest, { size: 11, bold: true }); results(p, opts.latest); }
};
const barGraph = (title, data, ticks) => (f) => {
  const p = keepPage(f, 'graph'); const y = body(p); p.bars(60, y + 20, 480, 260, title, data, ticks);
  const bw = (480 - 50) / data.length, top = y + 42, bh = 216, max = ticks[ticks.length - 1];
  data.forEach((d, i) => p.text(60 + 44 + i * bw + bw * 0.27, top + bh - (d.v / max) * bh - 12, String(d.v), { size: 8, align: 'c' }));
  results(p, ...data.map((d) => String(d.v)));
};
const devaPage = (lines, found) => (f) => { const p = keepPage(f, 'values'); const y = body(p); lines.forEach((l, i) => deva(p, 40, y + 20 + i * 20, l, 11)); results(p, ...found); };
const columnOnly = (title, rows) => (f) => { // one item per cell; the names are on the page before
  const p = keepPage(f, 'values'); const y = body(p, title); p.text(300, y, 'Result', { size: 10, bold: true }); p.text(380, y, 'Unit', { size: 10, bold: true });
  rows.forEach(([v, u], i) => { p.text(300, y + 22 + i * 18, v, { size: 10 }); p.text(380, y + 22 + i * 18, u, { size: 10 }); }); results(p, ...rows.map((r) => r[0]));
};
const stacked = (title, rows) => (f) => { // the name on one line, the value on the next
  const p = keepPage(f, 'values'); let y = body(p, title);
  for (const [name, value] of rows) { p.text(40, y, name, { size: 11, bold: true }); p.text(56, y + 18, value, { size: 11 }); y += 44; }
  results(p, ...rows.map((r) => r[1]));
};

const AXIS_YEARS = ['2021', '2022', '2023', '2024', '2025', '2026'];
const DISCLAIMER = ['This report must be interpreted by a qualified doctor.', 'The laboratory is not liable for any use of this report without medical advice.', 'Terms and conditions apply. Partial reproduction of this report is not permitted.'];

// ---------- the cases: [shape, [variant a, variant b]]; each variant is [description, build]
const SHAPES = [
  ['prose-value', [
    ['Summary heading over sentences that state results with units', prose('summary_with_values', 'SUMMARY', ['Your haemoglobin is 9.2 g/dL, which is below the range printed for this test.', 'Blood pressure recorded at the sample counter was 150/95 mmHg.', 'Please discuss these results with your doctor.'], ['9.2', '150/95'])],
    ['Comments with results as words and numbers, no unit anywhere', prose('summary_with_values', 'COMMENTS', ['Sugar control over three months, the HbA1c, has come out at 8.4 for this visit.', 'Your vitamin D reading of fourteen, that is 14, is lower than it was last year.', 'Kindly repeat the tests as your doctor advises.'], ['8.4', '14'])],
  ]],
  ['advice-value', [
    ['Advice text quoting one result inside a paragraph', prose('summary_with_values', 'HEALTH ADVICE', ['Walk for thirty minutes on most days and keep a regular sleep routine.', 'Since your LDL cholesterol is 162, prefer foods cooked with less oil.', 'Drink water through the day and avoid late meals.'], ['162'])],
    ['Unheaded advice with a TSH result in the last sentence', prose('summary_with_values', null, ['Thank you for choosing our collection centre for your tests.', 'A balanced diet and daily activity are good habits for everyone.', 'At this visit the thyroid stimulating hormone was 7.9 so see your doctor.'], ['7.9'])],
  ]],
  ['graph-points', [
    ['Trend line with a number on every point', lineGraph('graph', 'HbA1c trend', monthly(['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Oct'], [7.9, 7.6, 7.4, 7.7, 7.2, 6.9]), [6, 7, 8, 9], { points: true })],
    ['Bar chart with a number on every bar, years on the axis', barGraph('Total Cholesterol by year', monthly(AXIS_YEARS, [231, 224, 219, 226, 214, 208]), [0, 100, 200, 300])],
  ]],
  ['graph-latest', [
    ['Unlabelled trend with "Latest: 242" under it', lineGraph('graph', 'Total Cholesterol trend', monthly(AXIS_YEARS, [210, 219, 225, 231, 238, 242]), [180, 200, 220, 240, 260], { latest: 'Latest: 242' })],
    ['Unlabelled trend with the current value and unit under it', lineGraph('graph', 'Fasting sugar chart', monthly(['Q1', 'Q2', 'Q3', 'Q4'], [118, 124, 131, 127]), [90, 110, 130, 150], { latest: 'Current value 127 mg/dL' })],
  ]],
  ['single-card', [
    ['Page 1 card with the blood group only', card('BLOOD GROUP CARD', [['ABO Group', 'B'], ['Rh (D) Type', 'Positive']])],
    ['Page 1 card with weight, blood pressure and pulse', card('VITALS', [['Weight', '68 kg'], ['Blood Pressure', '128/84 mmHg'], ['Pulse', '76 /min']])],
  ]],
  ['outlines', [
    ['Whole table drawn as vector outlines, no text layer at all', outlineTable('HAEMATOLOGY', [['HAEMOGLOBIN', '10.4', 'G/DL', '12.0 - 15.0'], ['PLATELETS', '1.8', 'LAKHS', '1.5 - 4.1'], ['WBC', '11800', '/CUMM', '4000 - 11000']], false)],
    ['Names and units are text, the result digits are outlines', outlineTable('THYROID PROFILE', [['TSH', '6.8', 'uIU/mL', '0.4 - 4.2'], ['Free T4', '1.1', 'ng/dL', '0.9 - 1.7']], true)],
  ]],
  ['xobject', [
    ['Liver table inside a form XObject', xobjectTable('LIVER FUNCTION TEST', [['SGPT (ALT)', '64', 'U/L', '7 - 56'], ['SGOT (AST)', '48', 'U/L', '10 - 40']])],
    ['Kidney table inside a form XObject', xobjectTable('KIDNEY FUNCTION TEST', [['Creatinine', '1.4', 'mg/dL', '0.7 - 1.3'], ['Urea', '46', 'mg/dL', '17 - 43']])],
  ]],
  ['value-column', [
    ['Second page of a two-page table: result and unit columns only', columnOnly('RESULTS (continued)', [['13.1', 'g/dL'], ['4.6', 'mill/cumm'], ['41.2', '%'], ['89.6', 'fL']])],
    ['Result and unit columns only, without a title', columnOnly(null, [['104', 'mg/dL'], ['6.1', '%'], ['1.0', 'mg/dL']])],
  ]],
  ['name-then-value', [
    ['Test name on one line and the value on the next', stacked('REPORT', [['Fasting Plasma Glucose', '132'], ['Glycated Haemoglobin', '7.1']])],
    ['Stacked names and values for tests outside the dictionary', stacked('SPECIAL TESTS', [['Serum Amylase', '88 U/L'], ['Serum Lipase', '41 U/L']])],
  ]],
  ['word-results', [
    ['Serology results in words and a titre', card('SEROLOGY', [['HBsAg', 'Non Reactive'], ['HCV Antibody', 'Reactive'], ['Malaria Antigen', 'Not Detected'], ['Widal TO', '1:160']])],
    ['Urine words and a culture with sensitivity', prose('values', 'URINE CULTURE', ['Colour: Yellow     Appearance: Turbid', 'Pus Cells: Moderate', 'Organism isolated: Escherichia coli', 'Nitrofurantoin: Sensitive     Ampicillin: Resistant'], ['Turbid', 'Moderate', 'Escherichia coli', 'Sensitive', 'Resistant'])],
  ]],
  ['devanagari', [
    ['Hindi labels with Latin digits', devaPage(['रक्त जाँच रिपोर्ट', 'हीमोग्लोबिन 9.2 g/dL', 'शर्करा (खाली पेट) 142 mg/dL'], ['9.2', '142'])],
    ['Hindi labels with Devanagari digits and no unit', devaPage(['जाँच का सारांश', 'हीमोग्लोबिन ९.२', 'कोलेस्ट्रॉल २४२'], ['९.२', '२४२'])],
  ]],
  ['disclaimer-value', [
    ['Disclaimer page that also states a result', prose('disclaimer', 'IMPORTANT INFORMATION', [...DISCLAIMER, 'Additional test reported here: ESR 38 mm/hr.'], ['38'])],
    ['Terms page whose footnote carries a critical result', prose('disclaimer', 'TERMS AND CONDITIONS', [...DISCLAIMER, 'Note: serum potassium 6.1 was informed to the referring doctor by phone.'], ['6.1'])],
  ]],
  // ---------- true removable pages: no result anywhere
  ['blank', [
    ['Truly blank page', (f) => { const p = dropPage(f, 'blank'); p.footer = false; }],
    ['Second truly blank page, between two value pages', (f) => { const p = dropPage(f, 'blank'); p.footer = false; valuePage(f); }],
  ]],
  ['blank-white-fill', [
    ['Blank page with a white background rectangle', (f) => { const p = dropPage(f, 'blank'); p.footer = false; p.rect(0, 0, PW, PH, { fill: 1 }); }],
    ['Blank page with two white rectangles', (f) => { const p = dropPage(f, 'blank'); p.footer = false; p.rect(0, 0, PW, PH, { fill: 1 }); p.rect(30, 30, PW - 60, PH - 60, { fill: 1 }); }],
  ]],
  ['header-footer-only', [
    ['Letterhead and footer only', (f) => { dropPage(f, 'blank').header(); }],
    ['Footer only', (f) => { const p = dropPage(f, 'blank'); p.line(40, 790, 555, 790, 0.5); }],
  ]],
  ['cover', [
    ['Cover with date, phone, address and page number', (f) => { const p = dropPage(f, 'cover'); p.text(297, 240, f.doc.lab_name, { size: 22, bold: true, align: 'c' }); p.text(297, 290, 'Preventive Health Check Report', { size: 15, align: 'c' }); p.text(297, 330, 'Date: 14-03-2026', { size: 11, align: 'c' }); p.text(297, 350, '12 Sample Road, Example City - 000000', { size: 10, align: 'c' }); p.text(297, 366, 'Phone 000-000-0000', { size: 10, align: 'c' }); }],
    ['Cover with patient name, age and report ID', (f) => { const p = dropPage(f, 'cover'); p.rect(30, 30, 535, 750, { stroke: 0.2, sw: 2 }); p.text(297, 300, 'YOUR HEALTH REPORT', { size: 20, bold: true, align: 'c' }); p.text(297, 340, `${f.doc.patient_name}  |  45 Y / Male`, { size: 12, align: 'c' }); p.text(297, 360, 'Report ID: EX-00-0002', { size: 11, align: 'c' }); }],
  ]],
  ['graph-no-result', [
    ['Trend line with axis years and tick numbers only', lineGraph('graph', 'Cholesterol trend', monthly(AXIS_YEARS, [210, 219, 225, 231, 222, 214]), [150, 200, 250, 300], {})],
    ['Two empty trend charts with axis years', (f) => { const p = dropPage(f, 'graph'); const y = body(p); p.lines(60, y + 20, 480, 220, 'Glucose trend', monthly(AXIS_YEARS, [96, 101, 99, 104, 102, 100]), [60, 90, 120, 150]); p.lines(60, y + 280, 480, 220, 'Creatinine trend', monthly(AXIS_YEARS, [0.9, 1.0, 1.0, 1.1, 1.0, 1.0]), [0.5, 1.0, 1.5]); }],
  ]],
  ['summary-no-result', [
    ['Summary heading, no result', noResult('summary', 'SUMMARY', ['This report covers the lipid profile requested by your doctor.', 'The samples were received and processed by the laboratory.', 'Detailed results are given on the previous pages.'])],
    ['The same kind of text without a heading', noResult('summary', null, ['We hope this health check helps you plan the year ahead.', 'Detailed results are given on the previous pages of this report.', 'Please consult your doctor to discuss the findings.'])],
  ]],
  ['marketing', [
    ['Test packages with prices and a phone number', noResult('other', 'OUR HEALTH PACKAGES', ['Full Body Checkup, 72 tests, Rs 1999 only.', 'Senior Citizen Package, 85 tests, Rs 2999 only.', 'Home sample collection from 6 AM. Call 000-000-0000.'])],
    ['Advice without any result of this person', noResult('other', 'LIVING WELL', ['Aim for 30 minutes of walking on 5 days of the week.', 'Sleep 7 to 8 hours and drink about 8 glasses of water.', 'Book your next yearly check with 20% off before June.'])],
  ]],
  ['disclaimer-only', [
    ['Disclaimer only', noResult('disclaimer', 'DISCLAIMER', DISCLAIMER)],
    ['End of report with signature lines', noResult('disclaimer', null, [...DISCLAIMER, 'End of report', 'Dr. Example Referrer, Consultant Pathologist'])],
  ]],
];

// two of every three shapes hold variant b back, so about a third of the case documents are never used for calibration
const heldBack = (shapeIndex, variant) => variant === 1 && shapeIndex % 3 !== 2;

for (const set of ['calibration', 'held-back']) fs.rmSync(path.join(outRoot, set), { recursive: true, force: true }); // README.md stays
let n = 0;
for (const [si, [shape, variants]] of SHAPES.entries()) {
  for (const [vi, [desc, build]] of variants.entries()) {
    const id = `la${String(++n).padStart(2, '0')}-${shape}-${'ab'[vi]}`;
    const set = heldBack(si, vi) ? 'held-back' : 'calibration';
    const f = new Fixture({ id, source: 'digital_pdf', tags: ['lookalike', shape, set], desc, reportId: `EX-LA-${String(n).padStart(4, '0')}`, doc: { date: '2026-03-14' } });
    const cardFirst = shape === 'single-card';
    if (!cardFirst) valuePage(f);
    build(f);
    if (cardFirst) valuePage(f);
    f.finish();
    const casePages = f.pages.filter((p) => !p.keep);
    if (casePages.some((p) => p.results)) throw new Error(`${id}: a removable page lists a result`);
    if (f.pages.some((p) => p.keep && !p.results?.length)) throw new Error(`${id}: a kept page lists no result`);
    const expected = f.expected();
    expected.values = []; // the answer key here is per page, in `pages[].results`; these fixtures are not an extraction answer key
    expected.pages = f.pages.map((p) => ({ page: p.n, kind: p.kind, must_keep: p.keep, results: p.results ?? [] }));
    expected.lookalike = { shape, set };
    const dir = path.join(outRoot, set, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'report.pdf'), await render(id, f));
    fs.writeFileSync(path.join(dir, 'expected.json'), JSON.stringify(expected, null, 2) + '\n');
  }
}
console.log(`generated ${n} lookalike documents into ${outRoot}`);
