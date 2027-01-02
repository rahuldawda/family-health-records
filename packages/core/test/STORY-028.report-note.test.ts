// STORY-028 STORY-094 (clinical review, 2 January 2027): where Home shows another number than the paper, it says the paper's, in writing and for a screen reader. Another spelling of the same unit is no other number. Made-up values only.
import { describe, expect, it } from 'vitest';
import { cardForRow, cardLabel, reportNote, rowContext, type ChartRow } from '../src/insights/index.ts';

const row = (code: string, text: string, unit: string, o: Partial<ChartRow> = {}): ChartRow => ({
  id: 'v', profile_id: 'p', document_id: 'd', page_no: 1, marker_code: code, value_normalised: null, unit_normalised: null, value_original: text, unit_original: unit,
  ref_low: null, ref_high: null, ref_range_text: null, flag: null, taken_on: '2026-12-12', verification_status: 'confirmed', source_deleted: false, ...o,
}) as ChartRow;
const card = (...a: Parameters<typeof row>) => cardForRow(row(...a))!;

describe('STORY-028 STORY-094 the number of the paper beside a converted one', () => {
  it('STORY-028 the number differs: "Report: 5.8 mmol/L", and it is spoken with the unit in words, in the whole label and in what follows a row', () => {
    const c = card('GLU_FASTING', '5.8', 'mmol/L', { value_normalised: 104.5, unit_normalised: 'mg/dL', ref_low: 3.9, ref_high: 5.5, ref_range_text: '3.9 - 5.5' });
    expect(c.unit).toBe('mg/dL'); expect(Number(c.valueText)).toBeGreaterThan(100);
    expect(reportNote(c)).toBe('Report: 5.8 mmol/L');
    for (const said of [cardLabel(c), rowContext(c, c.name)]) expect(said.split('Report: 5.8 millimoles per litre')).toHaveLength(2);
    // right after the number and its status, before the range, which is in the unit shown
    expect(cardLabel(c).indexOf('Report: 5.8')).toBeLessThan(cardLabel(c).indexOf('report range'));
  });
  it.each([['HGB', '11.6', 'gm%'], ['WBC', '6800', '/cumm'], ['WBC', '6,800', '/cumm']])('STORY-028 only the spelling of the unit differs (%s %s %s): nothing is said', (code, text, unit) => {
    const c = card(code, text, unit);
    expect(c.reportedText, 'the card still knows what was printed').not.toBeNull();
    expect(reportNote(c)).toBeNull(); expect(cardLabel(c)).not.toContain('Report:'); expect(rowContext(c, c.name)).not.toContain('Report:');
  });
  it('STORY-028 a count printed in lakhs is another number', () => {
    const c = card('PLT', '2.45', 'lakhs/cumm'); expect(c.valueText.replace(/,/g, '')).toBe('245000'); expect(reportNote(c)).toBe('Report: 2.45 lakhs/cumm');
  });
  it('STORY-028 no conversion, and a result with a sign, which is shown as printed: nothing is said', () => {
    for (const c of [card('GLU_FASTING', '105', 'mg/dL'), card('GLU_FASTING', '<5.8', 'mmol/L')]) { expect(reportNote(c)).toBeNull(); expect(cardLabel(c)).not.toContain('Report:'); }
  });
});
