// STORY-008 AC-2 and STORY-011 AC-2 to AC-4 (S5-A8), developer unit tests of the suggesters. Inline synthetic strings only; QA's acceptance files cover the same ground separately.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DOCUMENT_TYPES, matchPerson, onSuggestFailure, pageTextsOf, pageTextsOfYielding, parseDate, suggestDocumentType, suggestForUpload, suggestMetadata, suggestReportDate } from '../src/index.ts';

const TODAY = '2026-12-22';
const P = [{ id: 'p-a', name: 'Fixture Parent' }, { id: 'p-c', name: 'Fixture Child' }];

describe('STORY-011 AC-2 dates', () => {
  it('STORY-011 the four printed forms and more give 2019-03-05; impossible dates give null (no rollover)', () => {
    for (const s of ['05/03/2019', '05-Mar-2019', '5 March 2019', '2019-03-05', '05.03.2019', '5 Sept 2019 ok'.replace('Sept 2019', 'Mar 2019'), 'Sample on 05 MAR 2019 at lab']) expect(parseDate(s), s).toBe('2019-03-05');
    expect(parseDate('5 Sept 2019')).toBe('2019-09-05');
    for (const s of ['13/13/2019', '31/02/2019', '29/02/2019', '32/01/2019', 'no date here', '']) expect(parseDate(s), s).toBeNull();
    expect(parseDate('29/02/2020')).toBe('2020-02-29');
  });
});
describe('STORY-011 AC-3 which date', () => {
  const page = (...lines: string[]) => [lines.join('\n')];
  it('STORY-011 collection beats reporting beats printing; printing alone and unlabelled dates give null; a future date is not suggested', () => {
    expect(suggestReportDate(page('Printed: 12-07-2026', 'Reported: 09-07-2026', 'Sample Collected: 08-07-2026'), TODAY)).toBe('2026-07-08');
    expect(suggestReportDate(page('Printed: 12-07-2026', 'Report Date: 09-07-2026'), TODAY)).toBe('2026-07-09');
    expect(suggestReportDate(page('Printed: 12-07-2026'), TODAY)).toBeNull();
    expect(suggestReportDate(page('Born 12-07-1990'), TODAY)).toBeNull();
    expect(suggestReportDate(page('Report Date: 12-07-2027'), TODAY)).toBeNull();
    expect(suggestReportDate(page('Sample Date: 14-03-2026 Report Date: 15-03-2026'), TODAY)).toBe('2026-03-14');
  });
  it('STORY-011 the answer does not depend on the time zone (integer arithmetic, no Date)', () => {
    expect(readFileSync(new URL('../src/extraction/metadata.ts', import.meta.url), 'utf8').match(/new Date\(|Date\.parse|Date\.UTC/g)?.length).toBe(1); // the clock for "today" only
  });
});
describe('STORY-011 AC-4 person', () => {
  it('STORY-011 titles, case and spacing are ignored; none or two matches give null', () => {
    expect(matchPerson('Mr. FIXTURE   PARENT', P)).toEqual({ profileId: 'p-a', unique: true });
    expect(matchPerson('Somebody Else', P)).toEqual({ profileId: null, unique: false });
    expect(matchPerson('Fixture Parent', [...P, { id: 'p-x', name: 'fixture parent' }])).toEqual({ profileId: null, unique: false });
  });
  it('STORY-011 only allowed profiles are compared, before matching; the result holds no name', () => {
    expect(matchPerson('Fixture Child', P, ['p-a'])).toEqual({ profileId: null, unique: false });
    expect(matchPerson('Fixture Parent', [...P, { id: 'p-x', name: 'Fixture Parent' }], ['p-a', 'p-c'])).toEqual({ profileId: 'p-a', unique: true });
    expect(Object.keys(matchPerson('Fixture Parent', P)).sort()).toEqual(['profileId', 'unique']);
  });
});
describe('STORY-008 AC-2 type suggester', () => {
  it('STORY-008 AC-1 the list is the nine types in the story order', () => {
    expect(DOCUMENT_TYPES.map((t) => t.key)).toEqual(['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other']);
  });
  it('STORY-008 nothing typical gives other, not suggested; the threshold comes from the config', () => {
    for (const t of ['', '   ', 'Dear Sir, see you soon.']) expect(suggestDocumentType(t)).toEqual({ type: 'other', suggested: false });
    const text = 'TAX INVOICE / BILL\nBill No: 1';
    expect(suggestDocumentType(text, { minScore: 1 })).toEqual({ type: 'bill', suggested: true });
    expect(suggestDocumentType(text, { minScore: 999 })).toEqual({ type: 'other', suggested: false });
  });
  it('STORY-008 a failure is "no type", never a throw', () => {
    expect(suggestDocumentType(null as unknown as string)).toEqual({ type: null, suggested: false });
  });
});
describe('STORY-011 prefill is clean and the code stays on the device', () => {
  it('STORY-011 controls and bidi marks are removed and a long value is cut at 200', () => {
    const m = suggestMetadata([`Fictional Health Centre\nReferred By: Dr. Example\u202E Referrer\nPatient Name: ${'Aaaa '.repeat(80)}`], [], undefined, TODAY);
    expect(m.doctor).toBe('Dr. Example Referrer');
    expect(m.patientName.length).toBeLessThanOrEqual(200);
    expect(/[\u202a-\u202e\u2066-\u2069]/.test(m.doctor)).toBe(false);
  });
  it('STORY-011 the suggesters import no network, storage or logger module and never log', () => {
    for (const f of ['doc-type.ts', 'metadata.ts']) {
      const src = readFileSync(new URL(`../src/extraction/${f}`, import.meta.url), 'utf8');
      expect(src, f).not.toMatch(/\b(fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|console\.|log\()/);
      expect([...src.matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]).filter((s) => !s!.startsWith('./')), f).toEqual([]);
    }
  });
  it('STORY-011 a canary name in the text appears only in patientName, and a suggester that cannot parse says nothing', () => {
    const m = suggestMetadata(['Patient Name: CANARY ZEBRA\nSample Date: 01-02-2026'], P, undefined, TODAY);
    expect(m).toEqual({ date: '2026-02-01', patientName: 'CANARY ZEBRA', lab: '', doctor: '', personId: null, personUnique: false });
    expect(suggestMetadata(null as unknown as string[], P)).toEqual({ date: null, patientName: '', lab: '', doctor: '', personId: null, personUnique: false });
  });
});

describe('STORY-011 AC-3 clinical date-label cases (docs/clinical/S5-A8-date-rule.md)', () => {
  const r = (...lines: string[]) => suggestReportDate([lines.join('\n')], TODAY);
  it('STORY-011 "Printed Date" before "Report Date" gives the report date', () => { expect(r('Printed Date: 20-12-2026', 'Report Date: 10-12-2026')).toBe('2026-12-10'); });
  it('STORY-011 "Next Due Date", "Expiry Date" and "Received Date" alone give no date', () => {
    for (const l of ['Next Due Date: 01-12-2026', 'Expiry Date: 01-12-2026', 'Received Date: 09-12-2026']) expect(r(l), l).toBeNull();
  });
  it('STORY-011 "Registered On" plus "Reported On" gives the reported date', () => { expect(r('Registered On: 08-12-2026 Reported On: 10-12-2026')).toBe('2026-12-10'); });
  it('STORY-011 "Date of Birth" plus "Date" gives the Date value; a bare "Date" after a column break counts', () => {
    expect(r('Date of Birth: 01-01-1980', 'Date: 10-12-2026')).toBe('2026-12-10');
    expect(r('Lab | Date: 10-12-2026')).toBe('2026-12-10');
    expect(r('Date of Birth: 01-01-1980')).toBeNull();
  });
  it('STORY-011 two-digit years are not read; "Sample Collected: 09.12.2026" is; a future collection date falls to the reporting date', () => {
    expect(r('Collected On 09/12/26')).toBeNull();
    expect(r('Sample Collected: 09.12.2026')).toBe('2026-12-09');
    expect(r('Sample Collected: 01-01-2027', 'Report Date: 10-12-2026')).toBe('2026-12-10');
  });
});

describe('STORY-011 security: bounded work on crafted text (S5-A8 finding 1)', () => {
  const item = (text: string, i: number) => ({ text, x: 10, y: i * 12, w: 6, h: 10 });
  it('STORY-011 100,000 items each on its own line are handled within budget (it took 55 s) and the answer is a text, never a freeze', () => {
    const t0 = Date.now();
    const texts = pageTextsOf([{ page: 1, width: 595, height: 1_200_000, items: Array.from({ length: 100_000 }, (_, i) => item('A', i)) }]);
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(texts).toHaveLength(1);
  });
  it('STORY-011 a page under the item cap is grouped exactly as before: 3,000 items on 1,000 lines give 1,000 lines', () => {
    const items = Array.from({ length: 3000 }, (_, i) => ({ text: 'ab', x: (i % 3) * 30, y: Math.floor(i / 3) * 12, w: 20, h: 10 }));
    const t0 = Date.now();
    const lines = pageTextsOf([{ page: 1, width: 595, height: 20000, items }])[0]!.split('\n');
    expect(lines).toHaveLength(1000); expect(lines[0]).toBe('ab ab ab');
    expect(Date.now() - t0).toBeLessThan(1000);
  });
  it('STORY-011 a 200,000-character line of "Patient: 1 " and one of "Doctor: 1 " are read within budget (16 to 19 s before)', () => {
    for (const label of ['Patient', 'Doctor']) {
      const line = `${label}: 1 `.repeat(Math.ceil(200_000 / (label.length + 5))).slice(0, 200_000);
      const t0 = Date.now();
      suggestMetadata([line], P, undefined, TODAY);
      expect(Date.now() - t0, label).toBeLessThan(1000);
    }
  });
  it('STORY-011 a date label followed by 200,000 spaces is read within budget', () => {
    const t0 = Date.now();
    suggestReportDate([`Date${' '.repeat(200_000)}`], TODAY);
    expect(Date.now() - t0).toBeLessThan(1000);
  });
  it('STORY-011 the yielding version gives the same texts and hands the loop back between pages', async () => {
    const pages = [1, 2, 3].map((n) => ({ page: n, width: 595, height: 842, items: [item('Patient Name: Test Patient A', 1)] }));
    let ticks = 0; const timer = setInterval(() => { ticks++; }, 0);
    const out = await pageTextsOfYielding(pages);
    clearInterval(timer);
    expect(out).toEqual(pageTextsOf(pages)); expect(ticks).toBeGreaterThan(0);
  });
  it('STORY-011 a limit or a failure says only the code suggest.failed', () => {
    const seen: string[] = [];
    onSuggestFailure((c) => { seen.push(c); });
    pageTextsOf([{ page: 1, width: 1, height: 1, items: Array.from({ length: 20_001 }, (_, i) => item('A', i)) }]);
    suggestForUpload(null as never, P);
    onSuggestFailure(null);
    expect(seen).toEqual(['suggest.failed', 'suggest.failed']);
  });
});
describe('STORY-011 a cut never leaves half of a surrogate pair', () => {
  it('STORY-011 a name of letters outside the basic plane that is cut at 200 units gives a value with no lone surrogate', () => {
    const m = suggestMetadata([`Patient Name: a${'\u{1D400}'.repeat(110)}`], P, undefined, TODAY);
    expect(m.patientName.length).toBeGreaterThan(150); expect(m.patientName.length).toBeLessThanOrEqual(200);
    expect(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(m.patientName)).toBe(false);
  });
});
