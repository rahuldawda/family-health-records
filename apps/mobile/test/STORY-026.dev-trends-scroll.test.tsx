// STORY-026, Android (developer test): a trend page opens at its top, and Back returns the list to the row that was pressed. React keeps one scroll area for the list and the trend, so both must be scrolled.
// Plain Node, no device: a tiny renderer runs the real TrendsPage (in the real CalmShell for Calm); the test gives the positions and records the scrolls and the TalkBack focus. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import type { ChartRow } from '@fhr/core';

type Cell = { v?: unknown; deps?: unknown[] | undefined };
const h = vi.hoisted(() => ({
  cells: new Map<string, Cell[]>(), path: '', at: 0, ctx: new Map<unknown, unknown>(), effects: [] as (() => void)[], dirty: false,
  focused: [] as string[], tags: [] as string[], backs: [] as (() => boolean)[], fromHome: null as { code: string } | null, codes: ['LDL_C', 'HDL_C'],
}));
const cell = (init: () => Cell): Cell => { const list = h.cells.get(h.path) ?? []; h.cells.set(h.path, list); return (list[h.at++] ??= init()); };
const changed = (a: unknown[] | undefined, b: unknown[] | undefined) => !a || !b || a.some((x, i) => !Object.is(x, b[i]));

vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useState: (init: unknown) => { const c = cell(() => ({ v: typeof init === 'function' ? (init as () => unknown)() : init })); return [c.v, (n: unknown) => { const next = typeof n === 'function' ? (n as (x: unknown) => unknown)(c.v) : n; if (!Object.is(next, c.v)) { c.v = next; h.dirty = true; } }]; },
  useRef: (init: unknown) => cell(() => ({ v: { current: init } })).v,
  useCallback: (f: unknown) => f,
  useMemo: (make: () => unknown, deps?: unknown[]) => { const c = cell(() => ({})); if (changed(c.deps, deps)) { c.v = make(); c.deps = deps; } return c.v; },
  useContext: (c: { _currentValue: unknown }) => (h.ctx.has(c) ? h.ctx.get(c) : c._currentValue),
  useSyncExternalStore: (subscribe: (on: () => void) => unknown, get: () => unknown) => { cell(() => ({ v: subscribe(() => { h.dirty = true; }) })); return get(); },
  useEffect: (fn: () => void, deps?: unknown[]) => { const c = cell(() => ({})); if (changed(c.deps, deps)) h.effects.push(fn); c.deps = deps; },
}));
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', TextInput: 'TextInput', Modal: 'Modal',
  StyleSheet: { create: <T,>(s: T) => s, hairlineWidth: 1 },
  BackHandler: { addEventListener: (_: string, f: () => boolean) => { h.backs.push(f); return { remove: () => { h.backs = h.backs.filter((x) => x !== f); } }; } },
  // a node handle is a number: here, the place of the node's testID in `tags`
  AccessibilityInfo: { setAccessibilityFocus: (n: number) => { h.focused.push(h.tags[n - 1]!); } }, findNodeHandle: (n: { id: string }) => h.tags.push(n.id),
  useWindowDimensions: () => ({ width: 360, height: 640, scale: 2, fontScale: 1 }),
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native-svg', () => ({ default: 'Svg', Svg: 'Svg', Path: 'Path', Rect: 'Rect', G: 'G', Text: 'SvgText', Circle: 'Circle' }));
// the kit's two pressable rows hand their node to `focusRef`, as the real ones do
vi.mock('../src/kit.tsx', () => {
  const row = (p: { testID?: string; onPress: () => void; focusRef?: (n: unknown) => void; children?: ReactNode }) => <Pressable testID={p.testID} onPress={p.onPress} ref={p.focusRef as never}>{p.children}</Pressable>;
  const Pressable = 'Pressable' as unknown as (p: Record<string, unknown>) => ReactElement;
  return { useColors: () => ({}), useScale: () => ({ calm: false, title: {}, heading: { lineHeight: 20 }, body: {}, label: {}, gap: { top: 8, section: 32 } }), BackButton: 'Pressable', Banner: 'View', Body: 'Text', Button: row, NavRow: row, Group: 'View', Heading: 'Text', Title: 'Text' };
});
vi.mock('../src/CalmIcons.tsx', () => ({ CalmIcon: 'View' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'View' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'View', PersonLoadState: 'View' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/reports/SeeOnReport.tsx', () => ({ SeeOnReport: 'SeeOnReport' }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { correctedIds: async () => new Set<string>() } }));
vi.mock('../src/trends/TrendScreen.tsx', () => ({ TrendScreen: 'TrendScreen' }));
vi.mock('../src/summary/trend-entry.ts', () => ({ peekTrendEntry: () => h.fromHome, clearTrendEntry: () => {} }));
const value = (id: string, code: string, v: number): ChartRow => ({ id, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: code, value_normalised: v, unit_normalised: 'mg/dL', value_original: String(v), unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false });
vi.mock('../src/trends/chart-api.ts', () => ({ chartApi: { chartValues: async () => ({ ok: true, rows: h.codes.map((c, i) => value(`v-${i + 1}`, c, 142)) }) }, documentApi: { waitingCount: async () => ({ ok: true, reports: 1, waiting: 0 }), documentInfo: async () => ({ ok: true, docs: [] }) } }));

const { TrendsPage } = await import('../src/trends/TrendsPage.tsx');
const { CalmShell } = await import('../src/CalmShell.tsx');

interface Node { path: string; type: string; props: Record<string, any>; children: Node[] }
let scrolls: number[] = [];
const handles = new Map<string, Record<string, unknown>>();
/** Where each pressable row sits in the scrolled content, by testID. */
let rowAt: Record<string, number> = {};
const content = { id: 'content' };
/** As React does with a callback ref: told `null` when its element is drawn again or has left the screen. */
let attached: (() => void)[] = [];

function walk(el: ReactNode, path: string): Node[] {
  if (el === null || typeof el !== 'object') return [];
  if (Array.isArray(el)) return el.flatMap((x, i) => walk(x, `${path}.${(x as ReactElement | null)?.key ?? i}`));
  const { type, props } = el as ReactElement<Record<string, any>>;
  const t = type as any;
  if (typeof t === 'string') {
    const here = `${path}/${t}:${(el as ReactElement).key ?? ''}`;
    const node: Node = { path: here, type: t, props, children: walk(props.children as ReactNode, `${here}>`) };
    const id = String(props.testID ?? here);
    const hd = handles.get(here) ?? {
      id,
      scrollTo: (o: { y: number }) => { scrolls.push(o.y); },
      getInnerViewRef: () => content,
      measureLayout: (to: unknown, done: (x: number, y: number, w: number, hh: number) => void, fail: () => void) => { if (to === content && id in rowAt) done(0, rowAt[id]!, 300, 72); else fail(); },
    };
    handles.set(here, hd);
    // `ref` is an ordinary prop from React 19 on
    const ref = (el as ReactElement<Record<string, any>>).props.ref;
    if (typeof ref === 'function') { ref(hd); attached.push(() => ref(null)); } else if (ref) ref.current = hd;
    return [node];
  }
  if (typeof t === 'symbol') return walk(props.children as ReactNode, `${path}>`);
  if (typeof t === 'object' && t.$$typeof === Symbol.for('react.context')) {
    const had = h.ctx.has(t); const old = h.ctx.get(t); h.ctx.set(t, props.value);
    const out = walk(props.children as ReactNode, `${path}>`);
    if (had) h.ctx.set(t, old); else h.ctx.delete(t);
    return out;
  }
  const mine = `${path}/${t.displayName ?? t.name}`;
  h.path = mine; h.at = 0;
  return walk((typeof t === 'function' ? t(props) : t.render(props, props.ref ?? null)) as ReactNode, mine);
}
let root: ReactElement;
let tree: Node[] = [];
async function draw() {
  for (let i = 0; i < 20; i++) {
    h.dirty = false; for (const detach of attached.splice(0)) detach(); tree = walk(root, 'root');
    for (const f of h.effects.splice(0)) f();
    await new Promise((done) => setTimeout(done, 0));
    if (!h.dirty && !h.effects.length) return;
  }
}
const find = (p: (n: Node) => boolean, nodes: Node[] = tree): Node | null => { for (const n of nodes) { if (p(n)) return n; const f = find(p, n.children); if (f) return f; } return null; };
const byId = (id: string) => { const n = find((x) => x.props.testID === id); if (!n) throw new Error(`no ${id}`); return n; };
const trend = () => find((n) => n.type === 'TrendScreen')!;
const press = async (id: string) => { (byId(id).props.onPress as () => void)(); await draw(); await layout(); };
const act = async (f: () => void) => { f(); await draw(); await layout(); };
/** What Android reports once a new screen is measured: the page inside the shell, then the list. */
const PAGE_Y = 300; const VIEW_HEIGHT = 500;
async function layout() {
  const each = (n: Node) => {
    if (typeof n.props.onLayout === 'function') n.props.onLayout({ nativeEvent: { layout: { y: n.props.testID === 'trends-scroll' && n.props.scrollEnabled !== false ? 0 : PAGE_Y, height: VIEW_HEIGHT } } });
    n.children.forEach(each);
  };
  tree.forEach(each);
  await draw();
  await new Promise((done) => setTimeout(done, 120)); // TalkBack focus follows the scroll a moment later
}

const choice = { resolve: () => ({ personId: 'p-1' }) } as never;
const token = async () => 'token';
const reportApi = {} as never;
const page = (look: 'standard' | 'calm') => <TrendsPage look={look} choice={choice} token={token} online reportApi={reportApi} />;
const standard = page('standard');
const calm = <CalmShell tab="trends" onTab={() => {}} onSettings={() => {}} largeText={false}>{page('calm')}</CalmShell>;
const calmLarge = <CalmShell tab="trends" onTab={() => {}} onSettings={() => {}} largeText>{page('calm')}</CalmShell>;
async function show(el: ReactElement) { root = el; await draw(); await layout(); }

beforeEach(() => { h.cells.clear(); h.ctx.clear(); h.effects.length = 0; h.focused = []; h.tags = []; h.backs = []; h.fromHome = null; h.codes = ['LDL_C', 'HDL_C']; handles.clear(); attached = []; scrolls = []; rowAt = {}; });

describe('STORY-026 Android: a trend opens at its top, Back returns to the pressed row', () => {
  it('STORY-026 Standard: a test low in the list opens at the top, and Back brings its row', async () => {
    await show(standard);
    rowAt = { 'trends-row-LDL_C': 1400 };
    await press('trends-row-LDL_C');
    expect(scrolls).toEqual([0]);
    scrolls = [];
    await act(trend().props.onBack as () => void);
    expect(scrolls).toEqual([1400 - 8]);
    expect(h.focused).toEqual(['trends-row-LDL_C']);
  });
  it('STORY-026 Standard: a row already on the first screen is returned to without hiding the title', async () => {
    await show(standard);
    rowAt = { 'trends-row-LDL_C': 200 };
    await press('trends-row-LDL_C');
    scrolls = [];
    await act(() => { expect(h.backs.at(-1)!()).toBe(true); }); // system Back
    expect(scrolls).toEqual([0]);
    expect(h.focused).toEqual(['trends-row-LDL_C']);
  });
  it('STORY-026 Calm at normal text: More tests and a row open at the top; each Back returns to what was pressed', async () => {
    await show(calm);
    rowAt = { 'trends-more': 700, 'trends-row-HDL_C': 900 };
    await press('trends-more');
    expect(scrolls).toEqual([0]);
    await press('trends-row-HDL_C');
    expect(scrolls).toEqual([0, 0]);
    scrolls = [];
    await act(trend().props.onBack as () => void);
    expect(scrolls).toEqual([900 - 8]);
    await press('trends-back');
    expect(scrolls).toEqual([900 - 8, 700 - 8]);
    expect(h.focused).toEqual(['trends-row-HDL_C', 'trends-more']);
  });
  it('STORY-026 Calm at large text: the shell scrolls to the trend page, then back to the row', async () => {
    await show(calmLarge);
    rowAt = { 'trends-preset-cholesterol': 800 };
    await press('trends-preset-cholesterol');
    expect(scrolls).toEqual([PAGE_Y]);
    scrolls = [];
    await act(trend().props.onBack as () => void);
    expect(scrolls).toEqual([800 - 8]);
    expect(h.focused).toEqual(['trends-preset-cholesterol']);
  });
  it('STORY-026 "open on its own" opens at the top, and Back still returns to the chart that was pressed first', async () => {
    await show(standard);
    rowAt = { 'trends-preset-cholesterol': 900 };
    await press('trends-preset-cholesterol');
    scrolls = [];
    await act(() => (trend().props.onOpenOwn as (c: string) => void)('LDL_C'));
    expect(scrolls).toEqual([0]);
    scrolls = [];
    await act(trend().props.onBack as () => void);
    expect(scrolls).toEqual([900 - 8]);
  });
  it('STORY-026 from a Home card at large text the shell scrolls to the trend page, not where Home was', async () => {
    h.fromHome = { code: 'LDL_C' };
    await show(calmLarge);
    expect(scrolls).toEqual([PAGE_Y]);
  });
  for (const [look, el] of [['Standard', standard], ['Calm', calm]] as const) {
    it(`STORY-026 ${look}: the pressed row is gone after Back: the title takes TalkBack focus at the top, and nothing moves later`, async () => {
      await show(el);
      if (look === 'Calm') await press('trends-more');
      rowAt = { 'trends-row-LDL_C': 1400 };
      await press('trends-row-LDL_C');
      h.codes = ['HDL_C']; // the value was moved to another test
      await act((trend().props.correct as { onSaved: () => void }).onSaved);
      scrolls = []; h.focused = [];
      await act(trend().props.onBack as () => void);
      expect(scrolls).toEqual([0]);
      expect(byId(look === 'Calm' ? 'trends-all-title' : 'trends-title').props.focusKey).toBeGreaterThan(0);
      h.codes = ['LDL_C', 'HDL_C']; // and it comes back: the old return is not waiting for it
      scrolls = [];
      await show(el);
      expect(scrolls).toEqual([]);
      expect(h.focused).toEqual([]);
    });
  }
  it('STORY-015 "See on report" lies over the chart, which keeps its place', async () => {
    await show(standard);
    await press('trends-row-LDL_C');
    scrolls = [];
    await act(() => (trend().props.onSee as (p: unknown, n: unknown) => void)({ id: 'v-1', documentId: 'd-1', pageNo: 1 }, {}));
    await act(find((n) => n.type === 'SeeOnReport')!.props.onClose as () => void);
    expect(find((n) => n.type === 'SeeOnReport')).toBeNull();
    expect(scrolls).toEqual([]);
  });
});
