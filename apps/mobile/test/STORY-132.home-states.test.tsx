// STORY-132 (Android): Home's results in every state, in the look of Standard, and what TalkBack is told of a row. The states are those of STORY-028; the recording double reads the props a screen gives.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { cardLabel, type SummaryView } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { by, elements, pageText } from './helpers/recording-rn.tsx';
import { content, fine, high, val } from './helpers/summary-fixtures.ts';

vi.mock('react-native', async () => {
  const { recordingReactNative } = await import('./helpers/recording-rn.tsx');
  return new Proxy(recordingReactNative, { get: (t, k: string) => (k === 'useWindowDimensions' ? () => ({ width: 412, height: 915, scale: 1, fontScale: 1 }) : Reflect.get(t, k)) });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const { ReportScreen } = await import('../src/reports/ReportScreen.tsx');

type Props = Partial<Parameters<typeof SummaryRegion>[0]> & { view: SummaryView };
const i18n = createI18n({ locale: 'en-IN' }).instance;
const noop = () => {};
const ids = (h: string) => elements(h).map((e) => e.id ?? '').filter((i) => (i === 'summary' || i.startsWith('summary-')) && !i.includes('-icon-'));

describe('STORY-132 STORY-028 the states of Home in Standard (Calm keeps its own tests, STORY-028)', () => {
  const render = (p: Props) => renderToString(<I18nextProvider i18n={i18n}><LookSizes calm={false}><SummaryRegion look="standard" {...p} /></LookSizes></I18nextProvider>);
  it('STORY-132 STORY-028 loading is announced; the error is an alert with "Try again"; offline says what it needs', () => {
    const loading = render({ view: { kind: 'loading' } });
    expect(ids(loading)).toEqual(['summary', 'summary-loading']); expect(by(loading, 'summary-loading')!.props.accessibilityLiveRegion).toBe('polite');
    const error = render({ view: { kind: 'error' }, onRetry: noop, online: true }); const e = by(error, 'summary-error')!;
    expect(ids(error)).toEqual(['summary', 'summary-error', 'summary-retry']); expect(e.props.accessibilityRole === 'alert' || e.props.accessibilityLiveRegion === 'assertive').toBe(true); expect(pageText(error)).toContain('This did not load. Try again');
    expect(by(error, 'summary-retry')!.props.accessibilityRole).toBe('button'); expect(by(error, 'summary-retry')!.text).toBe('Try again');
    const offline = pageText(render({ view: { kind: 'offline' }, onRetry: noop }));
    expect(offline).toContain('Needs a connection'); expect(offline).not.toMatch(/saved copy/i);
  });
  it('STORY-132 STORY-028 no reports, and reports with nothing to show, are two different sentences', () => {
    expect(ids(render({ view: { kind: 'empty' } }))).toEqual(['summary', 'summary-empty']); expect(pageText(render({ view: { kind: 'empty' } }))).toContain('No reports yet');
    expect(ids(render({ view: { kind: 'empty_read' } }))).toEqual(['summary', 'summary-empty-read']); expect(pageText(render({ view: { kind: 'empty_read' } }))).toContain('No results to show');
  });
  it('STORY-132 STORY-028 AC-7 only waiting values: how many, and a line that opens them only with the right to check; else who will', () => {
    const may = render({ view: { kind: 'waiting', count: 3 }, waiting: { canConfirm: true, onCheck: noop } });
    expect(pageText(may)).toContain('3 values to check'); expect(by(may, 'summary-waiting-check')!.text).toBe('3 values to check'); expect(pageText(may).split('to check'), 'said once').toHaveLength(2); expect(pageText(may)).not.toMatch(/no results yet/i);
    expect(by(render({ view: { kind: 'waiting', count: 3 } }), 'summary-waiting-check')).toBeUndefined();
    const not = render({ view: { kind: 'waiting', count: 1 }, waiting: { canConfirm: false, by: 'Olive Owner' } });
    expect(pageText(not)).toContain('1 value to check'); expect(by(not, 'summary-waiting-by')!.text).toBe('Waiting for Olive Owner to check them.'); expect(by(not, 'summary-waiting-check')).toBeUndefined();
  });
  it('STORY-132 STORY-028 AC-7 a waiting value is nowhere on the page, seen or heard, and how many wait is said', () => {
    const h = render({ view: content([fine('MCV', '86', '2026-06-14', 'fL'), high('LDL_C', '987', '2026-06-14', 'mg/dL', { verification_status: 'pending' })]), onOpenCard: noop });
    expect(h).not.toContain('987'); expect(by(h, 'summary-card-LDL_C')).toBeUndefined(); expect(pageText(h)).toMatch(/1 more to check/);
  });
  it('STORY-132 STORY-028 AC-7 a result whose report was deleted says so, and no other', () => {
    const h = render({ view: content([high('LDL_C', '190', '2026-06-14', 'mg/dL', { source_deleted: true }), fine('MCV', '86', '2026-06-14', 'fL')]), onOpenCard: noop });
    expect(pageText(h).split('Source deleted')).toHaveLength(2); expect(String(by(h, 'summary-card-LDL_C')!.props.accessibilityLabel).toLowerCase()).toContain('source deleted'); expect(String(by(h, 'summary-card-MCV')!.props.accessibilityLabel).toLowerCase()).not.toContain('source deleted');
  });
  it('STORY-132 a row is one stop for TalkBack, a button with the whole sentence, and everything drawn in it is hidden from TalkBack', () => {
    const view = content([val('LDL_C', '130', '2026-06-14', { verification_status: 'auto_accepted' })]);
    const h = render({ view, onOpenCard: noop }); const card = by(h, 'summary-card-LDL_C')!;
    expect(card.props).toMatchObject({ accessibilityRole: 'button', accessibilityLabel: cardLabel((view as Extract<SummaryView, { kind: 'content' }>).summary.outAll[0]!) });
    expect(card.props.importantForAccessibility).toBeUndefined();
    const inner = elements(h).find((e) => e.at > card.at)!;
    expect(inner.props.importantForAccessibility).toBe('no-hide-descendants');
    const end = h.indexOf('</button>', card.at);
    for (const e of elements(h).filter((x) => x.at > card.at && x.at < end)) { expect(e.props.accessible, e.id ?? e.kind).not.toBe(true); expect(e.props.accessibilityRole, e.id ?? e.kind).toBeUndefined(); }
  });
});

describe('STORY-132 STORY-028 a converted number on Home says what the paper says', () => {
  const draw = (rows: Parameters<typeof content>[0], calm = false) => renderToString(<I18nextProvider i18n={i18n}><LookSizes calm={calm}><SummaryRegion look={calm ? 'calm' : 'standard'} view={content(rows)} onOpenCard={noop} /></LookSizes></I18nextProvider>);
  const mmol = (o: object = {}) => val('GLU_FASTING', '5.8', '2026-12-12', { unit_original: 'mmol/L', value_normalised: 104.5, unit_normalised: 'mg/dL', ref_low: 3.9, ref_high: 5.5, ref_range_text: '3.9 - 5.5', flag: null, ...o } as never);
  const note = (h: string) => elements(h).filter((e) => e.kind === 'Text' && e.text.startsWith('Report: '));
  it.each([['out of range', {}], ['in range', { value_original: '5.0', value_normalised: 90 }], ['without a range', { ref_low: null, ref_high: null, ref_range_text: null }]])('STORY-132 STORY-028 %s: in the small line under the name, whole at every size', (_w, o) => {
    const h = draw([mmol(o)]); const [n, ...more] = note(h); expect(more).toEqual([]);
    expect(n!.text).toBe(`Report: ${'value_original' in o ? '5.0' : '5.8'} mmol/L`); expect(n!.props.style).toMatchObject({ fontSize: 13, lineHeight: 16 }); expect(n!.props.numberOfLines).toBeUndefined();
  });
  it('STORY-132 rows with a note stand 8 above and below, so two notes do not run together; rows without one stay at 4', () => {
    const h = draw([mmol({ value_original: '5.0', value_normalised: 90 }), fine('MCV', '86', '2026-12-12', 'fL')]);
    expect(['GLU_FASTING', 'MCV'].map((c) => by(h, `summary-card-${c}`)!.props.style.paddingVertical)).toEqual([8, 4]);
  });
  it('STORY-132 STORY-028 another spelling of the unit, and no conversion: no note', () => {
    for (const r of [val('HGB', '11.6', '2026-12-12', { unit_original: 'gm%', flag: null } as never), val('GLU_FASTING', '105', '2026-12-12', { flag: null })]) { const h = draw([r]); expect(note(h)).toEqual([]); expect(h).not.toContain('Report: '); }
  });
  it.each([false, true])('STORY-132 STORY-028 TalkBack hears it once with the row, the unit in words (Calm: %s)', (calm) => {
    const label = String(by(draw([mmol()], calm), 'summary-card-GLU_FASTING')!.props.accessibilityLabel);
    expect(label.split('Report: 5.8 millimoles per litre')).toHaveLength(2);
  });
});

describe('STORY-132 STORY-057 whose report it is', () => {
  it('STORY-132 the person\'s name stands beside Back and is heard with it', () => {
    const report = { id: 'd', type: 'lab_report', documentDate: '2026-12-12', lab: null, doctor: null, personName: 'Asha Synthetic', adder: { kind: 'you' }, addedOn: '2026-12-13', pages: 1, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };
    const h = renderToString(<I18nextProvider i18n={i18n}><LookSizes calm={false}><ReportScreen report={report as never} status="idle" online onBack={noop} onRetry={noop} onPage={noop} /></LookSizes></I18nextProvider>);
    const back = by(h, 'report-back')!;
    expect(back.text).toContain('Asha Synthetic'); expect([back.props.accessibilityLabel, back.props.accessibilityHint].join(', ')).toContain('Asha Synthetic');
  });
});
