// STORY-127, web: every state of the page that checks a whole report, how it is laid out, its address, and who may leave it with ticks. Made-up values. What needs a browser (strips, scrolling, focus) is in e2e/web.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listReportValues, rowsOfReport, type CheckAllState, type CheckAllStore, type ReviewValue, type RowForm } from '@fhr/core';
import { CheckPage } from '../src/review/check/CheckPage.tsx';
import { reviewReportIdOf, reviewReportPath } from '../src/review/check/address.ts';
import { layoutOf } from '../src/review/check/layout.ts';
import { navigate, reportAddOf, reportPageOf, routeOf, setLeaveHold } from '../src/router.ts';
import { ReportValues } from '../src/reports/ReportValues.tsx';
import { all, byId, text } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

const val = (id: string, o: Partial<ReviewValue> = {}): ReviewValue => ({
  id, documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, Number(id.slice(1)) / 100, 0.8, 0.02], rawText: 'HAEMOGLOBIN 13.8 g/dL 13 - 17', markerCode: 'HGB', printedName: 'HAEMOGLOBIN', printedHeading: null, waitReason: 'not_digital', version: 1,
  valueOriginal: '13.8', unitOriginal: 'g/dL', valueNormalised: 13.8, unitNormalised: 'g/dL', refRangeText: '13 - 17', refLow: 13, refHigh: 17, flag: null, origin: 'parser', status: 'pending', ...o,
});
const own = (id: string): ReviewValue => val(id, { markerCode: null, printedName: 'MAGNESIUM', valueOriginal: '2.1', unitOriginal: 'mg/dL', refRangeText: '1.6 - 2.6', refLow: 1.6, refHigh: 2.6, waitReason: 'name_unknown', printedSample: 'none' });
const VALUES = [val('v1'), val('v2'), val('v3', { flag: 'H' }), val('v4', { markerCode: 'LDL_C', waitReason: 'lookalike' }), val('v5', { valueOriginal: '<150', waitReason: 'inequality' }), val('v6', { valueOriginal: null, waitReason: 'value_unreadable' }), own('v7')];
const state = (o: Partial<CheckAllState> = {}, values = VALUES): CheckAllState => ({ status: 'ready', values, rows: rowsOfReport(values), forms: new Map(), ticked: new Set(), gone: new Set(), left: values.length, saving: 0, note: null, noteSeq: 0, ...o });
const nothing = (): void => {};
const draw = (s: CheckAllState, o: { online?: boolean; columns?: boolean } = {}): string => render(<CheckPage shown state={s} store={{} as CheckAllStore} pictures={{} as never} documentId="d1" about="Lab report, 12 Dec 2026. For Asha." online={o.online ?? true}
  layout={layoutOf(o.columns === false ? 390 : 1440, 900, 16, false, false)} footer={null} onBack={nothing} onFix={nothing} onPage={nothing} onMissing={nothing} onOneByOne={nothing} onReport={nothing} onRetry={nothing} />);
const said = (html: string, id: string): string => text(byId(html, id));

describe('STORY-127 the page of a report: what stands where', () => {
  it('STORY-127 the title says how many wait, and no number is said twice before anything is ticked', () => {
    const html = draw(state());
    expect(said(html, 'check-title')).toBe('7 values to check');
    expect(said(html, 'check-about')).toBe('Lab report, 12 Dec 2026. For Asha.');
    expect(text(byId(html, 'check')) + html.replace(/<[^>]+>/g, ' ')).not.toMatch(/7 values[\s\S]*7 values/);
    expect(said(html, 'check-count')).toBe('Tick a row first'); expect(byId(html, 'check-save')!.attrs['aria-disabled']).toBe('true');
  });
  it('STORY-127 rows in doubt first, each with what to check; then new tests; then clearly read rows; nothing is ticked', () => {
    const html = draw(state());
    expect(all(html, (e) => /^check-row-/.test(e.attrs['data-testid'] ?? '')).map((e) => e.attrs['data-testid'])).toEqual(['v4', 'v5', 'v6', 'v7', 'v1', 'v2', 'v3'].map((x) => `check-row-${x}`));
    expect(said(html, 'check-doubt-v4')).toContain('Check the name. LDL and HDL are easy to mix up.');
    expect(said(html, 'check-doubt-v5')).toContain('Check the sign. The paper prints < before the number.');
    expect(said(html, 'check-doubt-v6')).toContain('We could not read the number.');
    expect(byId(html, 'check-tick-v6')).toBeNull(); expect(byId(html, 'check-fix-v6')).not.toBeNull();
    expect(all(html, (e) => e.tag === 'input' && 'checked' in e.attrs)).toEqual([]);
    expect([said(html, 'check-jump-closely'), said(html, 'check-jump-newTests'), said(html, 'check-jump-clear')]).toEqual(['Look closely: 3', 'New tests: 1', 'Read clearly: 3']);
  });
  it('STORY-127 a tick\'s spoken name holds the test, value and unit; a new test keeps its name or gets another', () => {
    const html = draw(state());
    expect(byId(html, 'check-tick-v1')!.attrs['aria-label']).toBe('Same, Hemoglobin, 13.8 g/dL');
    expect(byId(html, 'check-tick-v7')!.attrs['aria-label']).toBe('Keep this name, MAGNESIUM, 2.1 mg/dL'); expect(said(html, 'check-fix-v7')).toBe('Choose test');
  });
  it('STORY-127 the app says nothing of its own about a result; only the paper\'s own mark is repeated', () => {
    const html = draw(state());
    expect(said(html, 'check-mark-v3')).toBe('Paper marks it High'); expect(byId(html, 'check-mark-v1')).toBeNull();
    expect(html.replace(/Paper marks it High/, '')).not.toMatch(/\b(High|Low|In range)\b/);
  });
  it('STORY-127 a group with no rows is not shown, and neither is its link', () => {
    const html = draw(state({}, [val('v1'), val('v2')]));
    expect(byId(html, 'check-jump-closely')).toBeNull(); expect(byId(html, 'check-jump-newTests')).toBeNull(); expect(html).not.toContain('Look closely');
  });
  it('STORY-127 the button of a group waits until its rows were seen', () => {
    const b = byId(draw(state()), 'check-group-button-1')!;
    expect(text(b)).toBe('Look at all 3 rows first'); expect(b.attrs['aria-disabled']).toBe('true');
  });
});

describe('STORY-127 rows under a heading the app does not know', () => {
  it('STORY-127 the printed heading stands above their group, and above no other (security L3)', () => {
    const under = (id: string, printedHeading: string) => val(id, { waitReason: 'heading_unknown', digital: true, printedHeading });
    const html = draw(state({}, [val('v1'), val('v2'), under('v3', 'WELLNESS PANEL'), under('v4', 'WELLNESS PANEL'), under('v5', 'Zyxin Study')]));
    expect(byId(html, 'check-group-heading-1')).toBeNull();
    expect([said(html, 'check-group-heading-2'), said(html, 'check-group-heading-3')].map((x) => x.slice(x.indexOf('Printed')))).toEqual(['Printed above: WELLNESS PANEL', 'Printed above: Zyxin Study']);
    expect([1, 2, 3].map((n) => said(html, `check-group-rows-${n}`))).toEqual(['Rows 1 to 2', 'Rows 3 to 4', 'Row 5']);
  });
});

describe('STORY-127 what a new test may also need', () => {
  const html = (o: Partial<ReviewValue>, forms = new Map<string, RowForm>()) => draw(state({ forms }, [{ ...own('v7'), ...o }]));
  it('STORY-127 the sample is asked for only when the paper leaves it open, and no longer once the name says it', () => {
    expect(said(html({ printedSample: 'unclear' }), 'check-sample-v7')).toContain('Blood or urine? If your paper says, add it to the name.');
    for (const printedSample of ['blood', 'urine', 'none']) expect(byId(html({ printedSample }), 'check-sample-v7')).toBeNull();
    // the button beside the question says where the word is added
    expect([said(html({ printedSample: 'unclear' }), 'check-fix-v7'), said(html({ printedSample: 'blood' }), 'check-fix-v7')]).toEqual(['Fix', 'Choose test']);
    const named: RowForm = { kind: 'own', fields: { name: 'Magnesium, urine', value: '2.1', unit: 'mg/dL', range: '1.6 - 2.6' } };
    expect(byId(html({ printedSample: 'unclear' }, new Map([['v7', named]])), 'check-sample-v7')).toBeNull();
  });
  it('STORY-127 a file that may not be this person\'s says so on a new test too', () => {
    expect(said(html({ waitReason: 'two_people', printedSample: 'blood' }), 'check-doubt-v7')).toContain('Check every part of this row.');
    expect(byId(html({ printedSample: 'blood' }), 'check-doubt-v7')).toBeNull();
  });
});

describe('STORY-127 the page of a report: its states', () => {
  it('STORY-127 ticked: how many, how many are left, and the save says the number', () => {
    const html = draw(state({ ticked: new Set(['v4']), left: 6 }));
    expect(said(html, 'check-count')).toBe('1 ticked, 6 left'); expect(said(html, 'check-save')).toBe('Save 1 value'); expect(byId(html, 'check-save')!.attrs['aria-disabled']).toBeUndefined();
    expect(all(html, (e) => e.tag === 'input' && 'checked' in e.attrs).map((e) => e.attrs['data-testid'])).toEqual(['check-tick-v4']);
  });
  it('STORY-127 saving: the number, and the ticks are locked', () => {
    const html = draw(state({ ticked: new Set(['v1', 'v2']), saving: 2 }));
    expect(said(html, 'check-save')).toBe('Saving 2 values...'); expect(byId(html, 'check-tick-v1')!.attrs['aria-disabled']).toBe('true');
  });
  it('STORY-127 offline: the ticks stay and the save is off', () => {
    const html = draw(state({ ticked: new Set(['v1']) }), { online: false });
    expect(said(html, 'check-offline')).toBe('No internet. Your ticks stay here. Save when you are back online.'); expect(byId(html, 'check-save')!.attrs['aria-disabled']).toBe('true');
  });
  it.each([
    [{ k: 'partly', saved: 8, kept: 2 }, 'Saved 8. 2 were not saved. They are still ticked. Try again.'],
    [{ k: 'limit' }, 'Too many at once. Try again in a few minutes.'],
  ] as const)('STORY-127 %o', (note, words) => { expect(said(draw(state({ note })), 'check-problem')).toBe(words); });
  it('STORY-127 saved, some left: one line; all saved: the report', () => {
    expect(said(draw(state({ note: { k: 'saved', saved: 10, left: 7 } })), 'check-saved')).toBe('10 values checked.');
    const html = draw(state({ note: { k: 'done' } }, []));
    expect(said(html, 'check-done')).toContain('All values checked.'); expect(said(html, 'check-see-report')).toBe('See the report');
  });
  it('STORY-127 loading, could not load, and nothing to check', () => {
    expect(said(draw(state({ status: 'loading' })), 'check-loading')).toBe('Getting the values...');
    expect(said(draw(state({ status: 'error' })), 'check-error')).toContain('We could not get the values. Try again.');
    const html = draw(state({}, []));
    expect(said(html, 'check-none')).toBe('Nothing to check on this report.'); expect(byId(html, 'check-missing')).not.toBeNull();
  });
  it('STORY-127 somebody else answered, a row that was fixed, and one marked as no test result', () => {
    const forms = new Map<string, RowForm>([['v2', { kind: 'own', fields: { name: 'Haemoglobin, Blood', value: '14.1', unit: 'g/dL', range: '13 - 17' } }], ['v3', { kind: 'notResult' }]]);
    const html = draw(state({ gone: new Set(['v1']), forms, ticked: new Set(['v2', 'v3']) }));
    expect(said(html, 'check-gone-v1')).toBe('Someone already checked this one.'); expect(byId(html, 'check-tick-v1')).toBeNull(); expect(said(html, 'check-title')).toBe('6 values to check');
    expect(said(html, 'check-name-v2')).toBe('Haemoglobin, Blood'); expect(said(html, 'check-value-v2')).toBe('14.1 g/dL'); expect(said(html, 'check-changed-v2')).toBe('You changed this');
    expect(said(html, 'check-off-v3')).toContain('You marked this as not a test result.'); expect(byId(html, 'check-undo-v3')).not.toBeNull();
  });
});

describe('STORY-127 how the page is laid out', () => {
  it.each([
    [1440, 900, 16, false, false, { columns: true, compact: true, group: 8 }], [960, 700, 16, false, false, { columns: true, compact: true, group: 8 }], [959, 700, 16, false, false, { columns: false, compact: true, group: 5 }],
    [390, 844, 16, true, false, { columns: false, compact: false, group: 5 }], [844, 390, 16, true, false, { columns: false, compact: false, group: 5 }],
    [1440, 900, 16, false, true, { columns: false, compact: false, group: 3 }], [1280, 800, 32, false, false, { columns: false, compact: false, group: 3 }],
  ])('STORY-127 %i x %i, a rem of %i, touch %s, Calm %s', (w, h, rem, coarse, calm, want) => { expect(layoutOf(w, h, rem, coarse, calm)).toMatchObject(want); });
  it('STORY-127 stacked, the first row of a group says what is what; the heading stands above every group', () => {
    const many = Array.from({ length: 7 }, (_, i) => val(`v${i + 1}`));
    const html = draw(state({}, many), { columns: false });
    expect(html.split('On the paper').length - 1).toBe(2); expect(html.split('What the app read').length - 1).toBe(2);
    expect(said(html, 'check-group-rows-2')).toBe('Rows 6 to 7');
  });
});

describe('STORY-127 the addresses hold an id only', () => {
  const id = '8a000000-0000-4000-8000-000000000001';
  it('STORY-127 the report to check, and "Add a missing value" under the report', () => {
    expect(reviewReportPath(id)).toBe(`/values-to-check/report/${id}`); expect(reviewReportIdOf(reviewReportPath(id))).toBe(id); expect(routeOf(reviewReportPath(id))).toBe('review');
    expect(reportAddOf(`/reports/${id}/add-value`)).toBe(id); expect(routeOf(`/reports/${id}/add-value`)).toBe('reportPage'); expect(reportPageOf(`/reports/${id}/add-value`)).toBeNull();
  });
  it.each(['/values-to-check/report/', '/values-to-check/report/a/b', '/values-to-check/report/a%20b'])('STORY-127 %s is none', (path) => { expect(reviewReportIdOf(path)).toBeNull(); });
});

describe('STORY-127 leaving with ticks', () => {
  afterEach(() => { setLeaveHold(null); vi.unstubAllGlobals(); });
  it('STORY-127 a screen that holds the person is asked first, and gets what to do when they go on', () => {
    const paths: string[] = [];
    vi.stubGlobal('location', { pathname: '/values-to-check/report/d1' }); vi.stubGlobal('window', { dispatchEvent: () => true, scrollTo: nothing });
    vi.stubGlobal('history', { state: null, pushState: (_s: unknown, _t: string, p: string) => paths.push(p), replaceState: nothing });
    let go: (() => void) | null = null; let dirty = true;
    setLeaveHold((g) => { if (!dirty) return false; go = g; return true; });
    navigate('/reports');
    expect(paths).toEqual([]);
    dirty = false; go!();
    expect(paths).toEqual(['/reports']);
  });
});

describe('STORY-127 a value that was typed in', () => {
  it('STORY-127 the report says "Typed by hand" on it, and on no other', () => {
    const values = listReportValues([val('v1', { status: 'confirmed' }), val('v2', { status: 'confirmed', origin: 'manual', bbox: null })]);
    const html = render(<ReportValues status="ready" values={values} date={null} inTrash={false} online calm={false} onSee={nothing} onRetry={nothing} />);
    expect(said(html, 'report-value-status-v2-chip-typed')).toBe('Typed by hand'); expect(byId(html, 'report-value-status-v1-chip-typed')).toBeNull();
  });
});
