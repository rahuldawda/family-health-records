// STORY-026: a value printed with < or > (or ≤, ≥) is judged when, and only when, the answer is certain; else it is "unclear" when a range is printed (SIGNED-VALUES.md). Cases from the clinical specialist. Synthetic values only.
import { describe, expect, it } from 'vitest';
import { outOfRange, parseValueRow } from '../src/insights/index.ts';
import { printedNumber, printedStatus, printedValue } from '../src/insights/printed-status.ts';
import { buildSeries } from '../src/insights/series.ts';
import { buildSummary } from '../src/insights/summary.ts';
import { config, val } from './helpers/summary-rows.ts';

/** The bounds a parser stores for a printed range. */
const RANGES: Record<string, [number | null, number | null]> = { '< 100': [null, 100], 'up to 100': [null, 100], 'Upto 100': [null, 100], '40-60': [40, 60], '> 40': [40, null], '0-5': [0, 5] };
const judge = (value: string, range: string, flag: string | null = null) => printedStatus({ flag, valueOriginal: value, refLow: RANGES[range]![0], refHigh: RANGES[range]![1], refText: range });

describe('STORY-026 values printed with < or >', () => {
  const cases: [string, string, string][] = [
    ['<100', '< 100', 'in_range'], ['<100', 'up to 100', 'in_range'], ['<101', '< 100', 'unclear'], ['<101', 'up to 100', 'unclear'],
    ['<40', '40-60', 'low'], ['<40', '> 40', 'low'], ['<41', '40-60', 'unclear'], ['<41', '> 40', 'unclear'],
    ['>100', '< 100', 'high'], ['>100', 'up to 100', 'high'], ['>99', '< 100', 'unclear'], ['>99', 'up to 100', 'unclear'],
    ['>40', '> 40', 'in_range'], ['>39', '> 40', 'unclear'], ['>40', '40-60', 'unclear'], ['>60', '40-60', 'high'], ['<1', '0-5', 'in_range'],
    ['≤99', '< 100', 'in_range'], ['≤100', '< 100', 'unclear'], ['≥101', 'up to 100', 'high'], ['≥100', 'up to 100', 'unclear'], ['<=99', 'Upto 100', 'in_range'], ['>= 101', '< 100', 'high'],
    ['≤39', '40-60', 'low'], ['≤40', '40-60', 'unclear'], ['≥41', '> 40', 'in_range'], ['≥40', '> 40', 'unclear'],
  ];
  it.each(cases)('STORY-026 %s against %s is %s', (value, range, status) => expect(judge(value, range)).toBe(status));
  it('STORY-026 a value with a very long run of spaces is read in no time, and stays unjudged', () => {
    const start = performance.now();
    expect(printedValue(`<${' '.repeat(200_000)}5 x`)).toBeNull();
    expect(printedValue(`${' '.repeat(200_000)}< 5 `)).toEqual({ value: 5, bound: '<' });
    expect(performance.now() - start).toBeLessThan(1000);
  });
  it('STORY-026 the printed flag wins', () => {
    expect(judge('<50', '< 100', 'H')).toBe('high');
    expect(judge('>500', '< 100', 'L')).toBe('low');
  });
  it('STORY-026 "no lower or upper limit" needs a one-sided printed range: a two-sided one with a bound lost decides nothing', () => {
    expect(printedStatus({ flag: null, valueOriginal: '<50', refLow: null, refHigh: 100, refText: '40 - 100' })).toBe('unclear');
    expect(printedStatus({ flag: null, valueOriginal: '>50', refLow: 40, refHigh: null, refText: '40 - 100' })).toBe('unclear');
    expect(printedStatus({ flag: null, valueOriginal: '<50', refLow: null, refHigh: 100, refText: null })).toBe('unclear'); // the stored bound is a printed range
    expect(printedStatus({ flag: null, valueOriginal: '<50', refLow: null, refHigh: null, refText: null })).toBe('no_range');
  });
  it('STORY-026 a value with another unit or words in it decides nothing; printedNumber stays a plain number only', () => {
    for (const text of ['<5 %', '< 5 mg', '<<5', '<', 'approx 5']) expect(judge(text, '< 100'), text).toBe('unclear'); // printed against a range: "Can't tell", never High, Low or In range
    expect(printedNumber('<50')).toBeNull();
  });
  it('STORY-026 the report list counts them by the same rule', () => {
    const row = (value_original: string) => parseValueRow({ document_id: 'd', verification_status: 'confirmed', flag: null, value_original, ref_low: null, ref_high: 100, ref_range_text: '< 100' })!;
    expect(outOfRange(row('>100'))).toBe('high');
    expect(outOfRange(row('<50'))).toBeNull();
  });
  it('STORY-026 the series says the same, and draws no point for it', () => {
    const s = buildSeries([{ ...val('LDL_C', '100', '2026-01-01', { flag: null }), value_original: '>100' }])[0]!;
    expect(s.points).toEqual([]);
    expect(s.signed![0]!.status).toBe('high');
  });
});

describe('STORY-028 Home: a judged < or > value ends an older High', () => {
  const opts = { keyMarkers: config.keyMarkers, caps: config.caps };
  const old = () => val('LDL_C', '190', '2026-01-10', { flag: null, ref_low: null, ref_high: 100, ref_range_text: '< 100' });
  const later = (text: string, date = '2026-06-10') => ({ ...val('LDL_C', '0', date, { flag: null, ref_low: null, ref_high: 100, ref_range_text: '< 100' }), value_original: text, value_normalised: null, unit_normalised: null });
  it('STORY-028 a newer "<50" against "< 100" is In range: the older High leaves Home and "<50" is shown', () => {
    const s = buildSummary([old(), later('<50')], opts);
    expect(s.outAll).toEqual([]);
    expect(s.latestAll.map((c) => [c.valueText, c.status])).toEqual([['<50', 'in_range']]);
    expect(s.notShownFlagged).toBe(0);
  });
  it('STORY-028 a newer ">100" is High: it takes the older card\'s place', () => {
    const s = buildSummary([old(), later('>100')], opts);
    expect(s.outAll.map((c) => [c.valueText, c.date])).toEqual([['>100', '2026-06-10']]);
    expect(s.notShownFlagged).toBe(0);
  });
  it('STORY-028 a newer "<101" cannot be judged: the older High stays', () => {
    expect(buildSummary([old(), later('<101')], opts).outAll.map((c) => c.date)).toEqual(['2026-01-10']);
  });
});
