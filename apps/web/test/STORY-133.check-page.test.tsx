// STORY-133 AC34: the page that checks a report says a hint once above the rows that share it; a screen reader has it at every row. Made-up values.
import { describe, expect, it } from 'vitest';
import { rowsOfReport, type CheckAllState, type CheckAllStore, type ReviewValue } from '@fhr/core';
import { CheckPage } from '../src/review/check/CheckPage.tsx';
import { layoutOf } from '../src/review/check/layout.ts';
import { byId, text } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

const val = (id: string, waitReason: string, o: Partial<ReviewValue> = {}): ReviewValue => ({
  id, documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, Number(id.slice(1)) / 100, 0.8, 0.02], rawText: '', markerCode: 'WBC', printedName: 'WBC', printedHeading: null, waitReason, version: 1,
  valueOriginal: '6800', unitOriginal: '/uL', valueNormalised: 6800, unitNormalised: '/uL', refRangeText: '4000 - 10000', refLow: 4000, refHigh: 10000, flag: null, origin: 'parser', status: 'pending', ...o,
});
const nothing = (): void => {};
const draw = (values: ReviewValue[], calm = false): string => {
  const s: CheckAllState = { status: 'ready', values, rows: rowsOfReport(values), forms: new Map(), ticked: new Set(), gone: new Set(), left: values.length, saving: 0, note: null, noteSeq: 0 };
  return render(<CheckPage shown state={s} store={{} as CheckAllStore} pictures={{} as never} documentId="d1" about="Lab report. For Asha." online layout={layoutOf(1440, 900, 16, false, calm)} footer={null}
    onBack={nothing} onFix={nothing} onPage={nothing} onMissing={nothing} onOneByOne={nothing} onReport={nothing} onRetry={nothing} />);
};
const hint = (html: string, id: string) => { const e = byId(html, `check-doubt-${id}`)!; return { said: text(e), seen: e.attrs.class !== 'visually-hidden' }; };

describe('STORY-133 AC34 the page that checks a report says a thing once', () => {
  for (const calm of [false, true]) it(`STORY-133 AC34 ${calm ? 'Calm' : 'Standard'}: three neighbours with one hint show it once, and each of them has it for a screen reader and at its tick`, () => {
    const html = draw([val('v1', 'low_confidence'), val('v2', 'low_confidence'), val('v3', 'low_confidence'), val('v4', 'range_scale'), val('v5', 'low_confidence')], calm);
    expect(hint(html, 'v1').said).toContain('Check every part of these rows.'); expect(hint(html, 'v1').seen).toBe(true);
    for (const id of ['v2', 'v3']) expect(hint(html, id)).toEqual({ said: 'Check every part of this row.', seen: false });
    expect(hint(html, 'v4').said).toContain('Check the range.'); expect(hint(html, 'v4').seen).toBe(true);
    expect(hint(html, 'v5').said).toContain('Check every part of this row.'); expect(hint(html, 'v5').seen).toBe(true);
    for (const id of ['v1', 'v2', 'v3', 'v4', 'v5']) { expect(byId(html, `check-tick-${id}`)!.attrs['aria-describedby']).toBe(`check-doubt-${id}`); expect(byId(html, `check-doubt-${id}`)!.attrs.id).toBe(`check-doubt-${id}`); }
  });
  it('STORY-133 AC34 "Blood or urine?" is said once for neighbours too, and a row without a hint after them stands apart', () => {
    const own = (id: string, printedName: string): ReviewValue => val(id, 'name_unknown', { markerCode: null, printedName, printedSample: null });
    const html = draw([own('v1', 'CALCIUM'), own('v2', 'PHOSPHORUS'), own('v3', 'ZINC - SERUM')]);
    expect(byId(html, 'check-sample-v1')!.attrs.class).toBe('check-doubt'); expect(byId(html, 'check-sample-v2')!.attrs.class).toBe('visually-hidden'); expect(byId(html, 'check-sample-v3')).toBeNull();
    expect(byId(html, 'check-row-v3')!.attrs.class).toContain('check-item--apart');
  });
  it('STORY-133 AC34 one sentence says what to do, and numbers have their commas as elsewhere', () => {
    const html = draw([val('v1', 'not_digital')]);
    expect(text(byId(html, 'check-intro'))).toBe('Tick the rows that match your paper.');
    expect(text(byId(html, 'check-value-v1'))).toBe('6,800 /uL'); expect(text(byId(html, 'check-range-v1'))).toBe('Report range 4,000 to 10,000');
  });
});
