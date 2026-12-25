// STORY-007 AC7: a synthetic digital report with TWO blank pages among pages that stay (values, graph only, summary only; OD-041). Kept outside ../reports on purpose: it is not part of the golden value set,
// so no golden count and no auto-accept total changes with it. Deterministic: fixed PDF dates, no clock, random or network input. No real person, lab or report.
// Run: npm ci && node page-removal.mjs [--out <dir>]   (default: ../page-removal)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Fixture, R, PW, PH } from './builder.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const argOut = process.argv.indexOf('--out');
const outRoot = path.resolve(argOut > 0 ? process.argv[argOut + 1] : path.join(here, '..', 'page-removal'));
const DATE = new Date('2026-01-01T00:00:00Z');

export const CASES = [
  {
    id: 'pr01-two-blank-pages-digital', source: 'digital_pdf', tags: ['blank-page', 'graph-only', 'summary-no-values', 'multi-page', 'digital-text-layer'],
    desc: 'Five pages: values, blank, a trend chart with no result table, a text-only overview, blank. Only the two blank pages (2 and 5) are removed.',
    doc: { date: '2026-03-02', lab_name: 'Sample Path Labs' },
    build(f) {
      let p = f.page(); let y = p.header(); y = p.title(y, 'DIABETES PROFILE'); y = p.section(y, 'Blood Sugar');
      p.rows(y, [R('GLU_FASTING', 'Glucose Fasting', '104', 'mg/dL', '70 - 100', 'H'), R('HBA1C', 'HbA1c', '6.0', '%', '4.0 - 5.6', 'H')]);
      p = f.page('blank', { keep: false, removed: true }); p.footer = false;
      p = f.page('graph'); y = p.header(true);
      p.lines(60, y + 20, 480, 260, 'HbA1c trend (last 6 results)', ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Oct'].map((l, i) => ({ label: l, v: [5.6, 5.7, 5.9, 5.8, 6.1, 6.0][i] })), [5.0, 5.5, 6.0, 6.5, 7.0]);
      p = f.page('summary'); y = p.header(true); y = p.title(y, 'REPORT OVERVIEW', 13);
      p.paragraph(40, y, ['This report covers the blood sugar panel.', 'Samples were received and processed by the laboratory.', 'Detailed results are on the first page.', 'Please consult your doctor to discuss the findings.']);
      p = f.page('blank', { keep: false, removed: true }); p.footer = false;
    },
  },
];

async function pdfOf(fx) {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.setTitle(fx.id); pdf.setProducer('fixtures-generator'); pdf.setCreator('fixtures-generator');
  pdf.setCreationDate(DATE); pdf.setModificationDate(DATE);
  const reg = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  for (const p of fx.pages) {
    const page = pdf.addPage([PW, PH]);
    for (const o of p.ops) {
      if (o.t === 'text') page.drawText(o.s, { x: o.x, y: PH - o.y - o.size * 0.8, size: o.size, font: o.bold ? bold : reg, color: rgb(o.gray, o.gray, o.gray) });
      else if (o.t === 'line') page.drawLine({ start: { x: o.x1, y: PH - o.y1 }, end: { x: o.x2, y: PH - o.y2 }, thickness: o.w, color: rgb(o.gray, o.gray, o.gray) });
      else {
        const opt = { x: o.x, y: PH - o.y - o.h, width: o.w, height: o.h };
        if (o.fill != null) opt.color = rgb(o.fill, o.fill, o.fill);
        if (o.stroke != null) { opt.borderColor = rgb(o.stroke, o.stroke, o.stroke); opt.borderWidth = o.sw; }
        page.drawRectangle(opt);
      }
    }
  }
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

fs.rmSync(outRoot, { recursive: true, force: true });
for (const def of CASES) {
  const fx = new Fixture(def);
  def.build(fx);
  fx.finish();
  const dir = path.join(outRoot, def.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'report.pdf'), await pdfOf(fx));
  fs.writeFileSync(path.join(dir, 'expected.json'), JSON.stringify(fx.expected(), null, 2) + '\n');
}
console.log(`generated ${CASES.length} fixtures into ${outRoot}`);
