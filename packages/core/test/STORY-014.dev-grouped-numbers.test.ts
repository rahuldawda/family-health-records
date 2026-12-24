// STORY-014, STORY-025, STORY-026, STORY-028: a result printed with digit separators ("1,50,000", "150,000") is judged against the report's range like any other number, by the report parser's own number
// rule, from the parsed line to every place that shows it. A result that cannot be read while the report prints a range is "Can't tell", not "No range on report". Synthetic lines only.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractValues } from '../src/extraction/extract.ts';
import { valueRows } from '../src/extraction/values.ts';
import { outOfRange, parseValueRow } from '../src/insights/index.ts';
import { printedNumber, printedStatus, printedValue } from '../src/insights/printed-status.ts';
import { listReportValues } from '../src/insights/report-value-list.ts';
import { buildSeries, type ChartRow } from '../src/insights/series.ts';
import { buildSummary, type ChartValue } from '../src/insights/summary.ts';
import { cells, pageOf, type Row } from './helpers/page.ts';
import { config, val } from './helpers/summary-rows.ts';

const opts = { keyMarkers: config.keyMarkers, caps: config.caps };
/** One printed line as the app stores it, then confirmed. */
function stored(row: Row) {
  const { rows } = valueRows(extractValues([pageOf([row])]), { documentId: 'd1', profileId: 'p1', takenOn: '2026-06-14' });
  expect(rows).toHaveLength(1);
  return { ...rows[0]!, id: 'v1', verification_status: 'confirmed' as const, source_deleted: false };
}
/** What Home, Trends and the chart, the report count and "Values to check" each say of that stored row. */
function everywhere(r: ReturnType<typeof stored>) {
  const chart = r as unknown as ChartRow;
  const s = buildSeries([chart])[0];
  const home = buildSummary([r as unknown as ChartValue], opts);
  const card = [...home.outAll, ...home.latestAll][0];
  return {
    home: card?.status ?? 'missing', homeText: card?.valueText ?? 'missing',
    trend: s?.signed?.[0]?.status ?? s?.points[0]?.status ?? 'missing', signed: (s?.signed?.length ?? 0) > 0,
    report: outOfRange(parseValueRow(r)!),
    check: listReportValues([{ id: r.id, status: r.verification_status, markerCode: r.marker_code, rawText: r.raw_text, valueOriginal: r.value_original, unitOriginal: r.unit_original, unitNormalised: r.unit_normalised, refLow: r.ref_low, refHigh: r.ref_high, refRangeText: r.ref_range_text, flag: r.flag, pageNo: 1, bbox: r.bbox } as never])[0]!.state,
  };
}

describe('STORY-014 a grouped number is judged, from the parsed line to every screen', () => {
  it.each([
    ['platelets, Indian grouping, below', cells('Platelet Count', '90,000', '/cumm', '1,50,000 - 4,10,000'), 'low', 150000],
    ['platelets, Indian grouping, above', cells('Platelet Count', '5,20,000', '/cumm', '1,50,000 - 4,10,000'), 'high', 150000],
    ['platelets, western grouping, in range', cells('Platelet Count', '150,000', '/cumm', '150,000 - 410,000'), 'in_range', 150000],
    ['white cells, grouped, above', cells('Total Leucocyte Count', '12,400', '/cumm', '4,000 - 11,000'), 'high', 4000],
    ['white cells, grouped with decimals, below', cells('Total Leucocyte Count', '3,900.5', '/cumm', '4,000 - 11,000'), 'low', 4000],
  ])('STORY-014 %s', (_n, line, status, low) => {
    const r = stored(line);
    expect([r.ref_low, r.flag]).toEqual([low, null]); // the parser already reads grouped limits, and prints no flag of its own
    const out = status === 'in_range' ? null : status;
    // Home shows what is out of range and the key tests: platelets and white cells in range have no card, printed with separators or without
    const home = out === null ? 'missing' : status;
    expect(everywhere(r)).toEqual({ home, homeText: expect.any(String), trend: status, signed: false, report: out, check: status });
  });

  it('STORY-026 "> 1,000" is a signed result: listed, never drawn as the point 1000', () => {
    const r = stored(cells('Total Cholesterol', '> 1,000', 'mg/dL', '< 200'));
    expect(r.value_original).toBe('> 1,000');
    expect(everywhere(r)).toMatchObject({ home: 'high', trend: 'high', signed: true, report: 'high', check: 'high' });
  });

  it('STORY-025 a grouped result on a card keeps the text as printed', () => {
    const r = stored(cells('Total Leucocyte Count', '12,400', '/cumm', '4,000 - 11,000'));
    expect(everywhere(r).homeText).toMatch(/^12(,400| ?\.4)/);
  });

  it('STORY-028 the change since the last result is worked out from grouped numbers', () => {
    const at = (value: string, id: string, date: string) => ({ ...stored(cells('Platelet Count', value, '/cumm', '1,50,000 - 4,10,000')), id, taken_on: date }) as unknown as ChartValue;
    const plain = (value: string, id: string, date: string) => ({ ...stored(cells('Platelet Count', value, '/cumm', '150000 - 410000')), id, taken_on: date }) as unknown as ChartValue;
    const card = (rows: ChartValue[]) => { const s = buildSummary(rows, opts); const c = [...s.outAll, ...s.latestAll][0]!; return [c.status, c.unit, c.low, c.high, c.change]; };
    const a = card([at('1,20,000', 'a', '2025-01-10'), at('90,000', 'b', '2026-01-10')]);
    expect(a[4]).not.toBeNull();
    expect(a).toEqual(card([plain('120000', 'a', '2025-01-10'), plain('90000', 'b', '2026-01-10')]));
  });

  it('STORY-014 the printed flag still wins over the range', () => {
    const r = stored(cells('Platelet Count', '90,000', '/cumm', '1,50,000 - 4,10,000', 'H'));
    expect(everywhere(r)).toMatchObject({ home: 'high', trend: 'high', report: 'high', check: 'high' });
  });

  it('STORY-028 Home shows the newer grouped result, not the older plain one', () => {
    const old = { ...val('PLT', '2.5', '2025-01-10', { unit_original: 'lakh/cumm', ref_low: 1.5, ref_high: 4.1 }), id: 'a' };
    const now = { ...stored(cells('Platelet Count', '90,000', '/cumm', '1,50,000 - 4,10,000')), id: 'b', taken_on: '2026-06-14' } as unknown as ChartValue;
    const s = buildSummary([old, now], opts);
    expect([...s.outAll, ...s.latestAll].map((c) => [c.date, c.status])).toEqual([['2026-06-14', 'low']]);
  });
});

describe('STORY-014 the synthetic reports', () => {
  const root = join(import.meta.dirname, '../../../fixtures/reports');
  interface V { marker_code: string; value_text: string; flag: string | null; ref_low: number | null; ref_high: number | null; ref_range_text: string | null; unit: string }
  const grouped = readdirSync(root).filter((d) => existsSync(join(root, d, 'expected.json')))
    .flatMap((d) => (JSON.parse(readFileSync(join(root, d, 'expected.json'), 'utf8')).values as V[] ?? []).map((v) => ({ ...v, fx: d.slice(0, 4) })))
    .filter((v) => /\d,\d/.test(v.value_text));
  it('STORY-014 every value printed with separators has the status its own flag and range give', () => {
    const got = grouped.map((v) => [v.fx, v.marker_code, v.value_text, printedStatus({ flag: v.flag, valueOriginal: v.value_text, refLow: v.ref_low, refHigh: v.ref_high, refText: v.ref_range_text, unit: v.unit })]);
    expect(got).toEqual([['fx35', 'PLT', '1,20,000', 'low'], ['fx35', 'WBC', '8,400', 'in_range']]);
  });
});

describe('STORY-014 only what the report parser reads is a number', () => {
  it.each([['1,50,000', 150000], ['150,000', 150000], ['12,34,567', 1234567], ['1,200.5', 1200.5], [' 90,000 ', 90000], ['142', 142], ['-2', -2]])('STORY-014 "%s" is %d', (text, n) => {
    expect(printedNumber(text)).toBe(n);
  });
  it.each(['1,5', '1,50', '0,200', '1,,000', '1,0000', '-1,000', '1,50,000 /cumm', '1.50.000'])('STORY-014 "%s" stays undecided', (text) => {
    expect(printedNumber(text)).toBeNull();
    expect(printedStatus({ flag: null, valueOriginal: text, refLow: 1, refHigh: 2 })).toBe('unclear');
  });
  it('STORY-026 a sign and a grouped number', () => {
    expect(printedValue('> 1,000')).toEqual({ value: 1000, bound: '>' });
    expect(printedValue('≤1,50,000')).toEqual({ value: 150000, bound: '<=' });
  });
});

describe("STORY-014 a result that cannot be read while a range is printed is \"Can't tell\"", () => {
  const judge = (valueOriginal: string | null, o: { flag?: string | null; refLow?: number | null; refHigh?: number | null; refText?: string | null } = {}) =>
    printedStatus({ flag: null, valueOriginal, refLow: null, refHigh: null, ...o });
  it('STORY-014 with a range of numbers or of words', () => {
    expect(judge('trace', { refLow: 1, refHigh: 2 })).toBe('unclear');
    expect(judge('Positive', { refText: 'Negative' })).toBe('unclear');
  });
  it('STORY-014 with no range it stays "No range on report"; with no result at all too; a flag wins', () => {
    expect(judge('trace')).toBe('no_range');
    expect(judge('trace', { refText: '  ' })).toBe('no_range');
    expect(judge(null, { refLow: 1, refHigh: 2 })).toBe('no_range');
    expect(judge('  ', { refLow: 1, refHigh: 2 })).toBe('no_range');
    expect(judge('trace', { flag: 'L', refLow: 1, refHigh: 2 })).toBe('low');
  });
});
