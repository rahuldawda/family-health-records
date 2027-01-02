// STORY-134, Android: the page that checks a whole report, drawn in every state, and the host around it: the forms, the question before leaving, and the ticks that outlive the app lock. Made-up values. The real core
// store runs against a fake server; what needs a phone (the pictures, TalkBack) is in e2e/mobile.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { rowsOfReport, type CheckAllState, type CheckAllStore, type ReviewState, type ReviewStore, type ReviewValue, type RowForm as Form } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { by, elements } from './helpers/recording-rn.tsx';

const win = vi.hoisted(() => ({ width: 412, height: 915, scale: 1, fontScale: 1 }));
vi.mock('react-native', async () => {
  const { recordingReactNative } = await import('./helpers/recording-rn.tsx');
  return new Proxy(recordingReactNative, { get: (t, k: string) => (k === 'useWindowDimensions' ? () => win : Reflect.get(t, k)) });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const strips = vi.hoisted(() => ({ now: new Map<string, unknown>() }));
vi.mock('../src/review/check/useStrips.ts', () => ({ useStrips: () => ({ strips: strips.now, retry: () => {} }) }));

const { CheckPage } = await import('../src/review/check/CheckPage.tsx');
const { RowForm } = await import('../src/review/check/RowForm.tsx');
const { layoutOf } = await import('../src/review/check/layout.ts');
const { UnreadableRow } = await import('../src/review/UnreadableRow.tsx');
const { AppearanceProvider } = await import('../src/appearance.tsx');
const { ScaleProvider } = await import('../src/kit.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');

const val = (id: string, o: Partial<ReviewValue> = {}): ReviewValue => ({
  id, documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.12], rawText: 'HAEMOGLOBIN 13.8 g/dL 13 - 17', markerCode: 'HGB', printedName: 'HAEMOGLOBIN', printedHeading: null, waitReason: 'not_digital', version: 1,
  valueOriginal: '13.8', unitOriginal: 'g/dL', valueNormalised: 13.8, unitNormalised: 'g/dL', refRangeText: '13 - 17', refLow: 13, refHigh: 17, flag: null, origin: 'parser', status: 'pending', ...o,
});
const own = (id: string, o: Partial<ReviewValue> = {}): ReviewValue => val(id, { markerCode: null, printedName: 'EXAMPLE PROTEIN', rawText: 'EXAMPLE PROTEIN 2.1', valueOriginal: '2.1', unitOriginal: 'mg/dL', refRangeText: '1.6 - 2.6', refLow: 1.6, refHigh: 2.6, waitReason: 'name_unknown', printedSample: 'blood', ...o });
const VALUES = [val('v1'), val('v2', { markerCode: 'PLT', valueOriginal: '245000', unitOriginal: '/uL', refLow: 150000, refHigh: 410000, refRangeText: '150000 - 410000' }), val('v3', { flag: 'H' }), val('v4', { markerCode: 'LDL_C', waitReason: 'lookalike' }), val('v6', { valueOriginal: null, waitReason: 'value_unreadable' }), own('v7')];
const state = (o: Partial<CheckAllState> = {}, values = VALUES): CheckAllState => ({ status: 'ready', values, rows: rowsOfReport(values), forms: new Map(), ticked: new Set(), gone: new Set(), left: values.length, saving: 0, note: null, noteSeq: 0, ...o });
const nothing = (): void => {};
const i18n = createI18n({ locale: 'en-IN' }).instance;
const html = (el: React.ReactElement, calm = false) => renderToString(<I18nextProvider i18n={i18n}><AppearanceProvider><LookSizes calm={calm}><ScaleProvider scale={calm ? 'calm' : 'standard'}>{el}</ScaleProvider></LookSizes></AppearanceProvider></I18nextProvider>);
const page = (s: CheckAllState, o: { online?: boolean; calm?: boolean } = {}) => html(<CheckPage state={s} store={{} as CheckAllStore} pictures={{} as never} documentId="d1" report="Lab report, 12 Dec 2026" about="Lab report, 12 Dec 2026. For Asha." online={o.online ?? true} layout={layoutOf(!!o.calm, win.fontScale)} footer={null}
  onBack={nothing} onFix={nothing} onPage={nothing} onMissing={nothing} onOneByOne={nothing} onReport={nothing} onRetry={nothing} />, o.calm);
const said = (h: string, id: string) => by(h, id)?.text;
const ids = (h: string, re: RegExp) => elements(h).map((e) => e.id ?? '').filter((id) => re.test(id));
const label = (h: string, id: string) => by(h, id)!.props.accessibilityLabel;
beforeEach(() => { Object.assign(win, { width: 412, height: 915, fontScale: 1 }); strips.now = new Map(); });

describe('STORY-134 (STORY-127 AC1 to AC5) what stands on the page', () => {
  it('STORY-134 the title says how many wait; doubtful rows first, then new tests, then clearly read ones; nothing is ticked and nothing can be saved', () => {
    const h = page(state());
    expect(said(h, 'check-title')).toBe('6 values to check'); expect(said(h, 'check-about')).toBe('Lab report, 12 Dec 2026. For Asha.');
    // what the page says once (clinical review, 2 January 2027): no sentence under the headings, and none about Save, whose button is always in view
    expect(said(h, 'check-intro')).toBe('Tick the rows that match your paper.'); expect(h).not.toMatch(/not sure about these|does not know these names|until you press Save/);
    expect(ids(h, /^check-row-/)).toEqual(['v4', 'v6', 'v7', 'v1', 'v2', 'v3'].map((x) => `check-row-${x}`));
    expect(elements(h).filter((e) => e.props.accessibilityRole === 'checkbox').map((e) => (e.props.accessibilityState as { checked: boolean }).checked)).not.toContain(true);
    expect(said(h, 'check-count')).toBe('Tick a row first'); expect(by(h, 'check-save')!.props.accessibilityState).toMatchObject({ disabled: true });
  });
  it('STORY-134 a doubtful row says what to check; one with no number cannot be agreed with, only put right', () => {
    const h = page(state());
    expect(said(h, 'check-doubt-v4')).toBe('Check the name. LDL and HDL are easy to mix up.'); expect(said(h, 'check-doubt-v6')).toContain('We could not read the number.');
    expect(by(h, 'check-tick-v6')).toBeUndefined(); expect(by(h, 'check-fix-v6')).toBeDefined(); expect(by(h, 'check-doubt-v1')).toBeUndefined();
  });
  it('STORY-134 TalkBack hears the test, the number and the unit with each tick; a new test keeps its name or gets another', () => {
    const h = page(state());
    expect(label(h, 'check-tick-v1')).toBe('Same, Hemoglobin, 13.8 g/dL'); expect(label(h, 'check-tick-v7')).toBe('Keep this name, EXAMPLE PROTEIN, 2.1 mg/dL'); expect(label(h, 'check-fix-v7')).toBe('Choose test, EXAMPLE PROTEIN');
  });
  it('STORY-134 the app says nothing of its own about a result; only the mark of the paper is repeated; long numbers and ranges are grouped as in India', () => {
    const h = page(state());
    expect(said(h, 'check-mark-v3')).toBe('Paper marks it High'); expect(by(h, 'check-mark-v1')).toBeUndefined();
    expect(elements(h).filter((e) => e.kind === 'Text').map((e) => e.text).join(' ').replace('Paper marks it High', '')).not.toMatch(/\b(High|Low|In range)\b/);
    expect(said(h, 'check-value-v2')).toContain('2,45,000'); expect(said(h, 'check-range-v2')).toBe('Report range 1,50,000 to 4,10,000');
  });
  it('STORY-134 (AC5) a group is 5 rows, 3 in Calm and with large text, and waits until its rows were looked at', () => {
    const many = Array.from({ length: 7 }, (_, i) => val(`v${i + 1}`));
    expect(said(page(state({}, many)), 'check-group-rows-2')).toBe('Rows 6 to 7');
    expect(said(page(state({}, many), { calm: true }), 'check-group-rows-2')).toBe('Rows 4 to 6');
    win.fontScale = 2;
    const h = page(state({}, many));
    expect(said(h, 'check-group-rows-2')).toBe('Rows 4 to 6');
    expect(said(h, 'check-group-button-1')).toBe('Look at all 3 rows first'); expect(by(h, 'check-group-button-1')!.props.accessibilityState).toMatchObject({ disabled: true });
  });
  it('STORY-134 (security L3) rows under a heading the app does not know are a group of their own, with the printed heading above', () => {
    const h = page(state({}, [val('v1'), val('v2'), val('v3', { waitReason: 'heading_unknown', digital: true, printedHeading: 'PREVIOUS RESULTS' })]));
    expect(said(h, 'check-group-heading-2')).toBe('Printed above: PREVIOUS RESULTS'); expect(by(h, 'check-group-heading-1')).toBeUndefined(); expect(said(h, 'check-group-rows-2')).toBe('Row 3');
  });
  it('STORY-134 (AC12) the sample is asked for only when the paper leaves it open, until the name says it', () => {
    const one = (o: Partial<ReviewValue>, forms = new Map<string, Form>()) => page(state({ forms }, [own('v7', o)]));
    expect(by(one({ printedSample: 'unclear' }), 'check-sample-v7')).toBeDefined(); expect(by(one({}), 'check-sample-v7')).toBeUndefined();
    expect(by(one({ printedSample: 'unclear' }, new Map([['v7', { kind: 'own', fields: { name: 'Example protein, urine', value: '2.1', unit: 'mg/dL', range: '' } }]])), 'check-sample-v7')).toBeUndefined();
  });
  it('STORY-134 a row whose picture failed says so and offers it again; while it loads the row says that', () => {
    strips.now = new Map([['v1', 'failed']]);
    const h = page(state());
    expect(by(h, 'check-picture-retry-v1')).toBeDefined(); expect(by(h, 'check-picture-loading-v2')).toBeDefined();
  });
  it('STORY-134 the controls are at least 48 dp high, 64 in Calm', () => {
    for (const [calm, least] of [[false, 48], [true, 64]] as const) {
      const h = page(state(), { calm });
      for (const id of ['check-tick-v1', 'check-fix-v1', 'check-save', 'check-missing', 'check-jump-clear']) expect(Number(by(h, id)!.props.style.minHeight), `${id} ${calm}`).toBeGreaterThanOrEqual(least);
    }
  });
});

describe('STORY-134 (STORY-127 AC8, AC9) its states', () => {
  it('STORY-134 ticked, saving, and offline', () => {
    const ticked = page(state({ ticked: new Set(['v4']), left: 5 }));
    expect(said(ticked, 'check-count')).toBe('1 ticked, 5 left'); expect(said(ticked, 'check-save')).toBe('Save 1 value');
    const saving = page(state({ ticked: new Set(['v1', 'v2']), saving: 2 }));
    expect(said(saving, 'check-save')).toBe('Saving 2 values...'); expect(by(saving, 'check-tick-v1')!.props.accessibilityState).toMatchObject({ disabled: true });
    const off = page(state({ ticked: new Set(['v1']) }), { online: false });
    expect(said(off, 'check-offline')).toBe('No internet. Your ticks stay here. Save when you are back online.'); expect(by(off, 'check-save')!.props.accessibilityState).toMatchObject({ disabled: true });
  });
  it.each([
    [{ k: 'partly', saved: 8, kept: 2 }, 'Saved 8. 2 were not saved. They are still ticked. Try again.'], [{ k: 'limit' }, 'Too many at once. Try again in a few minutes.'],
  ] as const)('STORY-134 %o is an alert beside the save', (note, words) => { const h = page(state({ note })); expect(said(h, 'check-problem')).toBe(words); expect(by(h, 'check-problem')!.props.accessibilityRole).toBe('alert'); });
  it('STORY-134 all saved, nothing to check, loading, and could not load', () => {
    const done = page(state({ note: { k: 'done' } }, []));
    expect(said(done, 'check-done')).toContain('All values checked.'); expect(said(done, 'check-see-report')).toBe('See the report');
    expect(by(page(state({}, [])), 'check-missing')).toBeDefined(); expect(said(page(state({ status: 'loading' })), 'check-loading')).toBe('Getting the values...');
    const error = page(state({ status: 'error' }));
    expect(by(error, 'check-retry')).toBeDefined(); expect(by(error, 'check-save')).toBeUndefined();
  });
  it('STORY-134 (AC9, AC6) somebody else answered; a row that was put right; one that is no test result, with Undo', () => {
    const forms = new Map<string, Form>([['v2', { kind: 'own', fields: { name: 'Platelets, Blood', value: '250000', unit: '/uL', range: '' } }], ['v3', { kind: 'notResult' }]]);
    const h = page(state({ gone: new Set(['v1']), forms, ticked: new Set(['v2', 'v3']) }));
    expect(said(h, 'check-gone-v1')).toBe('Someone already checked this one.'); expect(by(h, 'check-tick-v1')).toBeUndefined(); expect(said(h, 'check-title')).toBe('5 values to check');
    expect(said(h, 'check-name-v2')).toBe('Platelets, Blood'); expect(said(h, 'check-changed-v2')).toBe('You changed this'); expect(by(h, 'check-undo-v3')).toBeDefined();
  });
});

describe('STORY-134 (STORY-127 AC6, AC7) the one form of a row', () => {
  const form = (v: ReviewValue, made?: Form) => html(<RowForm value={v} made={made} pictures={{} as never} documentId="d1" all={[v]} layout={layoutOf(false, 1)} footer={null} personName="Asha" onPage={nothing} onDone={nothing} onCancel={nothing} />);
  it('STORY-134 what is missing is its title, and every field is filled in from the paper', () => {
    const h = form(own('v7'));
    expect(said(h, 'row-form-title')).toBe('Which test is this?');
    expect(['name', 'value', 'unit', 'range'].map((f) => by(h, `row-form-${f}`)!.props.value)).toEqual(['EXAMPLE PROTEIN', '2.1', 'mg/dL', '1.6 - 2.6']);
    expect(said(h, 'row-form-done')).toBe('Done'); expect(by(h, 'row-form-not-result')).toBeDefined();
  });
  it('STORY-134 no field is offered to an autofill service', () => {
    for (const f of ['name', 'value', 'unit', 'range']) expect(by(form(own('v7')), `row-form-${f}`)!.props.importantForAutofill, f).toBe('no');
  });
  it('STORY-134 a test of the list has a choice of units, and what the paper prints stays in it', () => {
    const h = form(val('v1', { unitOriginal: 'g%' }), { kind: 'listed', fields: { markerCode: 'HGB', value: '13.8', unit: null } } as Form);
    expect(by(h, 'row-form-name')).toBeUndefined(); expect(ids(h, /^row-form-unit-/).length).toBeGreaterThan(0);
  });
});

describe('STORY-134 (STORY-124, STORY-127) the screen of a row that needs something, VR-4', () => {
  const draw = (v: ReviewValue, o: { canAnswer?: boolean } = {}) => html(<UnreadableRow state={{ snackbar: null, focusSeq: 0, focus: 'title', progress: null, problem: null, saving: false, lastFailed: false } as unknown as ReviewState} store={{} as ReviewStore} pictures={{} as never} value={v} docDate="2026-12-12" personName="Asha" forName="Asha" canAnswer={o.canAnswer ?? true} online footer={null} onBack={nothing} />);
  const field = (h: string, f: string) => by(h, `unreadable-${f}`)!.props.value;
  it('STORY-134 a test the app does not know is not empty: it shows the name, value, unit and range the paper prints, and no test is chosen or suggested', () => {
    const h = draw(own('v7'));
    expect(said(h, 'unreadable-title')).toBe('Which test is this?'); expect(['name', 'value', 'unit', 'range'].map((f) => field(h, f))).toEqual(['EXAMPLE PROTEIN', '2.1', 'mg/dL', '1.6 - 2.6']);
    expect(by(h, 'unreadable-keep')!.props.accessibilityState).toMatchObject({ checked: true }); expect(ids(h, /^unreadable-test-option-/)).toEqual([]);
  });
  it('STORY-134 STORY-124 a row stored before names were: the name is read from its printed line', () => {
    expect(['name', 'value', 'unit', 'range'].map((f) => field(draw(own('v7', { printedName: null, rawText: 'EXAMPLE PROTEIN X - (EPX) 12.4 mg/dL 8.0 - 20.0', valueOriginal: '12.4', refRangeText: '8.0 - 20.0' })), f))).toEqual(['EXAMPLE PROTEIN X - (EPX)', '12.4', 'mg/dL', '8.0 - 20.0']);
  });
  it('STORY-134 who may not answer sees no field', () => { const h = draw(own('v7'), { canAnswer: false }); expect(by(h, 'unreadable-name')).toBeUndefined(); expect(by(h, 'review-readonly')).toBeDefined(); });
});
