// STORY-028: checked values Home cannot draw (no date on the report, no plain number, not a numeric core test) are never silent: Home does not say nothing was read, and counts the High and Low ones.
// Synthetic values only.
import { describe, expect, it } from 'vitest';
import { createSummaryController } from '../src/insights/summary-state.ts';
import { buildSummary, type ChartValue } from '../src/insights/summary.ts';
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
