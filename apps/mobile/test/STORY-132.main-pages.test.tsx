// STORY-132 (components.md section 13), Android: Trends has no row of buttons above its tests, a group leads to its chart; one result has no small chart; the pages of a report say that they are pages.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { buildSeries, type ChartRow } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';
import { val } from './helpers/summary-fixtures.ts';

const i18n = createI18n({ locale: 'en-IN' });
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', async (load) => ({ ...(await load<typeof import('react-i18next')>()), useTranslation: () => ({ t: i18n.t, i18n: {} }) }));
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub as Record<string, unknown>;
  const plain: Record<string, unknown> = { View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', Modal: 'Modal', useWindowDimensions: () => ({ width: 390, height: 844, scale: 1, fontScale: 1 }) };
  return new Proxy(stub, { get: (t, k: string) => plain[k] ?? t[k], has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', () => Object.fromEntries(['Svg', 'Path', 'Circle', 'Rect', 'G', 'Text', 'Line'].map((n) => [n, n])));
const { TrendsTab } = await import('../src/trends/TrendsTab.tsx');
const { TrendScreen } = await import('../src/trends/TrendScreen.tsx');
const { WhoseButton } = await import('../src/person/PersonSheet.tsx');
const { PageEntries } = await import('../src/reports/PageEntries.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const { ScaleProvider } = await import('../src/kit.tsx');

let tree: (Node | string)[] = [];
const no = () => {};
const el = (id: string) => byTestId(tree, id);
const nodes = (list: (Node | string)[], f: (n: Node) => boolean): Node[] => list.flatMap((n) => (typeof n === 'string' ? [] : [...(f(n) ? [n] : []), ...nodes(n.children, f)]));
const draw = async (e: React.ReactElement, calm = false) => { tree = await renderSettled(<LookSizes calm={calm}><ScaleProvider scale={calm ? 'calm' : 'standard'}>{e}</ScaleProvider></LookSizes>); };
const v = (code: string, on: string, text: string): ChartRow => ({ ...val(code, text, on, { flag: null }), id: `${code}-${on}` });
const rows = [v('LDL_C', '2025-01-01', '120'), v('LDL_C', '2026-01-01', '110'), v('HDL_C', '2026-01-01', '50'), v('TSH', '2026-01-01', '2'), v('HGB', '2026-01-01', '13')];
const opened = vi.fn();
const trends = (calm = false) => draw(<TrendsTab calm={calm} series={buildSeries(rows)} rows={rows} query="" onQuery={no} onOpenTest={no} onOpenPreset={opened} onMore={no} emptyKind="none" />, calm);
beforeEach(() => { resetRender(); opened.mockClear(); });

describe('STORY-132 Trends', () => {
  it('STORY-132 STORY-026 the heading of a group opens the chart of its tests and has the small arrow right after it; no row of buttons', async () => {
    await trends();
    expect(el('trends-presets')).toBeNull();
    const head = el('trends-preset-cholesterol')!;
    expect(head.props).toMatchObject({ accessibilityRole: 'button', accessibilityLabel: 'Cholesterol' }); expect((head.props.style as { minHeight: number }).minHeight).toBe(48);
    expect(textOf(el('trends-group-cholesterol')!.children)).toBe('Cholesterol'); expect(nodes(head.children, (n) => n.type === 'Svg')).toHaveLength(1);
    (head.props.onPress as (e?: unknown) => void)(); expect(opened).toHaveBeenCalledWith('cholesterol');
  });
  it('STORY-132 a group with one test, or without a chart of its own, has a plain heading', async () => {
    await trends();
    for (const k of ['thyroid', 'bloodCount']) { expect(el(`trends-preset-${k}`), k).toBeNull(); expect(el(`trends-group-${k}`), k).not.toBeNull(); }
  });
  it('STORY-132 one result is no trend: no small chart, and its room stays so that the numbers keep their column', async () => {
    await trends();
    const drawn = (code: string) => nodes(el(`trends-row-${code}`)!.children, (n) => n.type === 'Svg' && Number(n.props.width) > 30).length;
    expect([drawn('LDL_C'), drawn('HDL_C')]).toEqual([1, 0]);
    expect(nodes(el('trends-row-HDL_C')!.children, (n) => (n.props.style as { width?: number } | undefined)?.width === 100)).toHaveLength(1);
  });
  it('STORY-132 Calm keeps its buttons', async () => { await trends(true); expect(el('trends-presets')).not.toBeNull(); expect(el('trends-preset-cholesterol')).not.toBeNull(); });
});

describe('STORY-132 the page of a test', () => {
  it('STORY-132 STORY-058 the button that changes the person stands beside Back, which then has no word', async () => {
    const page = (whose?: React.ReactNode) => draw(<TrendScreen plan={{ kind: 'test', code: 'HGB' }} series={buildSeries(rows)} rows={rows} personId="p" person={{ name: 'Asha Synthetic', isYou: true }} whose={whose} calm={false} online onBack={no} onOpenOwn={no} read={async () => ({ ok: true, rows }) as never} loadDocs={async () => []} />);
    await page(<WhoseButton name="Asha Synthetic" expanded={false} onOpen={no} />);
    const line = nodes(tree, (n) => n.children.some((x) => typeof x !== 'string' && x.props.testID === 'trend-back'))[0]!;
    expect((line.props.style as { flexDirection: string }).flexDirection).toBe('row'); expect(nodes(line.children, (n) => n.props.testID === 'whose-button')).toHaveLength(1);
    expect(textOf(el('trend-back')!.children).trim()).toBe(''); expect(textOf(line.children).trim()).toBe('Asha Synthetic');
  });
});

describe('STORY-132 the pages of a report', () => {
  it('STORY-132 each page is a button with the sign of a file and "Page 1 of 3"', async () => {
    const page = vi.fn(); await draw(<PageEntries pages={3} onPage={page} />);
    expect([1, 2, 3].map((n) => textOf(el(`report-page-link-${n}`)!.children).trim())).toEqual(['Page 1 of 3', 'Page 2 of 3', 'Page 3 of 3']);
    expect(nodes(el('report-page-link-1')!.children, (n) => n.type === 'Svg')).toHaveLength(1); (el('report-page-link-2')!.props.onPress as () => void)(); expect(page.mock.calls[0]![0]).toBe(2);
  });
});
