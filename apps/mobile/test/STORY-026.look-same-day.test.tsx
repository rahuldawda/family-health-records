// STORY-026 AC-4 in the new look (STORY-132), Android: two results of one day are one place to press in the chart, and it opens both. A button for each would cover the other (round 1 of the flows, 2 January 2027).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { buildSeries, rowsById, seriesInfo, type ChartRow } from '@fhr/core';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';
import { val } from './helpers/summary-fixtures.ts';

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

const glu = (id: string, on: string, text: string): ChartRow => ({ ...val('GLU_FASTING', text, on, { unit: 'mg/dL', ref_low: 70, ref_high: 100, ref_range_text: '70 - 100', flag: null }), id });
const ROWS = [glu('v0', '2025-03-01', '96'), glu('v1', '2026-03-14', '108'), glu('v2', '2026-03-14', '112'), glu('v3', '2026-12-12', '99')];
let tree: (Node | string)[] = [];
const opened = vi.fn();
const el = (id: string) => byTestId(tree, id);
const draw = async () => { const s = buildSeries(ROWS)[0]!; const by = rowsById(ROWS); tree = await renderSettled(<LookTest series={s} info={seriesInfo(s, by)} rows={by} onOpen={opened} />); };
const box = (id: string) => el(id)!.props.style as { left: number; top: number; width: number; height: number };
beforeEach(() => { resetRender(); opened.mockClear(); });

describe('STORY-026 AC-4 two results of one day in the chart of the look', () => {
  it('STORY-026 AC-4 the day is one button that opens both results, and says both', async () => {
    await draw();
    const day = el('trend-stack-1-2026-03-14')!;
    (day.props.onPress as () => void)(); expect(opened).toHaveBeenLastCalledWith('v1', 'v2');
    expect(day.props.accessibilityRole).toBe('button');
    for (const words of ['108', '112']) expect(String(day.props.accessibilityLabel)).toContain(words);
    for (const id of ['trend-point-v1', 'trend-point-v2']) expect(el(id), id).toBeNull();
    expect(box('trend-stack-1-2026-03-14').width).toBeGreaterThanOrEqual(48); expect(box('trend-stack-1-2026-03-14').height).toBeGreaterThan(48);
  });
  it('STORY-026 AC-4 a day with one result opens that one; in the list each result has its own row', async () => {
    await draw();
    (el('trend-point-v3')!.props.onPress as () => void)(); expect(opened).toHaveBeenLastCalledWith('v3');
    (el('trend-row-v1')!.props.onPress as () => void)(); expect(opened).toHaveBeenLastCalledWith('v1');
    (el('trend-row-v2')!.props.onPress as () => void)(); expect(opened).toHaveBeenLastCalledWith('v2');
  });
});
