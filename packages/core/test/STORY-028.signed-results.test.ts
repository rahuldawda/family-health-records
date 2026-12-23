// STORY-028 (qa-lead; contract docs/design/contracts/SIGNED-VALUES.md 247b2f73, section 5): Home counts results printed with a sign.
// Names these tests fix (tell the qa-lead before renaming): `SummaryCard.newer` { valueText, unit, date, status } and `Summary.unclear` (how many Home tests have an unclear newest result).
import { describe, expect, it } from 'vitest';
import { buildSummary, type ChartValue } from '../src/insights/summary.ts';
import { cardLabel, rangeLine } from '../src/insights/summary-text.ts';
import { config, val } from './helpers/summary-rows.ts';

const opts = { keyMarkers: config.keyMarkers, caps: config.caps };
const range = { flag: null, ref_low: null, ref_high: 100, ref_range_text: '< 100' };
const num = (id: string, text: string, date: string, o: Partial<ChartValue> = {}): ChartValue => ({ ...val('LDL_C', text, date, range), id, ...o });
const sig = (id: string, text: string, date: string, o: Partial<ChartValue> = {}): ChartValue => num(id, '0', date, { value_original: text, value_normalised: null, unit_normalised: null, ...o });
type Card = ReturnType<typeof buildSummary>['outAll'][number] & { newer?: { valueText: string; unit: string; date: string; status: string } };
const build = (rows: ChartValue[]) => buildSummary(rows, opts) as ReturnType<typeof buildSummary> & { unclear?: number };
const only = (rows: ChartValue[]) => { const s = build(rows); const all = [...s.outAll, ...s.latestAll] as Card[]; expect(all).toHaveLength(1); return { c: all[0]!, out: s.outAll.length === 1, s }; };
const tight = (s: string | undefined) => (s ?? '').replace(/\s/g, '');

describe('STORY-028 which result a card shows, signed results counted', () => {
  it('STORY-028 a judged "<50" ends an older High: the card shows "<50" as printed, In range, with its date and range', () => {
    const { c, out } = only([num('a', '190', '2020-01-10'), sig('b', '<50', '2026-01-10')]);
    expect([tight(c.valueText), c.unit, c.status, c.date, c.high, c.reportedText, c.change, c.noTrend, c.newer]).toEqual(['<50', 'mg/dL', 'in_range', '2026-01-10', 100, null, null, undefined, undefined]);
    expect(out).toBe(false);
    expect(rangeLine(c)).toBe('Report range under 100 mg/dL');
  });
  it('STORY-028 a signed High is "Out of range" and is not counted as "not shown"', () => {
    const { c, out, s } = only([num('a', '90', '2020-01-10'), sig('b', '>100', '2026-01-10')]);
    expect([tight(c.valueText), c.status, out, s.notShownFlagged]).toEqual(['>100', 'high', true, 0]);
  });
  it.each([
    ['an unclear signed result', sig('b', '<150', '2026-06-14'), '<150', 'unclear'],
    ['a signed result with no range', sig('b', '<150', '2026-06-14', { ref_high: null, ref_range_text: null }), '<150', 'no_range'],
    ['a plain number with no range', num('b', '185', '2026-06-14', { ref_high: null, ref_range_text: null }), '185', 'no_range'],
  ])('STORY-028 an older High stays after %s, and the card says the newer result', (_n, newer, text, status) => {
    const { c, out } = only([num('a', '190', '2026-01-10'), newer]);
    expect([c.valueText, c.date, c.status, out]).toEqual(['190', '2026-01-10', 'high', true]);
    expect([tight(c.newer?.valueText), c.newer?.unit, c.newer?.date, c.newer?.status]).toEqual([text, 'mg/dL', '2026-06-14', status]);
  });
  it('STORY-028 an unclear newest result with no High or Low to keep is in "Latest results", range in the printed unit', () => {
    const { c, out } = only([sig('a', '<3', '2026-01-10', { unit_original: 'mmol/L', ref_high: 2.6, ref_range_text: '< 2.6' })]);
    expect([tight(c.valueText), c.unit, c.status, c.high, out]).toEqual(['<3', 'mmol/L', 'unclear', 2.6, false]);
    expect(rangeLine(c)).toBe('Report range under 2.6 mmol/L');
  });
  it.each([['a', 'b'], ['b', 'a']])('STORY-028 one day: a High counts whatever the row ids (%s High, %s In range)', (high, fine) => {
    expect(only([sig(high, '>100', '2026-01-10'), num(fine, '90', '2026-01-10')]).c.status).toBe('high');
    expect(only([num(high, '190', '2026-01-10'), sig(fine, '<50', '2026-01-10')]).c.valueText).toBe('190');
  });
});

describe('STORY-028 change line, first result, counts', () => {
  it('STORY-028 no change line when the shown result or the one before it is signed, and no reaching back', () => {
    expect(only([num('a', '90', '2020-01-10'), sig('b', '<50', '2026-01-10')]).c.change).toBeNull();
    expect(only([num('a', '80', '2020-01-10'), sig('b', '<50', '2023-01-10'), num('c', '90', '2026-01-10')]).c.change).toBeNull();
  });
  it('STORY-028 "First result" only when the test has one result, signed ones counted; a signed-only card links to its page', () => {
    const { c } = only([sig('a', '<50', '2026-01-10')]);
    expect(c.change).toEqual({ kind: 'first' });
    expect(c.noTrend).toBeUndefined();
  });
  it('STORY-028 counts the Home tests whose newest result is unclear', () => {
    const hdl = { ...sig('h', '<60', '2026-01-10', { ref_low: 40, ref_high: null, ref_range_text: '> 40' }), marker_code: 'HDL_C' };
    expect(build([sig('a', '<150', '2026-01-10'), hdl]).unclear).toBe(2);
    expect(build([sig('a', '<50', '2026-01-10')]).unclear).toBe(0);
  });
});

describe('STORY-028 the card read aloud', () => {
  it('STORY-028 the sign is spoken in words and the name ends after the date', () => {
    expect(cardLabel(only([num('a', '90', '2020-01-10'), sig('b', '<50', '2026-06-14')]).c)).toBe('LDL cholesterol under 50 milligrams per decilitre, In range, report range under 100, 14 Jun 2026');
  });
  it('STORY-028 the newer result is part of the name', () => {
    expect(cardLabel(only([num('a', '190', '2026-01-10'), sig('b', '<150', '2026-06-14')]).c)).toContain("newer result under 150 milligrams per decilitre on 14 Jun 2026, Can't tell if High or Low");
  });
});
