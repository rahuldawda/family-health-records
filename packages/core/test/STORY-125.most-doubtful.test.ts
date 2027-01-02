// STORY-125: one reason is stored for a waiting value, and a harmless one never hides a serious one (docs/clinical/check-groups.md, rule 2). Synthetic lines and values only.
import { describe, expect, it } from 'vitest';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { parseThresholds } from '../src/extraction/route.ts';
import { readLayouts, valueRows } from '../src/extraction/values.ts';
import { extractValues } from '../src/extraction/extract.ts';
import { BY_DOUBT, CLEAR_REASONS, createReviewApi, doubtOf, rowsOfReport, toReviewValue, waitReasonOf, type ReviewValue, type WaitReason } from '../src/index.ts';
import { withIdentity } from './helpers/identity.ts';
import { cells, pageOf, type Row } from './helpers/page.ts';

const FILE = ['two_people', 'two_dates', 'other_sample', 'page_not_certain', 'two_values'];
const OF_ROW = ['value_unreadable', 'range_reversed', 'unit_plausibility', 'qualifier'];
const DOUBTFUL = BY_DOUBT.filter((r) => !(CLEAR_REASONS as readonly string[]).includes(r));
/** The value with both reasons, each where the reader puts it. `not_digital` is the one that has no place of its own: the page is a scan. */
function both(clear: WaitReason, doubt: WaitReason): Parameters<typeof waitReasonOf>[0] {
  const v: Record<string, unknown> = { verification_status: 'pending', marker_code: doubt === 'name_unknown' ? null : 'NA', review_reason: null, hold: clear === 'not_digital' ? null : clear, source: clear === 'not_digital' ? 'ocr' : 'digital', doubts: [] };
  if (doubt === 'name_unknown') v.hold = 'lookalike';
  else if (FILE.includes(doubt)) v.file_hold = doubt; else if (OF_ROW.includes(doubt)) v.review_reason = doubt; else v.doubts = [doubt];
  return v as never;
}

describe('STORY-125 of several reasons the most doubtful is stored', () => {
  it.each(CLEAR_REASONS.flatMap((c) => DOUBTFUL.map((d) => [c, d] as const)))('STORY-125 %s with %s', (clear, doubt) => {
    expect(waitReasonOf(both(clear, doubt))).toBe(doubt);
  });
  it.each(CLEAR_REASONS.filter((c) => c !== 'not_digital'))('STORY-125 %s alone stays as it is, on a scan too', (clear) => {
    for (const source of ['digital', 'ocr'] as const) expect(waitReasonOf({ verification_status: 'pending', marker_code: 'NA', review_reason: null, hold: clear, source })).toBe(clear);
  });
  it('STORY-125 the list holds every reason once, the clear ones last, and the reader\u2019s new one is a doubt about the heading', () => {
    expect(new Set(BY_DOUBT).size).toBe(BY_DOUBT.length);
    expect(BY_DOUBT.slice(-CLEAR_REASONS.length)).toEqual([...CLEAR_REASONS]);
    expect(BY_DOUBT.filter((waitReason) => waitReason !== 'not_digital' && doubtOf({ waitReason, unitOriginal: 'mg/dL' }) === null)).toEqual([]);
    expect(doubtOf({ waitReason: 'heading_unknown', unitOriginal: 'mg/dL' })).toBe('heading');
  });
  it('STORY-125 a reason that is not in the list yet is not hidden either', () => {
    expect(waitReasonOf({ verification_status: 'pending', marker_code: 'NA', review_reason: null, hold: 'unitless', doubts: ['a_later_reason' as never], source: 'digital' })).toBe('a_later_reason');
  });
});

describe('STORY-125 read from a page', () => {
  const ON = parseThresholds({ ...raw, autoAcceptOn: true });
  async function reasons(rows: Row[]) {
    const pages = withIdentity([{ ...pageOf(rows), images: [], invisibleText: false }]);
    const r = await readLayouts({ pages }, ON);
    return valueRows(r!.values, { documentId: 'd1', profileId: 'p1', takenOn: null }).rows.map((x) => x.wait_reason);
  }
  it.each([
    ['a limit in words', cells('Sodium', '140', 'mmol/L', 'up to 145'), 'range_in_words'],
    ['a limit in words, and a number that is not possible', cells('Sodium', '1400', 'mmol/L', 'up to 145'), 'outside_possible_range'],
    ['a number on a strict limit', cells('Sodium', '145', 'mmol/L', '< 145'), 'on_strict_limit'],
  ])('STORY-125 %s', async (_, row, code) => {
    expect(await reasons([row])).toEqual([code]);
  });
  // the one test without a unit that is not easy to mix up; read without the rules for the whole file, which hold every row of urine
  it.each([['', '6.0', 'unitless'], ['', '<6.0', 'qualifier'], ['mg/dL', '6.0', 'unit']])('STORY-125 a test without a unit, printed with the unit "%s" and the value %s', (unit, value, code) => {
    const values = extractValues([pageOf([cells('Urine pH', value, unit, '5 - 8')])], { source: 'digital', thresholds: ON }).filter((v) => v.marker_code === 'URINE_PH');
    expect(values.map(waitReasonOf)).toEqual([code]);
  });
  it('STORY-125 nothing that was accepted waits for it', async () => {
    expect(await reasons([cells('Sodium', '140', 'mmol/L', '135 - 145')])).toEqual([null]);
  });
});

describe('STORY-125 the page that checks a report', () => {
  const DOC = '33333333-3333-4333-8333-333333333333';
  const row = (o: Record<string, unknown> = {}) => ({ id: 'a', document_id: DOC, profile_id: 'p', page_no: 1, verification_status: 'pending', marker_code: null, printed_name: 'Canary Index', wait_reason: 'name_unknown', version: 0, value_original: '12.5', unit_original: 'zz/mL', raw_text: '', ...o });
  it('STORY-125 a new test in a file with two people stays a new test, and says so', () => {
    const of = (o: Record<string, unknown>) => rowsOfReport([toReviewValue(row(o)) as ReviewValue]).newTests.map((n) => n.doubt ?? 'none');
    expect([of({}), of({ wait_reason: 'two_people' }), of({ wait_reason: 'page_not_certain' }), of({ wait_reason: 'two_people', marker_code: 'NA' })]).toEqual([['none'], ['all'], ['all'], []]);
  });
  const api = (pages: () => Response) => {
    const asked: string[] = [];
    const a = createReviewApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: async (u: string | URL | Request) => {
      const url = String(u instanceof Request ? u.url : u); asked.push(url);
      return url.includes('/document_pages') ? pages() : Response.json([row(), row({ id: 'b', page_no: 2 }), row({ id: 'c', page_no: 3 })]);
    } } as never);
    return { a, asked };
  };
  it('STORY-125 each value says how its page was read, and the text of a page is not asked for', async () => {
    const { a, asked } = api(() => Response.json([{ page_no: 1, text_source: 'text_layer' }, { page_no: 2, text_source: 'embedded_ocr' }]));
    const r = await a.ofReport('t', DOC);
    expect(r.ok && r.values.map((v) => v.textSource)).toEqual(['text_layer', 'embedded_ocr', null]);
    expect(asked[1]).toContain('document_pages?select=page_no,text_source&document_id=eq.');
  });
  it('STORY-125 when that cannot be read the values are shown, and no page counts as read from the file', async () => {
    const r = await api(() => new Response('{}', { status: 500 })).a.ofReport('t', DOC);
    expect(r.ok && r.values.map((v) => v.textSource)).toEqual([null, null, null]);
  });
});
