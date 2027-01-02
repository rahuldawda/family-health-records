// STORY-132 (components.md section 13; released by the clinical review, 2 January 2027), Android: a report, the check page and the page after saving say each fact once. What says that something is missing stays. Calm keeps its sentences.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import type { ListedValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { by, elements, pageText } from './helpers/recording-rn.tsx';

const win = vi.hoisted(() => ({ width: 390, height: 844, scale: 1, fontScale: 1 }));
vi.mock('react-native', async () => {
  const { recordingReactNative } = await import('./helpers/recording-rn.tsx');
  return new Proxy(recordingReactNative, { get: (t, k: string) => (k === 'useWindowDimensions' ? () => win : Reflect.get(t, k)) });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { ReportScreen } = await import('../src/reports/ReportScreen.tsx');
const { ReportValues } = await import('../src/reports/ReportValues.tsx');
const { UploadSaved } = await import('../src/upload/UploadSaved.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const { ScaleProvider } = await import('../src/kit.tsx');
const { useColumns } = await import('../src/summary/columns.ts');

const i18n = createI18n({ locale: 'en-IN' }).instance;
const no = () => {};
const draw = (el: React.ReactElement, calm = false) => renderToString(<I18nextProvider i18n={i18n}><LookSizes calm={calm}><ScaleProvider scale={calm ? 'calm' : 'standard'}>{el}</ScaleProvider></LookSizes></I18nextProvider>);
const report = (values: object, o: object = {}) => ({ id: 'd', type: 'lab_report', documentDate: '2026-12-12', lab: null, doctor: null, personName: 'Asha Synthetic', adder: { kind: 'you' }, addedOn: '2026-12-13', pages: 1, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0, ...values }, ...o });
const page = (values: object, o: { check?: boolean; calm?: boolean; report?: object } = {}) => draw(<ReportScreen report={report(values, o.report) as never} status="idle" online onBack={no} onRetry={no} onPage={no} {...(o.check ? { onCheck: no } : {})} />, o.calm);

describe('STORY-132 a report', () => {
  it('STORY-132 "in Trends" and "waiting to be checked" are not said: the button says how many wait', () => {
    const h = page({ read: 10, checked: 9, waiting: 1 }, { check: true });
    expect(by(h, 'report-values-line')).toBeUndefined(); expect(by(h, 'report-check')!.text).toBe('1 value to check'); expect(pageText(h)).not.toMatch(/in Trends|waiting/);
    expect(pageText(h).split('to check')).toHaveLength(2);
  });
  it('STORY-132 no button, no silence: a viewer and a report in Trash still read how many wait', () => {
    expect(by(page({ read: 3, checked: 1, waiting: 2 }), 'report-values-waiting')!.text).toBe('2 values to check');
    const h = page({ read: 3, checked: 1, waiting: 2 }, { check: true, report: { inTrash: { daysLeft: 3 } } }); expect(by(h, 'report-check')).toBeUndefined(); expect(by(h, 'report-values-waiting')!.text).toBe('2 values to check');
    expect(by(page({ read: 2, checked: 2, waiting: 0 }), 'report-values-waiting')).toBeUndefined();
  });
  it('STORY-132 what nothing else says stays: values that cannot show, no date, nothing read', () => {
    expect(by(page({ read: 5, checked: 5, waiting: 0, notDrawn: 2 }), 'report-values-line')!.text).toBe('2 values cannot show in Trends. Look at your own copy for them.');
    expect(by(page({ read: 5, checked: 5, waiting: 0 }, { report: { documentDate: null } }), 'report-values-line')!.text).toBe('This report has no date, so its values cannot show in Trends.');
    expect(by(page({}), 'report-values-line')!.text).toContain('The app has no values from this report.');
  });
  it('STORY-132 Calm keeps its sentences', () => expect(by(page({ read: 10, checked: 9, waiting: 1 }, { calm: true }), 'report-values-line')!.text).toBe('9 values are in Trends. 1 value is waiting to be checked.'));
});

const value = (o: Partial<ListedValue>): ListedValue => ({ id: 'v1', code: 'HGB', name: 'Hemoglobin', value: '11.6', unit: 'g/dL', range: { kind: 'between', low: '12', high: '15', unit: 'g/dL' }, limits: { low: 12, high: 15, refText: '12 - 15' }, state: 'low', unverified: false, waiting: false, pageNo: 1, box: null, ...o }) as ListedValue;
const list = (values: ListedValue[], calm = false) => draw(<ReportValues status="ready" values={values} date="12 Dec 2026" inTrash={false} onSee={no} onRetry={no} />, calm);
describe('STORY-132 the values of a report', () => {
  it('STORY-132 the "?" stands beside the first heading when a value has a bar, with its name for TalkBack; the sentence about the bars is not on the page. Calm has the sentence', () => {
    const h = list([value({}), value({ id: 'v2', code: 'TSH', name: 'TSH', value: '9', unit: 'uIU/mL', state: 'high' })]);
    expect(elements(h).filter((e) => e.id === 'report-bars-help')).toHaveLength(1); expect(by(h, 'report-bars-help')!.props).toMatchObject({ accessibilityRole: 'button', accessibilityLabel: 'About the bars' });
    expect(pageText(h)).not.toContain('does not show how serious');
    const calm = list([value({})], true); expect(by(calm, 'report-bars-help')).toBeUndefined(); expect(pageText(calm)).toContain('does not show how serious');
  });
  it('STORY-132 no bar on the page, no "?"; the range then stands in the words of Home, in the middle of the column', () => {
    const h = list([value({ code: 'LDL_C', name: 'LDL cholesterol', value: '142', unit: 'mg/dL', state: null, waiting: true, range: { kind: 'text', text: '< 100' } as never, limits: { low: null, high: 100, refText: '< 100' } })]);
    expect(by(h, 'report-bars-help')).toBeUndefined();
    expect(by(h, 'report-value-range-v1')!.text).toBe('under 100'); expect(by(h, 'report-value-range-v1')!.props.style).toMatchObject({ textAlign: 'center' });
  });
  it('STORY-132 a bar that does not fit beside its number stands where the other bars stand, at least 140 wide, and not over the whole row', () => {
    const h = list([value({ code: 'PLT', name: 'Platelet count', value: '245000', unit: '/uL', state: 'in_range', range: { kind: 'between', low: 150000, high: 410000, unit: '/uL' }, limits: { low: 150000, high: 410000, refText: '150000 - 410000' } })]);
    const bar = elements(h).find((e) => e.props.style.marginLeft === 130)!;
    expect(bar.props.style.width).toBe(148); // 390: 342 less the name (130) and a usual number (64)
  });
  it('STORY-132 on a phone under 390 wide the name keeps 4 from the bar instead of 8, so "Hematocrit (PCV)" stays on one line at 360', () => {
    const gap = (width: number) => { win.width = width; const h = list([value({})]); win.width = 390; return elements(h).find((e) => 'paddingRight' in e.props.style && typeof e.props.style.width === 'number')!.props.style.paddingRight; };
    expect([gap(360), gap(390)]).toEqual([4, 8]);
  });
  it('STORY-132 a number is never wider than its column: "12,345" and "2,45,000" take room from the bar', () => {
    const at = (v: string) => { let got = { value: 0 }; const Probe = () => { got = useColumns(v, 'big'); return null; }; draw(<Probe />); return got.value; };
    expect(at('142')).toBe(64); expect(at('12,345')).toBeGreaterThanOrEqual(79); expect(at('2,45,000')).toBeGreaterThanOrEqual(99);
  });
});

describe('STORY-132 after saving', () => {
  const saved = (v: object, o: { may?: boolean; calm?: boolean; removed?: number } = {}) => draw(<UploadSaved look={o.calm ? 'calm' : 'standard'} personName="Asha Synthetic" onDone={no} {...(o.may === false ? {} : { onCheck: no })} result={{ kind: 'kept', hasText: true, removedPages: o.removed ?? 0, values: { state: 'saved', count: 28, toCheck: 3, unreadPages: 0, unreadRows: 0, dated: true, ...v } } as never} />, o.calm);
  const order = (h: string) => elements(h).filter((e) => ['upload-check-values', 'upload-done'].includes(e.id ?? '')).map((e) => [e.text, e.props.style.backgroundColor === 'transparent']);
  it('STORY-132 two paragraphs stay, and "Check 3 values" is the filled button before "Done"', () => {
    const h = saved({}, { removed: 1 });
    expect(pageText(h)).toBe('Saved to Asha Synthetic\'s reports 25 values in Trends, unverified. Compare them with your own copy. 1 blank page removed Check 3 values Done');
    expect(order(h)).toEqual([['Check 3 values', false], ['Done', true]]);
  });
  it('STORY-132 who may not check reads the number instead, and "Done" is then the filled one; so with nothing to check', () => {
    const h = saved({}, { may: false }); expect(by(h, 'upload-values-waiting')!.text).toBe('3 values to check'); expect(order(h)).toEqual([['Done', false]]);
    expect(order(saved({ toCheck: 0 }))).toEqual([['Done', false]]);
  });
  it('STORY-132 every line that something is missing stays', () => {
    const h = saved({ unreadPages: 1, unreadRows: 2, dated: false });
    for (const w of ['This report has no date, so its values cannot show in Trends.', '1 page could not be read.', 'Some rows could not be read.', 'Look at your own copy for the rest.']) expect(pageText(h)).toContain(w);
  });
  it('STORY-132 Calm keeps its lines and its buttons', () => { const h = saved({}, { calm: true }); expect(pageText(h)).toContain('The app read 28 values from this report.'); expect(by(h, 'upload-check-values')!.text).toBe('Check them'); });
});
