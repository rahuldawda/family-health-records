// STORY-127, web: the form of a row that is not in the list of tests or was not read. Made-up values.
import { describe, expect, it } from 'vitest';
import type { ReviewState, ReviewValue } from '@fhr/core';
import { UnreadableRow } from '../src/review/UnreadableRow.tsx';
import { PaperFields } from '../src/review/PaperFields.tsx';
import { testName } from '../src/review/words.ts';
import { testOf } from '../src/corrections/words.ts';
import { render } from './helpers/render.tsx';

const val = (o: Partial<ReviewValue> = {}): ReviewValue => ({
  id: 'v1', documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: null, rawText: 'MAGNESIUM 2.1 mg/dL 1.8 - 2.6', markerCode: null, printedName: 'MAGNESIUM', printedHeading: 'Magnesium - Urine', printedSample: 'urine', waitReason: 'name_unknown', version: 3,
  valueOriginal: '2.1', unitOriginal: 'mg/dL', valueNormalised: null, unitNormalised: null, refRangeText: '1.8 - 2.6', refLow: 1.8, refHigh: 2.6, flag: null, origin: 'parser', status: 'pending', ...o,
});
const state = { problem: null, saving: false, snackbar: null, focusSeq: 0, focus: 'title', progress: null, lastFailed: false } as unknown as ReviewState;
const draw = (v: ReviewValue): string => render(<UnreadableRow {...({ state, store: {}, pictures: {}, value: v, docDate: null, personName: 'Asha', forName: 'Asha', canAnswer: true, online: true, wide: false, calm: false, footer: null, onBack: () => {} } as unknown as Parameters<typeof UnreadableRow>[0])} />);
const field = (html: string, id: string): string => new RegExp(`<input[^>]*data-testid="${id}"[^>]*>`).exec(html)?.[0] ?? '';

describe('STORY-127 a row whose test is not in the list', () => {
  it('STORY-127 asks "Which test is this?" with everything filled in from the paper, on "Keep the name on the paper"', () => {
    const html = draw(val());
    expect(html).toContain('>Which test is this?</h1>'); expect(html).not.toContain('Unreadable row');
    expect(field(html, 'unreadable-name')).toContain('value="MAGNESIUM, urine"');
    expect(field(html, 'unreadable-value')).toContain('value="2.1"');
    expect(field(html, 'unreadable-unit')).toContain('value="mg/dL"');
    expect(field(html, 'unreadable-range')).toContain('value="1.8 - 2.6"');
    expect(field(html, 'unreadable-keep')).toContain('checked'); expect(field(html, 'unreadable-choose')).not.toContain('checked');
    expect(html).toContain('Filled in from your paper.'); expect(html).toContain('It gets its own chart.');
  });
  it('STORY-127 the sample is asked for under the name when the paper does not say it', () => {
    expect(draw(val())).not.toContain('unreadable-sample');
    for (const printedSample of ['unclear', null]) expect(draw(val({ printedSample }))).toMatch(/data-testid="unreadable-sample">Blood or urine\?/);
  });
  it('STORY-127 with no number it asks for the number; with nothing read it says so', () => {
    expect(draw(val({ valueOriginal: null }))).toContain('>What is the number?</h1>');
    expect(draw(val({ valueOriginal: null, printedName: null }))).toContain('>We could not read this row</h1>');
  });
  it('STORY-127 what is wrong is said at its field', () => {
    const html = render(<PaperFields askSample={false} id="f" title="x" personName="Asha" set={() => {}} issues={{ name: 'missing', value: 'missing' }} form={{ use: 'own', name: '', markerCode: null, value: '', unit: '', range: '' }} />);
    expect(html).toMatch(/id="f-name-error"[^>]*>Type the name on the paper\.</); expect(html).toMatch(/id="f-value-error"[^>]*>Type the number on the paper\.</);
  });
  it('STORY-127 a listed test that does not take the printed unit keeps the unit in sight', () => {
    const html = render(<PaperFields askSample={false} id="f" title="x" personName="Asha" set={() => {}} issues={{ unit: 'fit' }} form={{ use: 'listed', name: '', markerCode: 'HGB', value: '13.8', unit: 'odd', range: '' }} />);
    expect(html).toMatch(/<option value="odd" selected="">odd<\/option>/); expect(html).toContain('This unit does not fit Hemoglobin');
  });
});

describe('STORY-127 a unit the paper does not print', () => {
  it('STORY-127 is asked for, and never chosen for the person', () => {
    const html = render(<PaperFields askSample={false} id="f" title="x" personName="Asha" set={() => {}} issues={{ unit: 'fit' }} form={{ use: 'listed', name: '', markerCode: 'HGB', value: '13.8', unit: '', range: '' }} />);
    expect(html).toMatch(/id="f-unit-error"[^>]*>Choose a unit</); expect(html).toMatch(/<option value="" disabled="" aria-label="Choose a unit" selected="">/);
  });
});

describe('STORY-127 the name on the paper stands where the name of a listed test would', () => {
  it.each([[{}, 'MAGNESIUM, urine'], [{ ownTestName: 'Magnesium' }, 'Magnesium, urine'], [{ markerCode: 'HGB' }, 'Hemoglobin'], [{ printedName: null }, 'MAGNESIUM, urine'], [{ printedName: null, valueOriginal: null }, 'MAGNESIUM 2.1 mg/dL 1.8 - 2.6']])('STORY-127 %o is %s', (o, name) => {
    expect(testName(val(o))).toBe(name); expect(testOf(val(o) as unknown as Parameters<typeof testOf>[0])).toBe(name);
  });
});
