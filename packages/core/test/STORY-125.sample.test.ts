// STORY-125, ADR-014 part 5: the same own name and unit in blood and in urine are never one trend. What the paper names at a row, the name that is suggested, the trends, and what stays unclear. Synthetic only.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../src/extraction/extract.ts';
import { sampleOfRow } from '../src/extraction/sample.ts';
import { sampleNotKnown } from '../src/insights/own-tests.ts';
import { valueRows } from '../src/extraction/values.ts';
import { alreadyOnReport, answerOf, buildSeries, createChartApi, listReportValues, ownTestFields, ownTestOptions, rowsOfReport, seriesName, toReviewValue, type ChartRow } from '../src/index.ts';
import { cells, pageOf, type Row } from './helpers/page.ts';

const P = '22222222-2222-4222-8222-222222222222';
const DOC = '33333333-3333-4333-8333-333333333333';
let n = 0;
const row = (o: Partial<ChartRow> = {}): ChartRow => ({ id: `11111111-1111-4111-8111-${String(++n).padStart(12, '0')}`, profile_id: P, document_id: DOC, page_no: 1, marker_code: null, own_test_name: 'Canary Index', value_original: '12.5',
  unit_original: 'mg/dL', value_normalised: 12.5, unit_normalised: 'mg/dL', ref_low: null, ref_high: null, ref_range_text: null, flag: null, taken_on: '2026-01-10', verification_status: 'confirmed', source_deleted: false, ...o });
const names = (rows: ChartRow[]) => buildSeries(rows).map((s) => [seriesName(s), s.points.length]);
const canary = cells('Canary Index', '12.5', 'mg/dL', '10 - 20');
/** The sample of every row, page after page, as it is stored. */
const samples = (...pages: (Row[] | { title: string; rows: Row[] })[]) => valueRows(extractValues(pages.map((p, i) => (Array.isArray(p) ? pageOf(p, { page: i + 1 }) : pageOf(p.rows, { page: i + 1, title: p.title })))),
  { documentId: 'd', profileId: 'p', takenOn: null }).rows.map((r) => r.printed_sample);

describe('STORY-125 what the paper names at a row', () => {
  const cues = { name: 'Canary Index', panel: null, title: null, line: null, other: false };
  it.each([
    ['nothing', {}, 'none'], ['the heading', { panel: 'Canary Index - Serum' }, 'blood'], ['the heading', { panel: 'URINE ROUTINE' }, 'urine'], ['the title', { title: 'STOOL EXAMINATION' }, 'stool'], ['the sample line', { line: 'Sample Type : Serum' }, 'blood'],
    ['the name before the heading', { name: 'Canary Index, CSF', panel: 'SERUM TESTS' }, 'csf'], ['the heading before the title and the page', { panel: 'Canary Index - Urine', title: 'BLOOD TESTS', line: 'Sample: Serum' }, 'urine'],
    ['a title and a sample line that differ', { title: 'URINE ROUTINE', line: 'Sample: Serum' }, 'unclear'], ['only an earlier page', { other: true }, 'unclear'], ['the heading, whatever an earlier page said', { panel: 'Canary Index - Serum', other: true }, 'blood'],
    ['two samples at once', { panel: 'Serum and urine' }, 'unclear'], ['a fluid that is not told apart', { panel: 'Synovial fluid' }, 'unclear'], ['what was looked for, not the sample', { name: 'Occult blood', panel: 'STOOL' }, 'stool'],
    ['the cells that were counted', { name: 'Red blood cells', panel: 'URINE ROUTINE' }, 'urine'],
  ])('STORY-125 %s', (_, o, sample) => { expect(sampleOfRow({ ...cues, ...o })).toBe(sample); });
  it('STORY-125 page by page: a urine page does not make the next page urine, and does not leave it known', () => {
    expect(samples({ title: 'URINE ROUTINE', rows: [canary] }, { title: 'BLOOD CHEMISTRY', rows: [canary] })).toEqual(['urine', 'blood']);
    expect(samples([canary])).toEqual(['none']);
    expect(samples({ title: 'URINE SAMPLE', rows: [canary] }, { title: 'OTHER TESTS', rows: [canary] })).toEqual(['urine', 'unclear']);
  });
});

describe('STORY-125 the trends', () => {
  it('STORY-125 the same name and unit in two samples are two trends, and each title says which', () => {
    expect(names([row({ printed_sample: 'blood' }), row({ printed_sample: 'urine' }), row({ printed_sample: 'none' }), row({ printed_sample: 'urine' }), row({ printed_sample: 'stool' })])).toEqual([['Canary Index', 2], ['Canary Index, urine', 2], ['Canary Index, stool', 1]]);
  });
  it('STORY-125 the sample in the name and at the row are one: no trend is cut in two', () => {
    expect(names([row({ own_test_name: 'Canary Index, urine', printed_sample: null }), row({ own_test_name: 'Urinary canary index', printed_sample: 'urine' }), row({ printed_sample: 'urine' })])).toHaveLength(1);
  });
  it('STORY-125 a name that says blood, serum or plasma is the trend of the name without it, and answers the question; urine stays apart', () => {
    for (const name of ['Calcium, serum', 'Calcium, Serum', 'Calcium, plasma', 'Calcium, blood', 'Serum calcium', 'Calcium - Serum', 'Calcium (serum)']) {
      expect(names([row({ own_test_name: name, printed_sample: 'unclear' }), row({ own_test_name: 'Calcium', printed_sample: 'blood' })]).map((x) => x[1]), name).toEqual([2]);
      expect(sampleNotKnown(name, 'unclear'), name).toBe(false);
      expect(names([row({ own_test_name: name }), row({ own_test_name: 'Calcium, urine' })]), name).toHaveLength(2);
    }
    expect(sampleNotKnown('Calcium', 'unclear')).toBe(true); expect(sampleNotKnown('Blood calcium', 'unclear')).toBe(true);
  });
  it('STORY-125 whole blood, occult blood and plasma cells stay names', () => {
    for (const [name, without] of [['Whole blood', 'Whole'], ['Occult blood', 'Occult'], ['Plasma cells', 'Cells'], ['Glucose, whole blood', 'Glucose, whole'], ['Serum', 'Canary']]) expect(names([row({ own_test_name: name }), row({ own_test_name: without })]), name).toHaveLength(2);
    expect([sampleNotKnown('Occult blood', 'unclear'), sampleNotKnown('Plasma cells', 'unclear')]).toEqual([true, true]);
  });
  it('STORY-125 what the person wrote in the name comes before what the app read', () => {
    expect(names([row({ own_test_name: 'Canary Index (serum)', printed_sample: 'urine' }), row({ own_test_name: 'Canary Index (serum)', printed_sample: 'blood' })])).toEqual([['Canary Index (serum)', 2]]);
  });
  it('STORY-125 a value whose sample is unclear joins nothing, until its name says the sample', () => {
    expect(names([row({ printed_sample: 'unclear' }), row({ printed_sample: 'unclear' }), row({ printed_sample: 'urine' }), row({ printed_sample: 'blood' })]).map((x) => x[1])).toEqual([1, 1, 1, 1]);
    expect(names([row({ own_test_name: 'Canary Index, urine', printed_sample: 'unclear' }), row({ printed_sample: 'urine' })]).map((x) => x[1])).toEqual([2]);
  });
  it('STORY-125 a value from before samples were kept counts as blood, as most results are', () => {
    expect(names([row(), row({ printed_sample: 'blood' }), row({ printed_sample: 'urine' })]).map((x) => x[1])).toEqual([2, 1]);
  });
  it('STORY-125 the sample comes with the name from the server', async () => {
    const [a, b] = [row(), row()];
    const bare = [a, b].map(({ own_test_name: _n, ...r }) => r);
    const fetchFn = (async (url: string) => ({ ok: true, status: 200, headers: new Headers(), json: async () => (url.endsWith('own_test_names') ? [{ id: a.id, own_test_name: 'Canary Index', printed_sample: 'urine' }, { id: b.id, own_test_name: 'Canary Index', printed_sample: null }] : bare) })) as unknown as typeof fetch;
    const r = await createChartApi({ url: 'https://x.invalid', publishableKey: 'k', fetchFn }).chartValues('t', P);
    expect(r.ok && names(r.rows)).toEqual([['Canary Index, urine', 1], ['Canary Index', 1]]);
  });
});

describe('STORY-125 the screens', () => {
  const val = (o: Record<string, unknown> = {}) => toReviewValue({ id: `v${++n}`, profile_id: P, page_no: 1, verification_status: 'pending', printed_name: 'Canary Index', value_original: '12.5', unit_original: 'mg/dL', wait_reason: 'name_unknown', printed_sample: 'blood', ...o })!;
  it('STORY-125 the suggested name has the sample when it is not blood, and a tick saves that name', () => {
    const urine = val({ printed_sample: 'urine' });
    expect(ownTestFields(urine).name).toBe('Canary Index, urine');
    expect(answerOf(urine, { kind: 'same' })).toMatchObject({ ok: true, answer: { kind: 'own', body: { p_own_test_name: 'Canary Index, urine' } } });
    expect([val(), val({ printed_sample: 'none' }), val({ printed_sample: 'unclear' }), val({ printed_sample: null }), val({ printed_sample: 'a_later_code' })].map((v) => ownTestFields(v).name)).toEqual(Array(5).fill('Canary Index'));
    expect(ownTestFields(val({ printed_name: 'Urine canary', printed_sample: 'urine' })).name).toBe('Urine canary');
    expect(ownTestFields(val({ printed_name: 'n'.repeat(97), printed_sample: 'urine' })).name).toBe('n'.repeat(97));   // a name that would get too long stays; the sample is kept beside it
  });
  it('STORY-125 the row asks for the sample only when nobody knows it', () => {
    const r = rowsOfReport([val(), val({ printed_sample: 'none' }), val({ printed_sample: 'urine' }), val({ printed_sample: 'unclear' }), val({ printed_sample: null }), val({ printed_sample: null, printed_name: 'Serum canary' })]);
    expect(r.newTests.map((x) => x.askSample ?? false)).toEqual([false, false, false, true, true, false]);
  });
  it('STORY-125 a report with both lists them apart, and the names offered again say the sample', () => {
    const v = (o: Record<string, unknown>) => val({ verification_status: 'confirmed', own_test_name: 'Canary Index', ...o });
    expect(listReportValues([v({}), v({ printed_sample: 'urine' })]).map((x) => x.name)).toEqual(['Canary Index', 'Canary Index, urine']);
    expect(ownTestOptions([row({ printed_sample: 'urine' }), row({ printed_sample: 'blood' }), row({ printed_sample: 'urine' })]).map((x) => x.name).sort()).toEqual(['Canary Index', 'Canary Index, urine']);
  });
  it('STORY-125 "already on this report" knows the sample when it was typed, and asks when it was not', () => {
    const both = [val({ printed_sample: 'blood' }), val({ printed_sample: 'urine' })];
    const found = (name: string) => alreadyOnReport(both, { p_marker_code: null, p_own_test_name: name }).length;
    expect([found('Canary Index, urine'), found('Canary Index'), found('Canary Index, stool')]).toEqual([1, 2, 0]);
  });
});
