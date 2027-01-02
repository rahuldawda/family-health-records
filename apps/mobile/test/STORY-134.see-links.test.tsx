// STORY-134 (clinical decisions of 2 January 2027, 2 and 4), Android: the way from a value to its paper. On a test's page every date is a link, the newest one too; on Home "Not sure, see the report" is, and so is a result
// that has no chart. A deleted report has none. The "?" says what a hollow mark means.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { buildSeries, rowsById, seriesInfo, type ChartRow } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';
import { content, fine, high, val } from './helpers/summary-fixtures.ts';

const i18n = createI18n({ locale: 'en-IN' });
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', async (load) => ({ ...(await load<typeof import('react-i18next')>()), useTranslation: () => ({ t: i18n.t, i18n: {} }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', Modal: 'Modal', ScrollView: 'ScrollView', StyleSheet: { create: <T,>(s: T) => s, flatten: (s: unknown) => s }, Platform: { OS: 'android' }, AccessibilityInfo: { setAccessibilityFocus: () => {} }, findNodeHandle: () => null, useColorScheme: () => 'light', useWindowDimensions: () => ({ width: 412, height: 915, scale: 1, fontScale: 1 }), BackHandler: { addEventListener: () => ({ remove() {} }) }, Keyboard: {} }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('react-native-svg', () => Object.fromEntries(['default', 'Svg', 'Path', 'Circle', 'Line', 'Rect', 'G', 'Text', 'Defs', 'LinearGradient', 'Stop', 'ClipPath', 'Polygon', 'Polyline'].map((n) => [n, n === 'default' ? 'Svg' : n])));
const { LookTest } = await import('../src/trends/LookTest.tsx');
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');

let tree: (Node | string)[] = [];
const el = (id: string) => byTestId(tree, id);
const words = (id: string) => textOf(el(id)!.children).trim();
const press = (id: string) => (el(id)!.props.onPress as () => void)();
const row = (id: string, taken_on: string, text: string, o: Partial<ChartRow> = {}): ChartRow => ({ ...val('HGB', text, taken_on, { unit: 'g/dL', ref_low: 12, ref_high: 15, ref_range_text: '12 - 15', flag: null, ...o }), id });
beforeEach(() => { resetRender(); });

describe('STORY-134 the dates of a test lead to their reports', () => {
  const ROWS = [row('v1', '2025-05-21', '12.4', { source_deleted: true }), row('v2', '2026-06-14', '11.9'), row('v3', '2026-12-12', '11.6')];
  const opened = vi.fn(); const seen = vi.fn();
  const draw = async () => { const s = buildSeries(ROWS)[0]!; const by = rowsById(ROWS); tree = await renderSettled(<LookTest series={s} info={seriesInfo(s, by)} rows={by} onOpen={opened} onSee={(id) => seen(id)} />); };
  beforeEach(() => { opened.mockClear(); seen.mockClear(); });
  it('STORY-134 the newest date and the older ones have a small arrow, are links of 48, and say where they lead', async () => {
    await draw();
    for (const [id, v, date] of [['trend-latest-date', 'v3', '12 Dec 2026'], ['trend-row-date-v2', 'v2', '14 Jun 2026']] as const) {
      expect(words(id)).toBe(date); expect(el(id)!.props).toMatchObject({ accessibilityRole: 'link', accessibilityLabel: `See on report: Hemoglobin, ${date}` });
      expect((el(id)!.props.style as { minHeight: number }).minHeight).toBeGreaterThanOrEqual(48);
      // a small arrow right after the date, not heard, and no underline (clinical review, 2 January 2027)
      const [text, arrow] = el(id)!.children as Node[];
      expect(JSON.stringify(text!.props.style)).not.toContain('underline'); expect(arrow!.props).toMatchObject({ importantForAccessibility: 'no-hide-descendants' }); expect((arrow!.props.style as { marginLeft: number }).marginLeft).toBe(0);
      press(id); expect(seen).toHaveBeenLastCalledWith(v);
    }
    expect(opened).not.toHaveBeenCalled();
  });
  it('STORY-134 the date is a stop of its own beside the value, which opens the details as before', async () => {
    await draw(); expect(byTestId(el('trend-row-v2')!.children, 'trend-row-date-v2')).toBeNull(); expect(byTestId(el('trend-latest')!.children, 'trend-latest-date')).toBeNull();
    press('trend-row-v2'); expect(opened).toHaveBeenLastCalledWith('v2'); press('trend-latest'); expect(opened).toHaveBeenLastCalledWith('v3');
  });
  it('STORY-134 a deleted report: "Source deleted", and the date is plain text; so is every date where no page can be opened', async () => {
    await draw(); expect(el('trend-row-date-v1')!.type).toBe('Text'); expect(textOf(el('trend-row-v1')!.children)).toContain('Source deleted');
    resetRender(); const s = buildSeries(ROWS)[0]!; const by = rowsById(ROWS); tree = await renderSettled(<LookTest series={s} info={seriesInfo(s, by)} rows={by} onOpen={opened} />); expect(el('trend-latest-date')!.type).toBe('Text');
  });
});

describe('STORY-134 Home: the results without an answer lead to the paper', () => {
  const page = vi.fn((_s: unknown, _o: unknown) => null); const opened = vi.fn();
  const signed = (o: Partial<ChartRow> = {}) => ({ ...val('CREAT', '5', '2026-12-12', { ref_low: 3, ref_high: 10, ref_range_text: '3 - 10', flag: null, ...o }), value_original: '<5', value_normalised: null, unit_normalised: null });
  const draw = async (rows: ChartRow[]) => { tree = await renderSettled(<SummaryRegion view={content(rows)} onOpenCard={opened} page={page} />); };
  beforeEach(() => { page.mockClear(); opened.mockClear(); });
  it('STORY-134 "Not sure, see the report" is a link of its own under its row, and opens the page of the report; the row still opens the test', async () => {
    await draw([signed(), fine('MCV', '86', '2026-12-12', 'fL')]);
    expect(el('summary-see-CREAT')!.props.accessibilityRole).toBe('link'); expect(String(el('summary-see-CREAT')!.props.accessibilityLabel)).toMatch(/^Not sure, see the report, Creatinine.*, 12 Dec 2026$/);
    press('summary-card-CREAT'); expect(opened).toHaveBeenCalledWith('CREAT');
    press('summary-see-CREAT'); await draw([signed(), fine('MCV', '86', '2026-12-12', 'fL')]);
    expect(page.mock.calls[0]![0]).toMatchObject({ documentId: 'd-1', pageNo: 1 });
  });
  it('STORY-134 a result that has no chart leads to its paper as a whole row', async () => {
    const view = content([fine('MCV', '86', '2026-12-12', 'fL')]); if (view.kind !== 'content') throw new Error('no content');
    for (const c of view.summary.all ?? view.summary.latestAll) c.noTrend = true;
    tree = await renderSettled(<SummaryRegion view={view} onOpenCard={opened} page={page} />);
    expect(el('summary-card-MCV')!.props).toMatchObject({ accessibilityRole: 'link', accessibilityHint: 'See on report' });
    press('summary-card-MCV'); tree = await renderSettled(<SummaryRegion view={view} onOpenCard={opened} page={page} />); expect(page).toHaveBeenCalled(); expect(opened).not.toHaveBeenCalled();
  });
  it('STORY-134 a deleted report has no link, and a result with a chart opens its test', async () => {
    await draw([signed({ source_deleted: true }), high('LDL_C', '190', '2026-12-12')]);
    expect(el('summary-see-CREAT')).toBeNull(); expect(el('summary-card-CREAT')!.props.accessibilityRole).not.toBe('link');
    press('summary-card-LDL_C'); expect(opened).toHaveBeenCalledWith('LDL_C'); expect(page).not.toHaveBeenCalled();
  });
  it('STORY-134 the "?" says what a hollow mark means; the word "Unverified" stands on every row nobody checked', async () => {
    await draw([high('LDL_C', '190', '2026-12-12', 'mg/dL', { verification_status: 'auto_accepted' }), high('TSH', '9', '2026-12-12', 'uIU/mL', { verification_status: 'auto_accepted' })]);
    for (const c of ['LDL_C', 'TSH']) expect(textOf(el(`summary-card-${c}`)!.children)).toContain('Unverified');
    press('summary-bars-help'); await draw([high('LDL_C', '190', '2026-12-12')]); expect(words('summary-bars-text')).toContain('A hollow mark means that nobody has checked the value yet.');
  });
});
