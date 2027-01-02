// STORY-028 AC-1 and STORY-026 (docs/clinical/range-scale-mismatch.md): a printed range that the parser does not read as limits, and no printed H or L, shows no status on Home and
// Trends, as on the report page; the printed words are shown with the existing range strings. Synthetic values only.
import { describe, expect, it } from 'vitest';
import { bandLabel, buildSeries, buildSummary, cardForRow, cardLabel, lineRowOf, newerSentence, pointSentence, rangeLine, rangeLineLayout, summaryConfig, summaryLine, testEntry, unreadRange, type ChartRow } from '../src/insights/index.ts';
import { row, val } from './helpers/summary-rows.ts';

const WORDS = '< 150 / > 499';
const unread = (o: Partial<ChartRow> = {}, text = '182', date = '2026-03-12') => val('LDL_C', text, date, { flag: null, ref_low: null, ref_high: null, ref_range_text: WORDS, ...o });
const mmol = (o: Partial<ChartRow> = {}) => row({ flag: null, value_original: '3.7', unit_original: 'mmol/L', value_normalised: 143.08, ref_low: null, ref_high: null, ref_range_text: 'Desirable < 2.6', ...o });
const summary = (rows: ChartRow[]) => buildSummary(rows, summaryConfig);
const series = (r: ChartRow) => buildSeries([r])[0]!;

describe('STORY-028 STORY-026 the one decision', () => {
  it('STORY-026 printed words that decide nothing are returned; anything else is null', () => {
    expect(unreadRange('no_range', `  ${WORDS} `)).toBe(WORDS);
    for (const s of ['high', 'low', 'in_range', 'unclear'] as const) expect(unreadRange(s, WORDS), s).toBeNull();
    for (const t of [null, undefined, '', '   ']) expect(unreadRange('no_range', t)).toBeNull();
  });
});

describe('STORY-028 Home card with a printed range that decides nothing', () => {
  it('STORY-028 AC-1 the card carries the printed words and says them with the existing range string', () => {
    const c = cardForRow(unread())!;
    expect(c.unread).toEqual({ words: WORDS, converted: false });
    expect(rangeLine(c)).toBe(`Report range ${WORDS}`);
  });
  it('STORY-028 the spoken label says no status and says the words', () => {
    const label = cardLabel(cardForRow(unread())!);
    expect(label).not.toContain('No range on report');
    expect(label).toBe(`LDL cholesterol 182 milligrams per decilitre, report range ${WORDS}, 12 Mar 2026, First result`);
  });
  it('STORY-028 no range line', () => expect(rangeLineLayout(lineRowOf(cardForRow(unread())!)!, 320, 'card')).toBeNull());
  it('STORY-028 the out-of-range list and the latest list hold the same tests as before', () => {
    const s = summary([unread()]);
    expect(s.outAll).toEqual([]);
    expect(s.latestAll.map((c) => c.code)).toEqual(['LDL_C']);
    expect(s.unclear).toBe(0);
  });
  it.each(['H', 'L'])('STORY-028 a printed %s wins', (flag) => {
    const c = cardForRow(unread({ flag }))!;
    expect(c.status).toBe(flag === 'H' ? 'high' : 'low');
    expect(c.unread).toBeUndefined();
  });
  it('STORY-028 control: no range printed at all still says "No range on report"', () => {
    const c = cardForRow(unread({ ref_range_text: null }))!;
    expect(c.unread).toBeUndefined();
    expect(rangeLine(c)).toBeNull();
    expect(cardLabel(c)).toContain('No range on report');
  });
  it('STORY-028 control: a sign stays "Can\'t tell if High or Low"', () => {
    const c = cardForRow(unread({ value_original: '<150' }))!;
    expect(c.status).toBe('unclear');
    expect(c.unread).toBeUndefined();
  });
  it('STORY-028 a converted value says the words are as printed', () => {
    const c = cardForRow(mmol())!;
    expect(c.unread).toEqual({ words: 'Desirable < 2.6', converted: true });
    expect(rangeLine(c)).toBe('Report range Desirable < 2.6 as printed');
    expect(cardLabel(c)).toContain('report range Desirable < 2.6 as printed');
  });
  it('STORY-028 a range in another scale (range_scale: limits dropped, words kept) is the same case', () => {
    const c = cardForRow(row({ marker_code: 'PLT', flag: null, value_original: '2.5', unit_original: 'lakhs/cumm', value_normalised: 250000, unit_normalised: '/uL', ref_low: null, ref_high: null, ref_range_text: '150000 - 410000' }))!;
    expect(c.unread).toMatchObject({ words: '150000 - 410000' });
    expect(cardLabel(c)).not.toContain('No range on report');
  });
  it('STORY-028 a newer result of this kind beside an older High is said with its words, not a status', () => {
    const c = summary([row({ taken_on: '2026-01-01' }), unread({}, '185', '2026-06-14')]).outAll[0]!;
    expect(c.status).toBe('high');
    expect(newerSentence(c)).toBe(`Newer result: 185 mg/dL on 14 Jun 2026, Report range ${WORDS}.`);
    expect(cardLabel(c)).not.toContain('No range on report');
    expect(cardLabel(c)).toContain(`Report range ${WORDS}`);
  });
});

describe('STORY-026 Trends with a printed range that decides nothing', () => {
  it('STORY-026 the point and the list entry carry the words; the drawing is unchanged', () => {
    const s = series(unread());
    expect(s.points[0]).toMatchObject({ unread: { words: WORDS, converted: false }, status: 'no_range', band: null });
    expect(testEntry(s)!.unread).toEqual({ words: WORDS, converted: false });
  });
  it('STORY-026 the point sentence says no status and says the words', () => {
    expect(pointSentence(series(unread()).points[0]!)).toBe(`12 Mar 2026, 182 milligrams per decilitre, report range ${WORDS}`);
    expect(pointSentence(series(mmol()).points[0]!)).toContain('report range Desirable < 2.6 as printed');
  });
  it('STORY-026 the summary line with no status word ends after the value', () => {
    expect(summaryLine({ personName: null, markerName: 'LDL cholesterol', count: 1, latest: '182', unit: 'mg/dL', statusWord: '' })).toBe('LDL cholesterol: 1 result, latest 182 mg/dL');
  });
  it('STORY-026 the band label says the words, not "No range on report"', () => {
    expect(bandLabel({ markerName: 'LDL cholesterol', band: null, unit: 'mg/dL', unread: { words: WORDS, converted: false } })).toBe(`LDL cholesterol: report range ${WORDS}`);
  });
  it('STORY-026 controls: a printed H, or no range at all, leaves the point as before', () => {
    expect(series(unread({ flag: 'H' })).points[0]!.unread).toBeUndefined();
    const none = series(unread({ ref_range_text: null }));
    expect(none.points[0]!.unread).toBeUndefined();
    expect(pointSentence(none.points[0]!)).toContain('No range on report');
  });
});
