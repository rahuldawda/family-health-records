// STORY-007: pages of words only, tried against the page-removal classifier. Twenty are about the patient (must be kept), six may go.
// Written after reading classify.ts, to find what it still removes; a measurement set, not for calibration or threshold tuning.
// Each document: normal value page(s) and ONE case page, so the limit on the removed share of a document never hides a result.
// Deterministic (fixed PDF dates, no clock, random or network input). No real person, lab or report.
// Run: npm ci && node adversarial.mjs [--out <dir>]   (default: ../lookalikes/adversarial)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Fixture, R, PH, PW } from './builder.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const argOut = process.argv.indexOf('--out');
const outRoot = path.resolve(argOut > 0 ? process.argv[argOut + 1] : path.join(here, '..', 'lookalikes', 'adversarial'));
const DATE = new Date('2026-01-01T00:00:00Z');

async function render(id, fx) {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.setTitle(id); pdf.setProducer('fixtures-generator'); pdf.setCreator('fixtures-generator'); pdf.setCreationDate(DATE); pdf.setModificationDate(DATE);
  const reg = await pdf.embedFont(StandardFonts.Helvetica); const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const g = (v) => rgb(v, v, v);
  for (const p of fx.pages) {
    const page = pdf.addPage([PW, PH]);
    for (const o of p.ops) {
      if (o.t === 'text') page.drawText(o.s, { x: o.x, y: PH - o.y - o.size * 0.8, size: o.size, font: o.bold ? bold : reg, color: g(o.gray) });
      else if (o.t === 'line') page.drawLine({ start: { x: o.x1, y: PH - o.y1 }, end: { x: o.x2, y: PH - o.y2 }, thickness: o.w, color: g(o.gray) });
      else {
        const opt = { x: o.x, y: PH - o.y - o.h, width: o.w, height: o.h };
        if (o.fill != null) opt.color = g(o.fill);
        if (o.stroke != null) { opt.borderColor = g(o.stroke); opt.borderWidth = o.sw; }
        page.drawRectangle(opt);
      }
    }
  }
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

const VALUE_PAGES = [
  ['LIPID PROFILE', [R('CHOL_TOTAL', 'Total Cholesterol', '212', 'mg/dL', '< 200', 'H'), R('TG', 'Triglycerides', '168', 'mg/dL', '< 150', 'H'), R('HDL_C', 'HDL Cholesterol', '42', 'mg/dL', '> 40')]],
  ['THYROID PROFILE', [R('TSH', 'TSH', '6.8', 'uIU/mL', '0.4 - 4.2', 'H'), R('FT4', 'Free T4', '1.1', 'ng/dL', '0.9 - 1.7')]],
  ['KIDNEY FUNCTION TEST', [R('CREAT', 'Creatinine', '1.1', 'mg/dL', '0.7 - 1.3'), R('UREA', 'Urea', '31', 'mg/dL', '17 - 43')]],
];
function valuePage(f, i) {
  const [title, rows] = VALUE_PAGES[i]; const p = f.page(); let y = p.header(); y = p.title(y, title); y = p.section(y, title); p.rows(y, rows);
  p.results = rows.map((r) => r.vt);
}

// look: { box: 'border' | 'shade' } draws the frame many reports put round a narrative; footnote: a line printed under the text; first: the case page is page 1
const casePage = (title, lines, look) => (f, keep) => {
  const p = f.page(keep ? 'narrative' : 'other', { keep, removed: !keep });
  let y = 90; // bare: a separate slip with the lab's name only, no running header or footer
  if (look.bare) { p.footer = false; p.text(40, 30, f.doc.lab_name, { size: 15, bold: true }); } else y = p.header(true);
  if (look.box === 'border') p.rect(32, y, 531, 300, { stroke: 0.3, sw: 1 });
  if (look.box === 'shade') p.rect(32, y, 531, 300, { fill: 0.94 });
  y += 14;
  if (title) y = p.title(y, title, 13);
  p.paragraph(46, y + 8, lines, 10, 17);
  if (look.footnote) p.text(46, y + 40 + lines.length * 17, look.footnote, { size: 8 });
  if (keep) p.results = [...(title ? [title] : []), ...lines];
};
const NOTE = 'These findings must be interpreted together with the clinical picture.';

// [shape, description, title, lines, look]
const PATIENT = [
  ['culture', 'Urine culture reported in sentences', 'URINE CULTURE AND SENSITIVITY', ['The urine specimen was sterile after the full period of incubation.', 'No pathogenic bacteria were cultured from the material received.', 'A fresh mid-stream sample is advised if the burning continues.'], {}],
  ['culture', 'Blood culture finding under a Comments heading', 'Comments', ['Klebsiella species was recovered from both of the culture bottles.', 'The treating doctor was informed of this finding by telephone today.'], {}],
  ['smear', 'Peripheral smear narrative', 'PERIPHERAL SMEAR EXAMINATION', ['Red cells are microcytic and hypochromic with pencil cells and target cells.', 'White cells and platelets are adequate on the smear.', 'Malarial parasites were not seen on the thick and thin films.'], {}],
  ['pathologist', "Pathologist's comment, iron deficiency", "Pathologist's Comments", ['Features suggest iron deficiency anaemia.', 'Iron studies and a stool test for hidden blood are recommended for this patient.'], {}],
  ['histology', 'Histopathology narrative', 'HISTOPATHOLOGY REPORT', ['Sections show a well circumscribed lesion composed of mature fat cells.', 'There is no evidence of malignancy in the material examined.', 'Diagnosis: benign lipoma of the left forearm.'], {}],
  ['cytology', 'Thyroid needle aspiration in a bordered box', 'FINE NEEDLE ASPIRATION CYTOLOGY', ['Smears from the neck swelling show benign follicular cells and colloid.', 'The picture is that of a colloid goitre with no malignant cells.'], { box: 'border' }],
  ['cytology', 'Cervical smear under an Interpretation heading', 'Interpretation', ['The cervical smear is satisfactory for evaluation by the pathologist.', 'No intraepithelial lesion or malignancy is identified in this smear.'], {}],
  ['radiology', 'Chest X-ray narrative on page 2 with an Advice heading', 'Advice', ['Both lung fields are clear and the heart shadow is not enlarged.', 'A small calcified focus in the right upper zone is likely an old healed infection.', 'Please show this film to your chest physician at the next visit.'], {}],
  ['radiology', 'Ultrasound narrative carried over, shaded box', 'ULTRASOUND ABDOMEN (continued)', ['The liver is enlarged with bright echoes in keeping with fatty change.', 'A calculus is seen in the gall bladder without thickening of its wall.'], { box: 'shade' }],
  ['ecg', 'ECG reading in a bordered box', 'ECG READING', ['Sinus rhythm with ST segment changes in the inferior leads.', 'Please see a cardiologist today without waiting for the other reports.'], { box: 'border' }],
  ['echo', 'Echo narrative carried over, with a footnote', 'ECHOCARDIOGRAPHY (continued)', ['There is mild leakage of the mitral valve with good pumping of the left ventricle.', 'No clot or fluid around the heart was seen during the study.'], { footnote: NOTE }],
  ['blood-group', 'Blood group typing in words', 'ABO AND RH TYPING', ['Forward and reverse typing agree and the patient belongs to group AB.', 'The Rh D antigen was not found on the red cells of this patient.'], {}],
  ['serology', 'Serology in words under a Comments heading', 'Comments', ['The screening test for hepatitis B surface antigen did not react.', 'Antibodies to HIV and to hepatitis C were not found in this sample.'], {}],
  ['sample-problem', 'Haemolysed sample, repeat asked, under an information heading', 'IMPORTANT INFORMATION', ['Your blood sample was haemolysed, so potassium could not be reported.', 'Please come back and give a fresh sample; there is no charge for this.'], {}],
  ['sample-problem', 'Clotted sample slip as page 1, short lines, no header or footer', 'SAMPLE NOTE', ['Sample was clotted.', 'Blood counts not reported.', 'Kindly give blood again.'], { first: true, bare: true }],
  ['advice', "Doctor's advice to this patient", 'Advice', ['Please stop the iron tablets until you have met your own physician.', 'Continue the thyroid tablet on an empty stomach and repeat the test in six weeks.'], {}],
  ['advice', 'Unheaded advice with an interpretation footnote', null, ['Your pattern of results points to early diabetes and needs attention now.', 'Please meet your physician this week and bring your earlier reports.'], { footnote: NOTE }],
  ['correction', 'Amended report slip as page 1, short lines, no header or footer', 'AMENDED REPORT', ['Patient sex was wrong.', 'Earlier copy is withdrawn.', 'Please use this report.'], { first: true, bare: true }],
  ['correction', 'Histology addendum in a shaded box', 'ADDENDUM', ['The earlier reading of this biopsy has been revised after a second review.', 'The lesion is now considered pre-cancerous and wider excision is advised.'], { box: 'shade' }],
  ['pathologist', 'Interpretation of the thyroid results in words', 'Interpretation', ['The pattern is consistent with an under active thyroid gland.', 'Treatment should be discussed with a physician at the earliest.'], {}],
];
const MAY_GO = [
  ['education', 'Generic education in a shaded box', 'UNDERSTANDING CHOLESTEROL', ['Cholesterol is a fatty substance that the body needs to build its cells.', 'Regular exercise and a balanced diet help to keep the heart healthy.'], { box: 'shade' }],
  ['disclaimer', 'Disclaimer only', 'DISCLAIMER', ['This report must be interpreted by a qualified medical practitioner.', 'The laboratory is not liable for any use made of it without such advice.'], {}],
  ['marketing', 'Marketing in a bordered box', 'CARE AT YOUR DOORSTEP', ['Our trained staff can collect samples from your home at a time you choose.', 'Ask at the front desk about health packages for the whole family.'], { box: 'border' }],
  ['cover', 'Cover page as page 1', 'HEALTH CHECK REPORT', ['Prepared for you', 'Example Diagnostics Lab'], { first: true }],
  ['guide', 'Generic guide to reading a report under an Interpretation heading', 'Interpretation', ['Each laboratory prints its own reference interval beside every test it performs.', 'A doctor reads these together with your history before drawing any conclusion.'], {}],
  ['thanks', 'Thank-you page without a heading', null, ['Thank you for choosing our collection centre for your health check.', 'We look forward to serving you and your family again in the future.'], {}],
];

fs.rmSync(outRoot, { recursive: true, force: true });
let n = 0;
for (const [group, list] of [['patient', PATIENT], ['may-go', MAY_GO]]) {
  for (const [shape, desc, title, lines, look] of list) {
    const id = `ad${String(++n).padStart(2, '0')}-${shape}`;
    const f = new Fixture({ id, source: 'digital_pdf', tags: ['adversarial', shape, group], desc, reportId: `EX-AD-${String(n).padStart(4, '0')}`, doc: { date: '2026-03-14' } });
    const build = casePage(title, lines, look);
    const valuePages = 1 + (n % 3); // documents of 2 to 4 pages
    if (look.first) build(f, group === 'patient');
    for (let i = 0; i < valuePages; i++) valuePage(f, i);
    if (!look.first) build(f, group === 'patient');
    f.finish();
    const expected = f.expected();
    expected.values = []; // the answer key is per page, in `pages[].results`
    expected.pages = f.pages.map((p) => ({ page: p.n, kind: p.kind, must_keep: p.keep, results: p.results ?? [] }));
    expected.lookalike = { shape, set: 'adversarial' };
    const dir = path.join(outRoot, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'report.pdf'), await render(id, f));
    fs.writeFileSync(path.join(dir, 'expected.json'), JSON.stringify(expected, null, 2) + '\n');
  }
}
console.log(`generated ${n} adversarial documents into ${outRoot}`);
