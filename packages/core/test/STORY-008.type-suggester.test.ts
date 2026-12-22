// STORY-008 AC-2 (S5-A8), the unit half: what the type suggester answers for typical text of each type, for text with nothing typical (a forced guess is a bug), at the threshold and one step either side
// of it, and when it fails (no preselection, never a throw). The golden half over the fixtures is golden/STORY-008.type-suggestion.test.ts.
// Contract (the builders' signatures, packages/core/src/extraction/doc-type.ts): `suggestDocumentType(text: string, config?: { minScore: number }) => { type: DocumentTypeKey | null; suggested: boolean }`.
//   - when nothing scores at or above the minimum the answer is `{ type: 'other', suggested: false }`; a failure is `{ type: null, suggested: false }` and never throws.
//   - the minimum comes from the shipped config (no numeric threshold literal in src, STORY-013 AC-7 style) and `config.minScore` overrides it. The answer carries no score, so the boundary is found by search.
// The texts below are invented, in the layout of the synthetic fixtures (items joined by one space, as the page text of the product is).
import { describe, expect, it } from 'vitest';
import { DOCUMENT_TYPES, suggestDocumentType } from '../src/extraction/doc-type.ts';

const HEADER = 'Example Family Clinic 12 Sample Road, Example City - 000000 | Phone 000-000-0000 Patient Name: Test Patient A Age / Sex: 45 Y / Male Referred By: Dr. Example Physician Sample Date: 02-06-2026 Report Date: 02-06-2026 Report ID: EX-00-0001';
const FOOTER = 'Example Family Clinic | Page 1 of 1 SYNTHETIC TEST DOCUMENT - NOT A REAL REPORT';
const TEXT: Record<string, string> = {
  lab_report: `${HEADER} LIPID PROFILE Lipid Profile Test Result Unit Reference Range Total Cholesterol 212 H mg/dL < 200 Triglycerides 168 H mg/dL < 150 HDL Cholesterol 42 mg/dL > 40 LDL Cholesterol 136 H mg/dL < 100 ${FOOTER}`,
  prescription: `${HEADER} PRESCRIPTION Rx 1. Tab Example-A 500 mg 1-0-1 after food for 5 days 2. Cap Example-B 20 mg 0-0-1 before food for 10 days 3. Syrup Example-C 5 ml twice daily Advice: plenty of fluids. Review after 5 days. Signature ${FOOTER}`,
  imaging_report: `${HEADER} RADIOLOGY REPORT - CHEST X-RAY (PA VIEW) Findings: lung fields are clear. Heart size is normal. Costophrenic angles are sharp. Impression: no abnormality detected. Reported by: Dr. Example Radiologist ${FOOTER}`,
  discharge_summary: `${HEADER} DISCHARGE SUMMARY Admitted: 11-08-2025 Discharged: 14-08-2025 Diagnosis: example condition, treated without surgery. Course: stable. Condition at discharge: good. Medicines on discharge: as listed. ${FOOTER}`,
  consultation_note: `${HEADER} CONSULTATION NOTE Complaints: tiredness for two weeks. Observations: BP 128/82 mmHg, weight 74 kg. Impression: review blood tests. Advice: lipid profile and thyroid profile; review in 2 weeks. ${FOOTER}`,
  vaccination: `${HEADER} IMMUNISATION RECORD Child: Test Patient B Vaccine Dose Date given Next due Vaccine One 1 05-04-2026 05-05-2026 Vaccine Two 2 05-04-2026 05-06-2026 Vaccine Three Booster 05-04-2026 - ${FOOTER}`,
  bill: `${HEADER} TAX INVOICE / BILL Bill No: FH-B-20931 Item Qty Amount (INR) Consultation 1 500.00 Blood test package 1 1,800.00 Imaging study 1 2,200.00 Total 4,500.00 Paid by: Card Balance: 0.00 ${FOOTER}`,
  insurance_policy: `${HEADER} HEALTH INSURANCE POLICY SCHEDULE Policy No: EX-POL-000123 Policyholder: Test Patient A Insured members: Test Patient A, Test Patient B Sum insured: INR 5,00,000 Policy period: 01-04-2026 to 31-03-2027 Premium paid: INR 18,400 ${FOOTER}`,
};
// nothing typical: a plain letter of the kind fx37 is
const LETTER = 'Example Family Clinic 12 Sample Road, Example City - 000000 Patient Name: Test Patient A LETTER Date: 12-10-2026 To: Test Patient A Subject: change of appointment time Your appointment has moved to the afternoon. Please call the front desk if this does not suit you. Regards, Front Desk, Example Family Clinic';

describe('STORY-008 AC-2 the suggester recognises typical text of each type', () => {
  for (const [type, text] of Object.entries(TEXT)) {
    it(`STORY-008 AC-2 typical ${type} text is suggested as ${type}`, () => {
      const r = suggestDocumentType(text);
      expect(r.type).toBe(type);
      expect(r.suggested).toBe(true);
      expect(DOCUMENT_TYPES.map((t) => t.key as string)).toContain(r.type);
    });
  }

  it('STORY-008 AC-2 capitals, lower case and extra spaces or line breaks in the text do not change the answer', () => {
    for (const [type, text] of Object.entries(TEXT)) {
      expect(suggestDocumentType(text.toUpperCase()).type, `${type} upper`).toBe(type);
      expect(suggestDocumentType(text.toLowerCase()).type, `${type} lower`).toBe(type);
      expect(suggestDocumentType(text.replace(/ /g, '  \n ')).type, `${type} spaced`).toBe(type);
    }
  });

  it('STORY-008 AC-2 a lab report that also says "advice" and "impression" in a footnote is still a lab report, and a bill that names a blood test is still a bill', () => {
    expect(suggestDocumentType(`${TEXT.lab_report!} Impression: values as listed. Advice: review with your doctor.`).type).toBe('lab_report');
    expect(suggestDocumentType(TEXT.bill!).type).toBe('bill');
  });

  it('STORY-008 AC-2 the answer depends on the text alone: the same text gives the same answer every time, and the function takes the text (and an optional config), no file name or other field', () => {
    const a = suggestDocumentType(TEXT.bill!); const b = suggestDocumentType(TEXT.bill!);
    expect(b).toEqual(a);
    expect(suggestDocumentType.length, 'text and config only').toBeLessThanOrEqual(2);
  });
});

describe('STORY-008 AC-2 when nothing is typical the suggestion is "other", never a forced guess', () => {
  it('STORY-008 AC-2 a plain letter (nothing typical) gives other with suggested false', () => {
    expect(suggestDocumentType(LETTER)).toMatchObject({ type: 'other', suggested: false });
  });
  it('STORY-008 AC-2 an empty string and whitespace give other with suggested false (the review step then shows Other, Save stays enabled)', () => {
    expect(suggestDocumentType('')).toMatchObject({ type: 'other', suggested: false });
    expect(suggestDocumentType('   \n\t  ')).toMatchObject({ type: 'other', suggested: false });
  });
  it('STORY-008 AC-2 text of digits and symbols gives other with suggested false', () => {
    expect(suggestDocumentType('1234 5678 ## -- // 0.5 mg')).toMatchObject({ type: 'other', suggested: false });
  });
});

/** The largest minScore at which the text is still suggested (bisection): the text's own score, found from the outside. */
function boundary(text: string): number {
  let lo = 0; let hi = 1e6;
  expect(suggestDocumentType(text, { minScore: lo }).suggested, 'a minimum of 0 suggests a typical text').toBe(true);
  expect(suggestDocumentType(text, { minScore: hi }).suggested, 'a huge minimum suggests nothing').toBe(false);
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (suggestDocumentType(text, { minScore: mid }).suggested) lo = mid; else hi = mid; }
  return lo;
}
describe('STORY-008 AC-2 the threshold is the config\'s, not a number in the code', () => {
  it('STORY-008 AC-2 raising the minimum turns a suggestion into "other" at one point and never back: a step either side of the text\'s own score behaves as the config says', () => {
    for (const type of ['lab_report', 'bill', 'vaccination']) {
      const b = boundary(TEXT[type]!);
      expect(b, `${type}: a positive boundary`).toBeGreaterThan(0);
      expect(suggestDocumentType(TEXT[type]!, { minScore: b * 0.999 })).toEqual({ type, suggested: true });
      expect(suggestDocumentType(TEXT[type]!, { minScore: b * 1.001 + 1e-9 })).toEqual({ type: 'other', suggested: false });
      let was = true;
      for (let k = 0; k <= 40; k++) { const now = suggestDocumentType(TEXT[type]!, { minScore: (b * 2 * k) / 40 }).suggested; expect(was && !now || was === now, `${type}: monotone at step ${k}`).toBe(true); was = now; }
    }
  });
  it('STORY-008 AC-2 the boundary is a property of the text, not a constant of the code: different texts have at least two different boundaries', () => {
    const bs = Object.keys(TEXT).map((k) => boundary(TEXT[k]!));
    expect(new Set(bs.map((x) => x.toFixed(6))).size).toBeGreaterThanOrEqual(2);
  });
  it('STORY-008 AC-2 a very high minimum turns every typical text into "other" with the flag off (never null: that is a failure)', () => {
    for (const [type, text] of Object.entries(TEXT)) expect(suggestDocumentType(text, { minScore: 1e9 }), type).toEqual({ type: 'other', suggested: false });
  });
  it('STORY-008 AC-2 a minimum of 0 never throws on the letter and the empty text, and the answer is a known type', () => {
    for (const t of [LETTER, '']) { expect(() => suggestDocumentType(t, { minScore: 0 })).not.toThrow(); expect(DOCUMENT_TYPES.map((x) => x.key as string)).toContain(suggestDocumentType(t, { minScore: 0 }).type); }
  });
});

describe('STORY-008 AC-2 a failure is "no suggestion", not an error', () => {
  it('STORY-008 AC-2 input that is not text gives type null (nothing preselected) and does not throw', () => {
    for (const bad of [null, undefined, 42, {}, [], Symbol('x')] as unknown[]) {
      expect(() => suggestDocumentType(bad as never), String(typeof bad)).not.toThrow();
      expect(suggestDocumentType(bad as never)).toMatchObject({ type: null, suggested: false });
    }
  });
  it('STORY-008 AC-2 a value that throws when it is read gives type null, the exception\'s message is in no field of the answer', () => {
    const hostile = { toString() { throw new Error('CANARY-ERR'); }, [Symbol.toPrimitive]() { throw new Error('CANARY-ERR'); } };
    const r = suggestDocumentType(hostile as never);
    expect(r).toMatchObject({ type: null, suggested: false });
    expect(JSON.stringify(r)).not.toContain('CANARY-ERR');
  });
  it('STORY-008 AC-2 (security 2.8) the answer carries no text of the page: its keys are the type and the flag only', () => {
    for (const text of [...Object.values(TEXT), LETTER, '']) {
      const r = suggestDocumentType(text) as unknown as Record<string, unknown>;
      expect(Object.keys(r).sort()).toEqual(['suggested', 'type']);
      const out = JSON.stringify(r);
      for (const piece of ['Test Patient', 'Example', 'Sample Road', 'Cholesterol']) expect(out).not.toContain(piece);
    }
  });
});
