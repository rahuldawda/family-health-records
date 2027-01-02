// STORY-127: which waiting rows were read clearly, and so may be ticked in groups (docs/clinical/check-groups.md). Made-up rows.
import { describe, expect, it, vi } from 'vitest';
import { BY_DOUBT, CLEAR_REASONS, createCheckAll, createReviewApi, doubtOf, listReportValues, rowsOfReport, type ReviewValue } from '../src/index.ts';

const row = (o: Partial<ReviewValue> = {}): ReviewValue => ({
  id: 'v1', documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: null, rawText: '', markerCode: 'HGB', waitReason: 'not_digital', version: 1, valueOriginal: '13.8', unitOriginal: 'g/dL', valueNormalised: 13.8, unitNormalised: 'g/dL',
  refRangeText: '13 - 17', refLow: 13, refHigh: 17, flag: null, origin: 'parser', status: 'pending', ...o,
});
const DIGITAL: [string, string][] = [['no_possible_range', 'all'], ['unitless', 'all'], ['unverified_label', 'name'], ['on_strict_limit', 'range'], ['range_in_words', 'range'], ['range_with_unit', 'range']];
const DOUBT: [string, string][] = [
  ['unverified_entry', 'name'], ['unverified_unit', 'all'], ['lookalike', 'name'], ['fuzzy', 'name'], ['ambiguous_label', 'name'], ['match_review', 'name'], ['review_context', 'name'], ['timing', 'name'], ['urea_no_range', 'name'],
  ['unit', 'fit'], ['unit_plausibility', 'fit'], ['outside_possible_range', 'fit'], ['value_unreadable', 'number'], ['inequality', 'sign'], ['qualifier', 'sign'], ['range_reversed', 'range'], ['range_scale', 'range'], ['range_second_line', 'range'],
  ['row_context', 'heading'], ['heading_unknown', 'heading'], ['page_not_certain', 'all'], ['low_confidence', 'all'], ['two_people', 'all'], ['two_dates', 'all'], ['other_sample', 'all'], ['two_values', 'all'], ['name_unknown', 'all'],
];

describe('STORY-127 read clearly, or in doubt', () => {
  it('STORY-127 a scan that passed every check is clear, on any page', () => {
    for (const digital of [true, false, undefined]) expect(doubtOf(row({ digital }))).toBeNull();
  });
  it.each(DIGITAL)('STORY-127 %s is clear on a digital page only', (waitReason, doubt) => {
    expect([true, false, undefined].map((digital) => doubtOf(row({ waitReason, digital })))).toEqual([null, doubt, doubt]);
  });
  it.each(DOUBT)('STORY-127 %s keeps its own tick on a digital page too', (waitReason, doubt) => {
    expect(doubtOf(row({ waitReason, digital: true }))).toBe(doubt);
  });
  it('STORY-127 a reason this version does not know, or none, is a doubt', () => {
    for (const waitReason of ['a_later_reason', 'toString', '', null, undefined]) expect(doubtOf(row({ waitReason, digital: true }))).toBe('all');
  });
  it('STORY-127 a sign that another reason hides is a doubt', () => {
    for (const valueOriginal of ['<0.5', ' > 90', '≤5']) expect(doubtOf(row({ waitReason: 'unitless', digital: true, valueOriginal }))).toBe('sign');
  });
  it('STORY-127 a result in words keeps its own tick, unless the test is of urine or a smear', () => {
    const words = (markerCode: string, valueOriginal: string) => doubtOf(row({ markerCode, valueOriginal, waitReason: 'no_possible_range', digital: true }));
    expect([words('HIV', 'Non-reactive'), words('BLOOD_GROUP', 'O'), words('HGB', 'Negative')]).toEqual(['all', 'all', 'all']);
    expect([words('URINE_GLUCOSE', 'Negative'), words('SMEAR_RBC', 'Normocytic'), words('HGB', '13.8')]).toEqual([null, null, null]);
    expect(doubtOf(row({ markerCode: 'HIV', valueOriginal: 'Reactive' }))).toBe('all'); // a scan that passed every check, too
  });
  it('STORY-127 the groups of the page follow the list', () => {
    const r = rowsOfReport([row({ id: 'a', waitReason: 'unitless', digital: true }), row({ id: 'b', waitReason: 'unitless' }), row({ id: 'c', waitReason: 'name_unknown', markerCode: null, printedName: 'CANARY', digital: true })]);
    expect([r.clear, r.closely, r.newTests].map((g) => g.map((x) => x.value.id))).toEqual([['a'], ['b'], ['c']]);
  });
});

describe('STORY-127 a heading the app does not know (security L3)', () => {
  const under = (o: Partial<ReviewValue> = {}) => row({ waitReason: 'heading_unknown', digital: true, printedHeading: 'Wellness Panel', ...o });
  it('STORY-127 its rows are clear only on a digital page, and only when its words can be shown', () => {
    expect(doubtOf(under())).toBeNull();
    for (const o of [{ digital: false }, { digital: undefined }, { printedHeading: null }, { printedHeading: ' ' }]) expect(doubtOf(under(o))).toBe('heading');
    expect([doubtOf(under({ valueOriginal: '<5' })), doubtOf(under({ markerCode: 'HIV', valueOriginal: 'Non-reactive' }))]).toEqual(['sign', 'all']);
  });
  it('STORY-127 they come last, each with the heading that must stand above it', () => {
    const r = rowsOfReport([under({ id: 'a', bbox: [0, 0.1, 1, 0.01] }), row({ id: 'b', bbox: [0, 0.2, 1, 0.01] }), under({ id: 'c', bbox: [0, 0.3, 1, 0.01], printedHeading: null })]);
    expect(r.clear.map((x) => [x.value.id, x.heading])).toEqual([['b', undefined], ['a', 'Wellness Panel']]);
    expect(r.closely.map((x) => [x.value.id, x.doubt])).toEqual([['c', 'heading']]);
  });
});

describe('STORY-127 how the page knows that a page is digital', () => {
  const DOC = '33333333-3333-4333-8333-333333333333';
  const stored = (n: number) => ({ id: `v${n}`, document_id: DOC, profile_id: 'p1', page_no: n, bbox: null, raw_text: '', marker_code: 'HGB', value_original: '13.8', unit_original: 'g/dL', wait_reason: 'unitless', verification_status: 'pending', origin: 'parser', version: 1 });
  const open = async (pages: () => Response) => {
    const fetchFn = vi.fn(async (url: string) => (url.includes('/document_pages?') ? pages() : new Response(JSON.stringify([stored(1), stored(2), stored(3)]), { status: 200 })));
    const s = createCheckAll({ api: createReviewApi({ url: 'https://api.example.test', publishableKey: 'k', fetchFn: fetchFn as never }), token: async () => 't' });
    await s.open(DOC);
    return s.state();
  };
  it('STORY-127 rows of a page whose own text was read are clear; rows of a scanned page are not', async () => {
    const s = await open(() => new Response(JSON.stringify([{ page_no: 1, text_source: 'text_layer' }, { page_no: 2, text_source: 'ocr' }, { page_no: 3, text_source: 'embedded_ocr' }]), { status: 200 }));
    expect([s.rows.clear.map((r) => r.value.id), s.rows.closely.map((r) => r.value.id)]).toEqual([['v1'], ['v2', 'v3']]);
  });
  it('STORY-127 when that cannot be read, the page opens all the same and every row is in doubt', async () => {
    const s = await open(() => new Response('', { status: 500 }));
    expect([s.status, s.rows.clear.length, s.rows.closely.length]).toEqual(['ready', 0, 3]);
  });
});

describe('STORY-127 the list of reasons and the order of reasons agree', () => {
  it('STORY-127 what is clear on a digital page is what the backend calls clear, and nothing else', () => {
    expect(BY_DOUBT.filter((waitReason) => doubtOf(row({ waitReason, digital: true })) === null).sort()).toEqual([...CLEAR_REASONS].sort());
  });
});

describe('STORY-127 the list of a report', () => {
  it('STORY-127 a waiting test the app does not know has its printed name there, not its whole line', () => {
    const list = listReportValues([row({ id: 'a', markerCode: null, waitReason: 'name_unknown', printedName: 'CANARY', rawText: 'CANARY 2.1 mg/dL 1.6 - 2.6' }), row({ id: 'b', markerCode: null, waitReason: null, rawText: 'CANARY 2.1' })]);
    expect(list.map((x) => x.name).sort()).toEqual(['CANARY', 'CANARY 2.1']);
  });
});
