// STORY-026 STORY-132 (decision with the clinical specialist, 2 January 2027), Android: what the page of a test says of the range of an older result. The list and the plain cases: STORY-107.trends-range.test.tsx.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { buildSeries, rowsById, seriesInfo, type ChartRow } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';
import { noRange, val } from './helpers/summary-fixtures.ts';

const i18n = createI18n({ locale: 'en-IN' });
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', async (load) => ({ ...(await load<typeof import('react-i18next')>()), useTranslation: () => ({ t: i18n.t, i18n: {} }) }));
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub as Record<string, unknown>;
  const plain: Record<string, unknown> = { View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', Modal: 'Modal', useWindowDimensions: () => ({ width: 320, height: 640, scale: 1, fontScale: 1 }) };
  return new Proxy(stub, { get: (t, k: string) => plain[k] ?? t[k], has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', () => Object.fromEntries(['Svg', 'Path', 'Circle', 'Rect', 'G', 'Text'].map((n) => [n, n])));
const { LookTest } = await import('../src/trends/LookTest.tsx');
const { TestList } = await import('../src/trends/TrendsTab.tsx');

const hb = (id: string, on: string, text: string, o: Partial<ChartRow> = {}): ChartRow => ({ ...val('HGB', text, on, { unit: 'g/dL', ref_low: 12, ref_high: 15, ref_range_text: '12 - 15', flag: null, ...o }), id });
const none = { ref_low: null, ref_high: null, ref_range_text: null };
let tree: (Node | string)[] = [];
const el = (id: string) => byTestId(tree, id);
const words = (id: string) => (el(id) ? textOf(el(id)!.children).replace(/\s+/g, ' ').trim() : null);
const said = (id: string) => String(el(id)!.props.accessibilityLabel);
const page = async (rows: ChartRow[]) => { const s = buildSeries(rows)[0]!; const by = rowsById(rows); tree = await renderSettled(<LookTest series={s} info={seriesInfo(s, by)} rows={by} onOpen={() => {}} />); };
beforeEach(() => { resetRender(); });

describe('STORY-026 STORY-132 the range under an older result', () => {
  it('STORY-026 the status is the one of the row\'s own report, and the words on screen are not a second stop for TalkBack', async () => {
    await page([hb('a', '2024-01-01', '11.4', { ref_low: 11, ref_high: 14, ref_range_text: '11 - 14' }), hb('b', '2025-01-01', '12.5'), hb('c', '2026-01-01', '12.6')]);
    expect(words('trend-row-range-a')).toBe('11 to 14'); expect(words('trend-row-range-b')).toBeNull();
    expect(el('trend-row-range-a')!.props.importantForAccessibility).toBe('no'); expect(said('trend-row-a')).toMatch(/11.*14/);
    expect(textOf(el('trend-row-a')!.children)).toContain('In range'); // 11.4 is under the 12 of the latest report
  });
  it('STORY-026 a report that printed H or L and no range says "No range on report" under the date, and TalkBack hears it', async () => {
    await page([hb('b', '2025-01-01', '16.5', { ...none, flag: 'H' }), hb('c', '2026-01-01', '12.6')]);
    expect(words('trend-row-range-b')).toBe('No range on report'); expect(said('trend-row-b')).toMatch(/High.*No range on report$/);
  });
  it('STORY-026 a range in another unit is shown as printed, with its unit', async () => {
    const glu = (id: string, on: string, o: Partial<ChartRow>): ChartRow => ({ ...val('GLU_FASTING', '90', on, { ref_low: 70, ref_high: 100, ref_range_text: '70 - 100', flag: null, ...o }), id });
    await page([glu('a', '2024-01-01', { value_original: '5.0', unit_original: 'mmol/L', ref_low: 3.9, ref_high: 6.1, ref_range_text: '3.9 - 6.1' }), glu('b', '2026-01-01', {})]);
    expect(words('trend-row-range-a')).toBe('3.9 to 6.1 mmol/L');
    // STORY-132: the number is converted, so the page also says what the paper printed; heard with the row, and nothing of it under a number the paper printed itself
    expect(words('trend-row-reported-a')).toBe('Reported as 5.0 mmol/L'); expect(said('trend-row-a')).toContain('Reported as 5.0 mmol/L'); expect(el('trend-latest-reported')).toBeNull();
  });
  it('STORY-132 the newest number says it too when it is converted, and the rows keep one height', async () => {
    const glu = (id: string, on: string, o: Partial<ChartRow> = {}): ChartRow => ({ ...val('GLU_FASTING', '90', on, { ref_low: 70, ref_high: 100, ref_range_text: '70 - 100', flag: null, ...o }), id });
    const mmol = { value_original: '5.8', value_normalised: 104, unit_original: 'mmol/L', ref_low: 3.9, ref_high: 6.1, ref_range_text: '3.9 - 6.1' };
    await page([glu('a', '2024-01-01'), glu('b', '2025-01-01', mmol), glu('c', '2026-01-01', mmol)]);
    expect(words('trend-latest-reported')).toBe('Reported as 5.8 mmol/L'); expect(said('trend-latest')).toContain('Reported as 5.8 mmol/L');
    const heights = el('trend-table-1')!.children.map((n) => (typeof n === 'string' ? 0 : (n.props.style as { minHeight: number }).minHeight)); expect(heights).toEqual([64, 64]);
    expect(el('trend-row-reported-a')).toBeNull();
  });
  it('STORY-026 two reports of one day with different ranges: both are listed, each with its own status; the High one is at the top, the other says its own range', async () => {
    await page([hb('a', '2026-01-01', '15.4'), hb('b', '2026-01-01', '15.4', { ref_high: 16, ref_range_text: '12 - 16' })]);
    expect(words('trend-latest-range')).toBe('12 to 15'); expect(textOf(el('trend-latest')!.children)).toContain('High');
    expect(textOf(el('trend-row-b')!.children)).toContain('In range'); expect(words('trend-row-range-b')).toBe('12 to 16'); expect(el('trend-row-a')).toBeNull();
  });
  it('STORY-026 a value on the limit: "up to 15" beside In range, "under 15" beside High', async () => {
    const one = { ref_low: null, ref_high: 15 };
    await page([hb('a', '2025-01-01', '15', { ...one, ref_range_text: '< 15' }), hb('b', '2026-01-01', '15', { ...one, ref_range_text: 'up to 15' })]);
    expect(words('trend-latest-range')).toBe('up to 15'); expect(textOf(el('trend-latest')!.children)).toContain('In range'); expect(said('trend-latest')).toContain('up to 15');
    expect(words('trend-row-range-a')).toBe('under 15'); expect(textOf(el('trend-row-a')!.children)).toContain('High'); expect(said('trend-row-a')).toContain('under 15');
  });
  it('STORY-026 on the Trends list a test without a range has no room between lines in its small chart', async () => {
    // two results each: one alone has no small chart (STORY-132)
    const rows = [hb('a', '2025-01-01', '12.4'), hb('b', '2026-01-01', '12.6'), { ...noRange('ESR', '7', '2025-01-01', 'mm/hr'), id: 'd' }, { ...noRange('ESR', '8', '2026-01-01', 'mm/hr'), id: 'e' }];
    tree = await renderSettled(<TestList series={buildSeries(rows)} rows={rows} query="" calm={false} onOpenTest={() => {}} />);
    const rects = (n: Node): number => (n.type === 'Rect' ? 1 : 0) + n.children.reduce((s, c) => s + (typeof c === 'string' ? 0 : rects(c)), 0);
    expect(rects(el('trends-row-ESR')!)).toBe(0); expect(rects(el('trends-row-HGB')!)).toBe(1);
  });
});
