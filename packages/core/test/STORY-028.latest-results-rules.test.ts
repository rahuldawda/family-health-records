// STORY-028 acceptance (qa-lead; clinical ruling and team lead, 23 Dec 2026). Home is "latest results", but it must not drop a High or Low that nothing has ended:
//   A. an older High or Low stays, with its own date, until a newer CHECKED value of that test is judged (In range, High or Low);
//   B. on the newest judged date any High or Low counts, whatever order the two rows come in.
// Both hold for the cards and for the count of High or Low values Home cannot draw. Synthetic values only.
import { describe, expect, it } from 'vitest';
import { buildSummary, type ChartValue } from '../src/insights/summary.ts';
import { config, val } from './helpers/summary-rows.ts';

const opts = { keyMarkers: config.keyMarkers, caps: config.caps };
const ldl = (id: string, text: string, date: string, o: Partial<ChartValue> = {}) => ({ ...val('LDL_C', text, date, { flag: null, ref_low: null, ref_high: 100, ref_range_text: '< 100' }), id, ...o });
const hdl = (id: string, text: string, date: string, o: Partial<ChartValue> = {}) => ({ ...val('HDL_C', text, date, { flag: null, ref_low: 40, ref_high: null, ref_range_text: '> 40' }), id, ...o });
const mchc = (id: string, text: string, date: string, o: Partial<ChartValue> = {}) => ({ ...val('GLOBULIN', text, date, { unit: 'g/dL', flag: null, ref_low: 32, ref_high: 36, ref_range_text: '32 - 36' }), id, ...o });
const noRange = { ref_low: null, ref_high: null, ref_range_text: null };
const cards = (rows: ChartValue[]) => { const s = buildSummary(rows, opts); return { out: s.outAll.map((c) => `${c.code} ${c.valueText} ${c.date} ${c.status}`), latest: s.latestAll.map((c) => `${c.code} ${c.valueText} ${c.date} ${c.status}`) }; };

describe('STORY-028 A: a High or Low stays until a newer value of that test is judged', () => {
  const oldHigh = () => ldl('a', '190', '2026-01-10');
  it.each([
    ['has no range on its report', ldl('b', '185', '2026-06-10', noRange)],
    ['is still waiting to be checked', ldl('b', '90', '2026-06-10', { verification_status: 'pending' })],
    ['was rejected', ldl('b', '90', '2026-06-10', { verification_status: 'rejected' })],
  ])('STORY-028 the older High stays, with its own date, when the newer value %s', (_why, newer) => {
    expect(cards([oldHigh(), newer])).toEqual({ out: ['LDL_C 190 2026-01-10 high'], latest: [] });
  });
  it('STORY-028 the same for a Low', () => {
    expect(cards([hdl('a', '30', '2026-01-10'), hdl('b', '45', '2026-06-10', noRange)])).toEqual({ out: ['HDL_C 30 2026-01-10 low'], latest: [] });
  });
  it.each(['confirmed', 'auto_accepted'] as const)('STORY-028 a newer %s value judged In range ends it', (status) => {
    expect(cards([oldHigh(), ldl('b', '90', '2026-06-10', { verification_status: status })])).toEqual({ out: [], latest: ['LDL_C 90 2026-06-10 in_range'] });
  });
  it('STORY-028 once ended it does not come back when a value with no range follows', () => {
    expect(cards([oldHigh(), ldl('b', '90', '2026-03-10'), ldl('c', '185', '2026-06-10', noRange)])).toEqual({ out: [], latest: ['LDL_C 185 2026-06-10 no_range'] });
  });
  it('STORY-028 a newer High replaces the older one', () => {
    expect(cards([oldHigh(), ldl('b', '150', '2026-06-10')])).toEqual({ out: ['LDL_C 150 2026-06-10 high'], latest: [] });
  });
  it('STORY-028 the order the rows arrive in does not matter', () => {
    expect(cards([ldl('b', '185', '2026-06-10', noRange), oldHigh()])).toEqual({ out: ['LDL_C 190 2026-01-10 high'], latest: [] });
  });
  it('STORY-028 a value Home cannot draw: an older Low is still counted after a value with no range, and not after one in range', () => {
    expect(buildSummary([mchc('a', '30', '2026-01-10'), mchc('b', '31', '2026-06-10', noRange)], opts).notShownFlagged).toBe(1);
    expect(buildSummary([mchc('a', '30', '2026-01-10'), mchc('b', '34', '2026-06-10')], opts).notShownFlagged).toBe(0);
  });
});

describe('STORY-028 B: on the newest date any High or Low counts', () => {
  it.each([['a', 'b'], ['b', 'a']] as const)('STORY-028 a High and an In range on one day show the High (row ids %s, %s)', (high, fine) => {
    expect(cards([ldl(high, '190', '2026-01-10'), ldl(fine, '90', '2026-01-10')])).toEqual({ out: ['LDL_C 190 2026-01-10 high'], latest: [] });
    expect(cards([ldl(fine, '90', '2026-01-10'), ldl(high, '190', '2026-01-10')])).toEqual({ out: ['LDL_C 190 2026-01-10 high'], latest: [] });
  });
  it.each([['a', 'b'], ['b', 'a']] as const)('STORY-028 the same for a Low (row ids %s, %s)', (low, fine) => {
    expect(cards([hdl(low, '30', '2026-01-10'), hdl(fine, '55', '2026-01-10')])).toEqual({ out: ['HDL_C 30 2026-01-10 low'], latest: [] });
    expect(buildSummary([mchc(low, '30', '2026-01-10'), mchc(fine, '34', '2026-01-10')], opts).notShownFlagged).toBe(1);
  });
  it('STORY-028 it is the newest date only: a High and an In range on an old day are ended by a newer In range', () => {
    expect(cards([ldl('a', '190', '2026-01-10'), ldl('b', '90', '2026-01-10'), ldl('c', '95', '2026-06-10')])).toEqual({ out: [], latest: ['LDL_C 95 2026-06-10 in_range'] });
  });
});
