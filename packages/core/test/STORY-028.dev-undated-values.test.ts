// STORY-028: checked values Home cannot draw (no date on the report, no plain number, not a numeric core test) are never silent: Home does not say nothing was read, and counts the High and Low ones.
// Synthetic values only.
import { describe, expect, it } from 'vitest';
import { createSummaryController } from '../src/insights/summary-state.ts';
import { buildSummary, trendsEmptyKind, type ChartValue } from '../src/insights/summary.ts';
import { config, high, val } from './helpers/summary-rows.ts';

const opts = { keyMarkers: config.keyMarkers, caps: config.caps };
const undatedHigh = () => ({ ...high('LDL_C', '190', '2026-01-01'), taken_on: null });
const undatedFine = () => ({ ...val('LDL_C', '90', '2026-01-01', { flag: null, ref_high: 100 }), taken_on: null });
async function viewOf(rows: ChartValue[], pending = 0) {
  const c = createSummaryController(async () => ({ ok: true, rows, pending, reports: 1 }), opts);
  c.show('p1');
  for (let i = 0; i < 5; i++) await Promise.resolve();
  return c.state().view;
}

describe('STORY-028 checked values that cannot be drawn', () => {
  it('STORY-028 counts every High or Low checked value Home cannot draw, whatever the reason; in range, waiting and rejected ones are not counted', () => {
    const rows = [
      undatedHigh(),
      { ...undatedHigh(), flag: null, value_original: '20', ref_low: 40, ref_high: null, ref_range_text: '> 40' }, // Low by the printed range, no mark
      { ...high('LDL_C', '190', '2026-01-01'), value_original: 'Positive', value_normalised: null, unit_normalised: null }, // no plain number
      { ...high('LDL_C', '190', '2026-01-01'), marker_code: null }, // not a known test
      undatedFine(),
      { ...undatedHigh(), verification_status: 'pending' as const },
      { ...undatedHigh(), verification_status: 'rejected' as const },
    ];
    const s = buildSummary(rows, opts);
    expect(s.notShownFlagged).toBe(4);
    expect(s.checked).toBe(5);
    expect(s.hasKeyValues).toBe(false);
  });
  it('STORY-028 a drawn value is never counted as not shown', () => {
    expect(buildSummary([high('LDL_C', '190', '2026-01-01')], opts).notShownFlagged).toBe(0);
  });
  it('STORY-028 all checked, none drawn: "not shown", never "nothing was read"', async () => {
    expect(await viewOf([undatedHigh()])).toEqual({ kind: 'not_shown', flagged: 1 });
    expect(await viewOf([undatedFine()])).toEqual({ kind: 'not_shown', flagged: 0 });
  });
  it('STORY-028 some still waiting: the waiting view, with the High or Low count', async () => {
    expect(await viewOf([undatedHigh()], 2)).toEqual({ kind: 'waiting', count: 2, flagged: 1 });
    expect(await viewOf([undatedFine()], 2)).toEqual({ kind: 'waiting', count: 2 });
  });
  it('STORY-028 nothing checked: the states as before', async () => {
    expect(await viewOf([])).toEqual({ kind: 'empty_read' });
    expect(await viewOf([], 2)).toEqual({ kind: 'waiting', count: 2 });
  });
});

describe('STORY-028 what counts as not shown', () => {
  // MCHC is a numeric test outside the core list: dated, in Trends, and never a Home card
  const mchc = (text: string, date: string | null, flag: string | null) => ({ ...val('MCHC', text, date ?? '2026-01-01', { unit: 'g/dL', flag, ref_low: 32, ref_high: 36, ref_range_text: '32 - 36' }), taken_on: date });
  it('STORY-028 an old Low of a test whose newest value is normal says nothing', async () => {
    const rows = [mchc('30', '2019-01-01', 'L'), mchc('31', '2023-01-01', 'L'), mchc('34', '2026-01-01', null)];
    expect(buildSummary(rows, opts).notShownFlagged).toBe(0);
    expect(await viewOf(rows)).toEqual({ kind: 'not_shown', flagged: 0 });
  });
  it('STORY-028 a test whose newest value is Low counts once, whatever the older ones were', () => {
    expect(buildSummary([mchc('30', '2019-01-01', 'L'), mchc('34', '2023-01-01', null), mchc('29', '2026-01-01', 'L')], opts).notShownFlagged).toBe(1);
  });
  it('STORY-028 undated values cannot be ordered: each High or Low one counts', () => {
    expect(buildSummary([mchc('30', null, 'L'), mchc('31', null, 'L'), mchc('34', '2026-01-01', null)], opts).notShownFlagged).toBe(2);
  });
  it('STORY-028 a value whose report was deleted makes neither sentence: the page says what is true of the reports that are left', async () => {
    const gone = [{ ...undatedHigh(), source_deleted: true }, { ...undatedFine(), source_deleted: true }];
    expect(buildSummary(gone, opts).notShownFlagged).toBe(0);
    expect(await viewOf(gone)).toEqual({ kind: 'empty_read' });
    expect(await viewOf(gone, 2)).toEqual({ kind: 'waiting', count: 2 });
    expect(await viewOf([...gone, undatedFine()])).toEqual({ kind: 'not_shown', flagged: 0 });
  });
  it('STORY-028 the empty Trends tab: values it cannot draw, else whether there are reports', () => {
    expect(trendsEmptyKind([undatedFine()], 1)).toBe('not_shown');
    expect(trendsEmptyKind([{ ...undatedHigh(), source_deleted: true }], 1)).toBe('read');
    expect(trendsEmptyKind([{ ...undatedHigh(), source_deleted: true }], 0)).toBe('none');
    expect(trendsEmptyKind([{ ...undatedHigh(), source_deleted: true }, undatedFine()], 1)).toBe('not_shown');
    expect(trendsEmptyKind([], 1)).toBe('read');
    expect(trendsEmptyKind([], 0)).toBe('none');
  });
});
