// STORY-114 AC1 (a report's list) and OD-037 (a result with a sign), web. Who gets the button, and the real save, are in e2e/web/STORY-114.dev-report-signed.spec.ts. Made-up values.
import { renderToString } from 'react-dom/server';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { buildSeries, listReportValues, startFields, type ChartRow, type CorrectionState, type CorrectionStore, type CorrectionValue, type ReviewValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { ReportValues, type ReportValuesProps } from '../src/reports/ReportValues.tsx';
import { TrendChart } from '../src/trends/TrendChart.tsx';
import { EditStep, ValueStep, WhyStep } from '../src/corrections/ValueSheet.tsx';

const noop = () => {};
const html = (node: ReactNode) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{node}</I18nextProvider>).replace(/<!-- -->/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const review = (o: Partial<ReviewValue> = {}): ReviewValue => ({ id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'LDL', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: 100, flag: null, origin: 'parser', status: 'confirmed', ...o });
const values = listReportValues([review(), review({ id: 'v-2', status: 'pending', markerCode: 'HDL_C' }), review({ id: 'v-3', markerCode: 'CHOL_TOTAL', valueOriginal: '< 5', valueNormalised: null, unitNormalised: null })]);
const list = (o: Partial<ReportValuesProps> = {}) => html(<ReportValues status="ready" values={values} date="14 Jun 2026" inTrash={false} online calm={false} onSee={noop} onRetry={noop} corrected={new Set<string>()} onCorrect={noop} {...o} />);

describe('STORY-114 AC1 "Correct" on a value in a report\'s list (web)', () => {
  it('STORY-114 each checked value has it under "See on report", named with the test, value and date; a waiting one has none', () => {
    const out = list();
    expect(out).toContain('aria-label="Correct LDL cholesterol, 142 mg/dL, 14 Jun 2026"');
    expect(out.indexOf('report-value-see-v-1')).toBeLessThan(out.indexOf('report-value-change-v-1'));
    expect(out).toContain('report-value-change-v-3');
    expect(out).not.toContain('report-value-change-v-2');
  });
  it('STORY-114 a signed value is said in words', () => {
    expect(list()).toMatch(/aria-label="Correct [^"]*, under 5 mg\/dL, 14 Jun 2026"/);
  });
  it('STORY-114 a report with no date: the name leaves the date out', () => {
    expect(list({ date: null })).toContain('aria-label="Correct LDL cholesterol, 142 mg/dL"');
  });
  it('STORY-114 AC8 without the right to correct there is no button', () => {
    expect(list({ onCorrect: undefined })).not.toContain('report-value-change-');
  });
  it('STORY-114 STORY-015 offline it is off, and the row says "Needs a connection" once, which the button points to', () => {
    const out = list({ online: false, values: values.slice(0, 1) });
    expect(out.match(/Needs a connection/g)).toHaveLength(1);
    expect(out).toMatch(/aria-disabled="true" id="report-value-offline-v-1">Needs a connection<\/button>/);
    expect(out).toMatch(/data-testid="report-value-change-v-1" aria-disabled="true" aria-describedby="report-value-offline-v-1"/);
  });
  it('STORY-015 offline with the report in Trash there is no "See on report": the reason stands under "Correct"', () => {
    const out = list({ online: false, inTrash: true, values: values.slice(0, 1) });
    expect(out.match(/Needs a connection/g)).toHaveLength(1);
    expect(out).toMatch(/<span class="note report-correct-offline" id="report-value-offline-v-1">Needs a connection/);
  });
  it('STORY-114 AC6 a corrected value has the chip', () => {
    expect(list({ corrected: new Set(['v-1']) })).toContain('report-value-status-v-1-chip-corrected');
    expect(list()).not.toContain('chip-corrected');
  });
  it('STORY-114 AC11 the report is deleted: "Source deleted", and the value can still be corrected', () => {
    const out = list({ inTrash: true });
    expect(out).toContain('report-value-deleted-v-1');
    expect(out).toContain('report-value-change-v-1');
  });
});

const row: ChartRow = { id: 's-1', profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: null, unit_normalised: null, value_original: '< 5', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: null, taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false };

describe('STORY-114 a signed result on the chart\'s list (web)', () => {
  it('STORY-114 its row has "Correct", and "Corrected" is in its sentence', () => {
    const out = html(<TrendChart n={1} personName={null} series={buildSeries([row])} names={{ LDL_C: 'LDL cholesterol' }} valueTexts={{}} unitWords={{ 'mg/dL': 'milligrams per decilitre' }} selected="LDL_C" view="table" scale="standard" width={360} onSelect={noop} onOpen={noop} onToggleView={noop} corrected={new Set(['s-1'])} onCorrect={noop} correctLabel={() => 'Correct it'} />);
    expect(out).toContain('trend-row-change-s-1');
    expect(out).toMatch(/aria-label="14 Jun 2026, under 5 [^"]*, corrected"/);
  });
});

const value = (o: Partial<CorrectionValue> = {}): CorrectionValue => ({ ...review({ valueOriginal: '<5', valueNormalised: null, unitNormalised: null }), version: 1, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14', ...o });
const state = (v: CorrectionValue, o: Partial<CorrectionState> = {}): CorrectionState => ({ status: 'ready', value: v, step: 'edit', fields: startFields({ markerCode: v.markerCode, value: v.valueOriginal!, unit: v.unitOriginal! }), signs: ['', '<', '>'], fieldIssue: null, reasonCode: null, reasonText: '', reasonIssue: null, saving: false, problem: null, done: false, saved: 0, focusSeq: 0, ...o });
const step = (Step: unknown, v = value(), o: Partial<CorrectionState> = {}) => { const S = Step as typeof EditStep; return html(<S state={state(v, o)} store={{} as CorrectionStore} value={v} online calm={false} personName="Asha" picture={null} {...{ corrected: false }} />); };

describe('STORY-114 correcting a signed result (web)', () => {
  it('STORY-114 the sign is chosen between the number and the unit; the field holds the number only', () => {
    const out = step(EditStep);
    expect(out).toMatch(/data-testid="correct-field"[^>]*value="5"/);
    expect(out.indexOf('correct-field"')).toBeLessThan(out.indexOf('correct-sign"'));
    expect(out.indexOf('correct-sign"')).toBeLessThan(out.indexOf('correct-unit"'));
    expect(out).toContain('Sign before the number');
    expect(out).toMatch(/<option[^>]*data-testid="correct-sign-none"[^>]*>No sign</);
    expect(out).toMatch(/<option[^>]*data-testid="correct-sign-lt"[^>]*selected=""[^>]*>Less than \(<\)</);
    expect(out).toContain('More than (>)');
    expect(out).not.toContain('correct-sign-lte');
  });
  it('STORY-114 "or equal" is there only when it is one of the signs to choose from', () => {
    expect(step(EditStep, value({ valueOriginal: '≤ 5' }), { signs: ['', '<', '<=', '>'] })).toContain('Less than or equal to (≤)');
  });
  it('STORY-114 "The app has" shows it as printed and a screen reader hears it in words', () => {
    const out = step(EditStep);
    expect(out).toMatch(/aria-hidden="true">The app has: <5 mg\/dL</);
    expect(out).toContain('The app has: under 5 mg/dL');
  });
  it('STORY-114 a sign typed in the number field is named, not moved', () => {
    expect(step(EditStep, value(), { fieldIssue: 'numberOnly' })).toContain('Enter only the number. Choose the sign below.');
  });
  it('STORY-114 the value page says "Not on the chart"', () => {
    expect(step(ValueStep)).toMatch(/data-testid="value-nochart"[^>]*>Not on the chart</);
  });
  it('STORY-114 "Why?" says from what to what, as printed', () => {
    const out = step(WhyStep, value(), { fields: { markerCode: 'LDL_C', value: '8', unit: 'mg/dL' } });
    expect(out).toContain('From <5 mg/dL to 8 mg/dL');
    expect(out).toContain('From under 5 mg/dL to 8 mg/dL');
  });
});

describe('STORY-114 a number printed with commas (web)', () => {
  it.each([['> 1,000', '1,000', 'gt'], ['1,50,000', '1,50,000', 'none']])('STORY-114 "%s" opens with the sign chosen and the number alone in the field', (printed, number, sign) => {
    const out = step(EditStep, value({ valueOriginal: printed }));
    expect(out).toMatch(new RegExp(`data-testid="correct-field"[^>]*value="${number}"`));
    expect(out).toMatch(new RegExp(`data-testid="correct-sign-${sign}"[^>]*selected=""`));
  });
});

describe('STORY-114 a result in words beside a printed reference, on the Correct screen (design section 125, web)', () => {
  it('STORY-114 "Nil" with "Nil" shows no status chip and says none', () => {
    const v = value({ valueOriginal: 'Nil', unitOriginal: null, refRangeText: 'Nil', refLow: null, refHigh: null, flag: null, markerCode: null });
    const out = html(<ValueStep state={state(v, { step: 'value' })} store={{} as CorrectionStore} value={v} online calm={false} personName="Asha" corrected={false} picture={null} />);
    expect(out).toContain('Nil');
    expect(out).not.toContain('value-status');
    expect(out).not.toMatch(/No range on report|In range|>High<|>Low<|Can.t tell/);
  });
});

describe('STORY-114 correcting a result in words to another (web)', () => {
  const nil = (o: Partial<CorrectionValue> = {}) => value({ valueOriginal: 'Nil', unitOriginal: null, refRangeText: 'Nil', refLow: null, refHigh: null, markerCode: 'URINE_PROTEIN', ...o });
  it('STORY-114 the field holds the word, with a keyboard for letters; no sign, and no unit where none is printed', () => {
    const out = step(EditStep, nil());
    expect(out).toMatch(/data-testid="correct-field"[^>]*value="Nil"/);
    expect(out).toMatch(/inputMode="text"[^>]*value="Nil"|inputmode="text"[^>]*value="Nil"/i);
    expect(out).not.toContain('correct-sign');
    expect(out).not.toContain('correct-unit');
  });
  it('STORY-114 a printed unit can still be changed', () => {
    expect(step(EditStep, nil({ markerCode: 'URINE_PUS_CELLS', valueOriginal: '2-4', unitOriginal: '/HPF' }))).toContain('data-testid="correct-unit"');
  });
  it('STORY-114 what is not read as a result in words is named as that, not as a number', () => {
    const out = step(EditStep, nil(), { fieldIssue: 'word' });
    expect(out).toContain('Enter the result as your paper prints it, a number or a word such as Nil or Trace.');
    expect(out).not.toContain('Enter a number');
    expect(out).toMatch(/data-testid="correct-field"[^>]*aria-invalid="true"/);
  });
  it('STORY-114 "Why?" says from which word to which', () => {
    const out = step(WhyStep, nil(), { fields: { markerCode: 'URINE_PROTEIN', value: 'Trace', unit: null } });
    expect(out).toContain('From Nil to Trace');
  });
});

describe('STORY-114 between a word and a number (web)', () => {
  const nil = (o: Partial<CorrectionValue> = {}) => value({ valueOriginal: 'Nil', unitOriginal: null, refRangeText: 'Nil', refLow: null, refHigh: null, markerCode: 'URINE_PROTEIN', ...o });
  it('STORY-114 "Nil" with a number typed shows the sign and unit of the number form', () => {
    const out = step(EditStep, nil(), { fields: { markerCode: 'URINE_PROTEIN', value: '0.5', unit: null } });
    expect(out).toContain('correct-sign');
    expect(out).toContain('data-testid="correct-unit"');
    expect(out).toContain('Choose');
  });
  it('STORY-114 a stored number opens the number pad, with the button under the error and above the sign', () => {
    const out = step(EditStep, nil({ valueOriginal: '12', unitOriginal: 'mg/dL' }), { fieldIssue: 'number' });
    expect(out).toMatch(/inputmode="decimal"/i);
    expect(out).toContain('Type a word instead, such as Nil');
    expect(out.indexOf('correct-field-error"')).toBeLessThan(out.indexOf('correct-word"'));
    expect(out.indexOf('correct-word"')).toBeLessThan(out.indexOf('correct-sign"'));
  });
  it('STORY-114 a stored word opens letters and has no such button', () => {
    const out = step(EditStep, nil());
    expect(out).toMatch(/inputmode="text"/i);
    expect(out).not.toContain('correct-word');
  });
  it('STORY-114 a number with a word typed shows the word form', () => {
    const n = nil({ valueOriginal: '0', unitOriginal: 'mg/dL' });
    const out = step(EditStep, n, { fields: { markerCode: 'URINE_PROTEIN', value: 'Nil', unit: 'mg/dL' } });
    expect(out).not.toContain('correct-sign');
    expect(out).toContain('data-testid="correct-unit"');
  });
  it('STORY-114 "Why?" for a signed number to a word puts no sign before it', () => {
    const out = step(WhyStep, nil({ valueOriginal: '<5', unitOriginal: 'mg/dL' }), { fields: { markerCode: 'URINE_PROTEIN', value: 'Trace', unit: 'mg/dL', sign: '<' } });
    expect(out).toContain('to Trace mg/dL');
  });
  it('STORY-114 a result with no unit leaves no space before the full stop', () => {
    const out = step(WhyStep, nil(), { fields: { markerCode: 'URINE_PROTEIN', value: 'Trace', unit: null } });
    expect(out).toContain('Nil. ');
    expect(out).not.toContain('Nil .');
  });
  it('STORY-114 the chips of a row in "Show as list" stand in one spaced group', () => {
    const out = html(<TrendChart n={1} personName={null} series={buildSeries([row])} names={{ LDL_C: 'LDL cholesterol' }} valueTexts={{}} unitWords={{}} selected="LDL_C" view="table" scale="standard" width={360} onSelect={noop} onOpen={noop} onToggleView={noop} />);
    expect(out).toContain('class="trend-statuses"');
  });
});

describe('STORY-114 the two buttons of a row in "Show as list" (CORRECTIONS section 1, web)', () => {
  it('STORY-114 "See on report" is outlined, as "Correct" under it', () => {
    const out = html(<TrendChart n={1} personName={null} series={buildSeries([row])} names={{ LDL_C: 'LDL cholesterol' }} valueTexts={{}} unitWords={{}} selected="LDL_C" view="table" scale="standard" width={360} onSelect={noop} onOpen={noop} onToggleView={noop} onSee={noop} onCorrect={noop} correctLabel={() => 'Correct it'} />);
    expect(out).toMatch(/class="btn btn-outlined trend-see" data-testid="trend-row-see-s-1"/);
  });
});

describe('STORY-014 "Part of the row is hidden" on the Correct screen (design section 147, web)', () => {
  it('STORY-014 on the first step it stands under the value block, above "Correct this value"', () => {
    const v = value();
    const out = html(<ValueStep state={state(v, { step: 'value' })} store={{} as CorrectionStore} value={v} online calm={false} personName="Asha" corrected={false} picture={null} rowHidden />);
    expect(out.indexOf('review-crop-hidden')).toBeGreaterThan(out.indexOf('data-testid="value-read"'));
    expect(out.indexOf('review-crop-hidden')).toBeLessThan(out.indexOf('value-correct'));
  });
});
