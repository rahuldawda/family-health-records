// STORY-028 (developer test): a card is marked when Trends can draw none of its test's values, so no card leads to "No results for <test> yet".
import { describe, expect, it } from 'vitest';
import { buildSummary, summaryConfig } from '../src/insights/summary.ts';
import { high } from './helpers/summary-rows.ts';

const cardOfK = (rows: ReturnType<typeof high>[]) => buildSummary(rows, summaryConfig).outAll.find((c) => c.code === 'K')!;
const noNumber = (date: string) => ({ ...high('K', '6.1', date, 'mmol/L'), value_normalised: null, unit_normalised: null });

describe('STORY-028 a card whose value Trends cannot draw', () => {
  it('STORY-028 noTrend is set when no value has a stored number and unit', () => {
    expect(cardOfK([noNumber('2026-02-01')]).noTrend).toBe(true);
  });
  it('STORY-028 it is not set when Trends has something of this test to draw, even an older value', () => {
    expect('noTrend' in cardOfK([high('K', '6.1', '2026-02-01', 'mmol/L')])).toBe(false);
    expect('noTrend' in cardOfK([high('K', '5.9', '2026-01-01', 'mmol/L'), noNumber('2026-02-01')])).toBe(false);
  });
});
