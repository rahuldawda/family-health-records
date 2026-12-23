// Additional fixtures: REQ-005 document types, a scanned 2016 thyroid report, layout extras, a duplicate.
import { R } from './builder.mjs';
import { FIXTURES } from './defs.mjs';

const dx = (date, extra = {}) => ({ date, ...extra });
const fx01 = FIXTURES.find((f) => f.id.startsWith('fx01'));

// A page of plain text with no lab values.
function textDoc(title, lines, rows) {
  return (f) => {
    const p = f.page('other'); let y = p.header(); y = p.title(y, title);
    y = p.paragraph(40, y + 4, lines, 9, 14);
    if (rows) rows(p, y + 10);
  };
}
const NOVAL = ['no-values', 'text-document', 'digital-text-layer'];

export const FIXTURES2 = [
  {
    id: 'fx28-vaccination-record-digital', source: 'digital_pdf', tags: [...NOVAL, 'vaccination'],
    desc: 'Vaccination record table (vaccine name, dose, date given). No lab values expected.',
    doc: { type: 'vaccination', date: '2026-04-05', lab_name: 'Example Family Clinic', doctor: 'Dr. Example Physician', patient_name: 'Test Patient B' }, age: '6 Y / Female',
    build: textDoc('IMMUNISATION RECORD', ['Child: Test Patient B', 'Vaccine         Dose    Date given    Next due', 'Vaccine One     1       05-04-2026    05-05-2026', 'Vaccine Two     2       05-04-2026    05-06-2026', 'Vaccine Three   Booster  05-04-2026    -']),
  },
  {
    id: 'fx29-bill-digital', source: 'digital_pdf', tags: [...NOVAL, 'bill'],
    desc: 'Hospital-style bill with line items and totals in rupees. Numbers here are charges, not results.',
    doc: { type: 'bill', date: '2026-05-19', lab_name: 'Fictional Health Centre', doctor: 'Dr. Example Referrer', patient_name: 'Test Patient A' },
    build: textDoc('TAX INVOICE / BILL', ['Bill No: FH-B-20931', 'Item                        Qty    Amount (INR)', 'Consultation                1      500.00', 'Blood test package          1      1,800.00', 'Imaging study               1      2,200.00', 'Total                              4,500.00', 'Paid by: Card    Balance: 0.00']),
  },
  {
    id: 'fx30-insurance-policy-digital', source: 'digital_pdf', tags: [...NOVAL, 'insurance'],
    desc: 'Health insurance policy schedule: policy number, sum insured, period, members. No lab values.',
    doc: { type: 'insurance_policy', date: '2026-04-01', lab_name: 'Example Insurance Company', doctor: 'N/A', patient_name: 'Test Patient A' },
    build: textDoc('HEALTH INSURANCE POLICY SCHEDULE', ['Policy No: EX-POL-000123', 'Policyholder: Test Patient A', 'Insured members: Test Patient A, Test Patient B', 'Sum insured: INR 5,00,000', 'Policy period: 01-04-2026 to 31-03-2027', 'Premium paid: INR 18,400', 'Helpline: 000-000-0000']),
  },
  {
    id: 'fx31-consultation-note-digital', source: 'digital_pdf', tags: [...NOVAL, 'consultation'],
    desc: 'Typed consultation note with complaints, observations and advice. Blood pressure and weight appear as text but are not dictionary markers.',
    doc: { type: 'consultation_note', date: '2026-06-02', lab_name: 'Example Family Clinic', doctor: 'Dr. Example Physician', patient_name: 'Test Patient A' },
    build: textDoc('CONSULTATION NOTE', ['Complaints: tiredness for two weeks.', 'Observations: BP 128/82 mmHg, weight 74 kg.', 'Impression: review blood tests.', 'Advice: lipid profile and thyroid profile; review in 2 weeks.']),
  },
  {
    id: 'fx32-discharge-summary-digital', source: 'digital_pdf', tags: [...NOVAL, 'discharge-summary', 'multi-page'],
    desc: 'Two-page discharge summary. Mentions a haemoglobin figure in prose only; no result table, no values expected.',
    doc: { type: 'discharge_summary', date: '2025-08-14', lab_name: 'Fictional Health Centre', doctor: 'Dr. Example Referrer', patient_name: 'Test Patient A' },
    build(f) {
      let p = f.page('other'); let y = p.header(); y = p.title(y, 'DISCHARGE SUMMARY');
      p.paragraph(40, y + 4, ['Admitted: 11-08-2025    Discharged: 14-08-2025', 'Diagnosis: example condition, treated without surgery.', 'Course: stable; haemoglobin was reported as normal in prose.']);
      p = f.page('other'); y = p.header(true);
      p.paragraph(40, y + 4, ['Discharge medicines: Medicine A, Medicine B (names are placeholders).', 'Follow-up: review in OPD after 7 days.']);
    },
  },
  {
    id: 'fx33-imaging-report-digital', source: 'digital_pdf', tags: [...NOVAL, 'imaging'],
    desc: 'Chest X-ray style imaging report, text only (findings and impression). No lab values.',
    doc: { type: 'imaging_report', date: '2026-02-03', lab_name: 'Example Imaging Centre', doctor: 'Dr. Example Radiologist', patient_name: 'Test Patient A' },
    build: textDoc('RADIOLOGY REPORT - CHEST X-RAY (PA VIEW)', ['Findings: lung fields are clear. Heart size is normal.', 'Costophrenic angles are sharp.', 'Impression: no abnormality detected.', 'Reported by: Dr. Example Radiologist']),
  },
  {
    id: 'fx34-scanned-thyroid-2016-pdf', source: 'scanned_pdf', upper: true, tags: ['scanned', 'no-text-layer', 'skewed', 'old-report', 'single-column-table', 'thyroid-search'],
    desc: 'Image-only PDF, thyroid profile dated 2016 for Test Patient A (age 35). A search for "thyroid" must find it via OCR.',
    doc: dx('2016-05-12', { lab_name: 'Sample Path Labs' }), age: '35 Y / Male', reportId: 'SP-16-2210', mustNotMerge: [['T3_TOTAL', 'T4_TOTAL']],
    raster: { S: 2.5, format: 'jpg', quality: 55, angle: -1.2, scale: 0.98, blur: true, noise: 18, speckles: 40, light: [0.93, 1.0], ink: [14, 14, 14], paper: [236, 234, 228], bg: [200, 200, 200] },
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'THYROID PROFILE'); y = p.section(y, 'Thyroid Profile');
      p.rows(y, [R('T3_TOTAL', 'Total T3', '1.1', 'ng/mL', '0.8 - 2.0'), R('T4_TOTAL', 'Total T4', '7.9', 'µg/dL', '5.1 - 14.1'), R('TSH', 'TSH', '3.4', 'µIU/mL', '0.27 - 4.20')]);
    },
  },
  {
    id: 'fx35-lakh-comparator-wrapped-names-digital', source: 'digital_pdf', tags: ['lakh-numbers', 'wrapped-names', 'inequality-values', 'single-column-table', 'digital-text-layer'],
    desc: 'Indian lakh-style numbers (1,20,000 per cumm), a comparator value, and marker names wrapped over two lines.', doc: dx('2026-09-02', { lab_name: 'Sample Path Labs' }),
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'HAEMATOLOGY AND BIOCHEMISTRY'); y = p.section(y, 'Selected Tests');
      p.rows(y, [R('PLT', 'Platelet Count', '1,20,000', '/cumm', '1,50,000 - 4,50,000', 'L'), R('WBC', 'Total Leucocyte Count', '8,400', '/cumm', '4,000 - 10,000'),
        R('GLU_PP', 'Glucose, Post Prandial\n(2 hours after meal)', '132', 'mg/dL', '< 140'), R('BILI_DIRECT', 'Bilirubin Direct', '<0.2', 'mg/dL', '0.0 - 0.3'),
        R('VITD_25OH', '25-Hydroxy Vitamin D\n(Total, serum)', '24.0', 'ng/mL', '30 - 100', 'L')]);
    },
  },
  {
    id: 'fx37-plain-letter-other-digital', source: 'digital_pdf', tags: [...NOVAL, 'other-type', 'letter'],
    desc: 'A plain letter that is none of the nine document types (a clinic note about an appointment time). Document type other; no lab values.',
    doc: { type: 'other', date: '2026-10-12', lab_name: 'Example Family Clinic', doctor: 'Dr. Example Physician', patient_name: 'Test Patient A' },
    build: textDoc('LETTER', ['Date: 12-10-2026', 'To: Test Patient A', 'Subject: change of appointment time', 'Your appointment has moved to the afternoon. Please call the front desk if this does not suit you.', 'Regards, Front Desk, Example Family Clinic']),
  },
  {
    id: 'fx38-three-dates-lipid-digital', source: 'digital_pdf', tags: ['three-dates', 'single-column-table', 'digital-text-layer'],
    desc: 'Lipid report whose header prints three different dates: Sample Collected 08-07-2026, Reported 09-07-2026, Printed 12-07-2026. The expected document date is the collection date.',
    doc: { date: '2026-07-08', dates: { collection: '2026-07-08', reporting: '2026-07-09', printed: '2026-07-12' }, lab_name: 'Sample Path Labs' }, reportId: 'SP-38-0001',
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'LIPID PROFILE'); y = p.section(y, 'Lipid Profile');
      p.rows(y, [R('CHOL_TOTAL', 'Total Cholesterol', '186', 'mg/dL', '< 200'), R('TG', 'Triglycerides', '142', 'mg/dL', '< 150'), R('HDL_C', 'HDL Cholesterol', '46', 'mg/dL', '> 40')]);
    },
  },
  {
    ...fx01,
    id: 'fx36-duplicate-of-fx01-digital', tags: [...fx01.tags, 'duplicate-of-fx01'],
    desc: 'Same report as fx01 re-exported as a separate file (same report ID, date, values). Duplicate-detection pair.', reportId: 'EX-01-0001',
  },
];

// Degradation profiles written to <fixture>/degraded/ for scanned fixtures; same expected.json applies.
export const PROFILES = {
  'low-dpi': { sMul: 0.6, blur: true, noise: 20, angle: 1.5 },
  'heavy-noise': { sMul: 1, blur: true, noise: 48, speckles: 500, angle: -2 },
  'dim-photo': { sMul: 1, blur: true, noise: 18, angle: -4, scale: 0.85, light: [0.5, 1.0], bg: [40, 34, 30] },
};
export const PROFILED = ['fx19-scanned-skewed-image-png', 'fx20-phone-photo-jpeg', 'fx21-scanned-pdf-no-text-layer', 'fx34-scanned-thyroid-2016-pdf'];
