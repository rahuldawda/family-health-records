// STORY-011 AC-5 and security 2.7 (S5-A8): what is prefilled in the confirm step is already clean, by the same rule `create-upload` applies on save (S5-A6 R2): NFC, trimmed, at most 200 characters, no control
// characters and no bidirectional overrides, a date between 1900-01-01 and today. A suggestion the save would refuse (`invalid_lab`) is a bug of the suggester. Contract: docs/testing/s5/S5-A8.md.
//   `suggestMetadata(pageTexts: string[], profiles: { id; name }[], allowedIds?: string[], today?: string) => { date: string | null; patientName; lab; doctor: string; personId: string | null; personUnique: boolean }`
//   with '' (null for the date and the person) where nothing was found; the date is 'YYYY-MM-DD'.
import { beforeEach, describe, expect, it } from 'vitest';
import { suggestMetadata } from '../src/extraction/metadata.ts';
import { LAYOUTS, isEmpty, person, reportText, type Layout, type ReportTextOptions } from './helpers/report-text.ts';

const PEOPLE = [person('p-a', 'Test Patient A')];
const TODAY = '2026-12-22';
let layout: Layout = 'space';
const run = (o: ReportTextOptions) => suggestMetadata([reportText(o, layout)], PEOPLE, undefined, TODAY);
// C0 and C1 controls, line and paragraph separators, bidirectional embeddings, overrides and isolates, and the zero-width characters that hide text
// eslint-disable-next-line no-control-regex
const DIRTY = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069\u200b-\u200f\ufeff]/u;
const BAD = '\u202E\u0007\u0085\u2066\u200b\ufeff\u0001';

describe.each(LAYOUTS)('STORY-011 AC-5 security 2.7 the prefilled values are clean (page text laid out as %s)', (lay) => {
  beforeEach(() => { layout = lay; });
  it('STORY-011 AC-5 a lab line with a right-to-left override, a bell, a next-line, isolates, zero-width characters and a newline gives a field without any of them', () => {
    const r = run({ lab: `Example${BAD} Diagnostics\n Lab` });
    expect(r.lab, 'the lab was still found').toContain('Diagnostics');
    expect(r.lab).not.toMatch(DIRTY);
  });
  it('STORY-011 AC-5 a doctor line with the same characters gives a field without any of them', () => {
    const r = run({ doctor: `Dr.${BAD} Example\n Referrer` });
    expect(r.doctor).toContain('Referrer');
    expect(r.doctor).not.toMatch(DIRTY);
  });
  it('STORY-011 AC-5 no field of the answer holds a control or direction character, whichever field the text was put in', () => {
    const r = run({ lab: `${BAD}Example Diagnostics Lab${BAD}`, doctor: `${BAD}Dr. Example Referrer${BAD}`, patient: `${BAD}Test Patient A${BAD}` });
    for (const k of ['date', 'patientName', 'lab', 'doctor'] as const) expect(r[k], k).not.toMatch(DIRTY);
  });
  it('STORY-011 AC-5 the values are in Unicode NFC and trimmed, with no run of spaces', () => {
    const r = run({ lab: '  Ren\u0065\u0301e Diagnostics   Lab  ', doctor: '  Dr.   Example \u00a0 Referrer ' });
    for (const k of ['lab', 'doctor'] as const) { expect(r[k], k).toBe(r[k].normalize('NFC')); expect(r[k], k).toBe(r[k].trim()); expect(r[k], k).not.toMatch(/\s{2,}/); }
  });
  it('STORY-011 AC-5 a lab name of 300 characters is cut to at most 200 (the cut is in the value the field shows, not hidden), and a doctor of 300 likewise', () => {
    const long = `${'Longname '.repeat(40)}Lab`;
    expect(long.length).toBeGreaterThan(300);
    const r = run({ lab: long, doctor: `Dr. ${long}` });
    expect([...r.lab].length).toBeLessThanOrEqual(200);
    expect([...r.doctor].length).toBeLessThanOrEqual(200);
  });
  it('STORY-011 AC-5 a field that is nothing but controls is empty, not a space', () => {
    const r = run({ doctor: '\u202E\u0007\u200b' });
    expect(r.doctor, 'a value that is only controls is empty or has no visible control left').not.toMatch(DIRTY);
    expect(r.doctor, 'never a bare space').toBe(r.doctor.trim());
  });
  it('STORY-011 AC-5 a date before 1900-01-01 is not suggested, 1900-01-01 itself is, and a date after today is not', () => {
    expect(isEmpty(run({ sampleDate: '31-12-1899', reportDate: null }).date)).toBe(true);
    expect(run({ sampleDate: '01-01-1900', reportDate: null }).date).toBe('1900-01-01');
    expect(isEmpty(run({ sampleDate: '23-12-2026', reportDate: null }).date)).toBe(true);
    expect(run({ sampleDate: '22-12-2026', reportDate: null }).date).toBe('2026-12-22');
  });
  it('STORY-011 AC-5 a suggested date is always a calendar date of the shape YYYY-MM-DD', () => {
    for (const d of ['14-03-2026', '29-02-2024', '01-01-2000', '31-12-2025']) expect(run({ sampleDate: d, reportDate: null }).date, d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('STORY-011 AC-5 nothing found: every field is empty and no person is suggested', () => {
    const r = suggestMetadata(['Total Cholesterol 212 mg/dL'], PEOPLE, undefined, TODAY);
    expect(isEmpty(r.date) && isEmpty(r.lab) && isEmpty(r.doctor) && isEmpty(r.personId)).toBe(true);
  });
});
