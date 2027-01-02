// STORY-025 AC-4 and AC-5 (Android, design review of #113): "Go to year" and Back from a report scroll the list in both looks, the row is not left under its year heading, and the heading not under the status bar.
// Plain Node, no device: a tiny renderer runs the real CalmShell, CalmTab and ReportsContent with their effects; layouts are given by the test, scrolls are recorded. Maestro covers the device.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { gapPhone as gap } from '@fhr/ui';

type Cell = { v?: unknown; deps?: unknown[] | undefined };
const h = vi.hoisted(() => ({ cells: new Map<string, Cell[]>(), path: '', at: 0, ctx: new Map<unknown, unknown>(), effects: [] as (() => void)[], dirty: false, state: null as unknown, look: false }));
const cell = (init: () => Cell): Cell => { const list = h.cells.get(h.path) ?? []; h.cells.set(h.path, list); return (list[h.at++] ??= init()); };
const changed = (a: unknown[] | undefined, b: unknown[] | undefined) => !a || !b || a.some((x, i) => !Object.is(x, b[i]));

vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useState: (init: unknown) => { const c = cell(() => ({ v: typeof init === 'function' ? (init as () => unknown)() : init })); return [c.v, (n: unknown) => { const next = typeof n === 'function' ? (n as (x: unknown) => unknown)(c.v) : n; if (!Object.is(next, c.v)) { c.v = next; h.dirty = true; } }]; },
  useRef: (init: unknown) => cell(() => ({ v: { current: init } })).v,
  useMemo: (make: () => unknown) => make(),
  useContext: (c: { _currentValue: unknown }) => (h.ctx.has(c) ? h.ctx.get(c) : c._currentValue),
  useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
  useEffect: (fn: () => void, deps?: unknown[]) => { const c = cell(() => ({})); if (changed(c.deps, deps)) h.effects.push(fn); c.deps = deps; },
}));
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal',
  StyleSheet: { create: <T,>(s: T) => s, hairlineWidth: 1 },
  AccessibilityInfo: { setAccessibilityFocus() {} }, findNodeHandle: () => null,
  useWindowDimensions: () => ({ width: 360, height: 800, scale: 1, fontScale: 1 }),
}));
const INSET_TOP = 48;
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: INSET_TOP, bottom: 24, left: 0, right: 0 }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, look: h.look, small: {}, gap: {}, title: {}, heading: {}, body: {}, label: {} }), Banner: 'View', Body: 'Text', Button: 'Pressable', Title: 'Text' }));
vi.mock('../src/CalmIcons.tsx', () => ({ CalmIcon: 'View' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'View' }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: 'View' }));
vi.mock('../src/home/AddReportFab.tsx', () => ({ AddReportFab: 'View' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'View', PersonLoadState: 'View', WhoseLoaded: 'View' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ usePersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/reports/hooks.ts', () => ({ useReportsList: () => ({ subscribe: () => () => {}, state: () => h.state, load: async () => {}, retry: async () => {}, goToYear: async () => {}, showOlder: async () => {} }) }));
vi.mock('../src/reports/YearSheet.tsx', () => ({ YearSheet: 'View' }));

const { CalmShell } = await import('../src/CalmShell.tsx');
const { CalmTab } = await import('../src/CalmTab.tsx');
const { ReportsContent } = await import('../src/reports/ReportsTab.tsx');

interface Node { path: string; type: string; props: Record<string, any>; children: Node[] }
let scrolls: { view: string; y: number }[] = [];
const handles = new Map<string, { scrollTo: (o: { y: number }) => void }>();

function walk(el: ReactNode, path: string): Node[] {
  if (el === null || typeof el !== 'object') return [];
  if (Array.isArray(el)) return el.flatMap((x, i) => walk(x, `${path}.${(x as ReactElement | null)?.key ?? i}`));
  const { type, props } = el as ReactElement<Record<string, any>>;
  const t = type as any;
  if (typeof t === 'string') {
    const node: Node = { path, type: t, props, children: walk(props.children as ReactNode, `${path}>`) };
    const hd = handles.get(path) ?? { scrollTo: (o: { y: number }) => { scrolls.push({ view: path, y: o.y }); } };
    handles.set(path, hd);
    if (typeof props.ref === 'function') props.ref(hd); else if (props.ref) props.ref.current = hd;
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
  const out = typeof t === 'function' ? t(props) : t.render(props, props.ref ?? null);
  return walk(out as ReactNode, mine);
}
let root: ReactElement;
let tree: Node[] = [];
function render() {
  for (let i = 0; i < 5; i++) {
    h.dirty = false; tree = walk(root, 'root');
    const run = h.effects.splice(0); for (const f of run) f();
    if (!h.dirty) return;
  }
}
const find = (p: (n: Node) => boolean, nodes: Node[] = tree): Node | null => { for (const n of nodes) { if (p(n)) return n; const f = find(p, n.children); if (f) return f; } return null; };
const byId = (id: string) => { const n = find((x) => x.props.testID === id); if (!n) throw new Error(`no ${id}`); return n; };
const layout = (n: Node, y: number, height = 0) => { n.props.onLayout({ nativeEvent: { layout: { y, height } } }); render(); };

const doc = (id: string) => ({ id, profileId: 'p1', typeKey: 'lab_report', documentDate: null, lab: null, counts: { out: 0, outHigh: 0, outLow: 0, waiting: 0 }, handwritten: false });
const listState = (focus: { seq: number; target: unknown } = { seq: 0, target: null }) => ({ status: 'ready', older: 'idle', hasMore: false, years: ['2026', '2016'], count: null, groups: [{ year: '2026', docs: [doc('a')] }, { year: '2016', docs: [doc('b')] }], focus });
const choice = { resolve: () => ({ personId: 'p1', everyone: false }) } as never;
const reports = (returnTo: string | null) => ({ api: {} as never, token: async () => 'x', online: true, choice, onOpenReport: () => {}, returnTo });
const calm = (large: boolean, returnTo: string | null = null) => (
  <CalmShell tab="reports" onTab={() => {}} onSettings={() => {}} largeText={large}>
    <CalmTab tab="reports" status="empty" role="member" reports={reports(returnTo)} />
  </CalmShell>
);
const standard = (returnTo: string | null = null) => <ReportsContent {...reports(returnTo)} role="member" frame="scroll" />;
const show = (el: ReactElement) => { root = el; render(); };
/** The scroll area a person actually moves: the one that holds the list. */
const listScroller = () => find((n) => n.type === 'ScrollView' && n.props.scrollEnabled !== false && find((x) => x.props.testID === 'reports-group-2016', n.children) !== null)!;

/** Lays out what Calm has above and in the list: the content below the large-text tab rows, the list below the title, the two years and their rows. */
const CONTENT_Y = 300; const LIST_Y = 120;
const layCalm = (large: boolean) => {
  if (large) layout(find((n) => n.type === 'ScrollView' && n.props.scrollEnabled === false)!, CONTENT_Y, 2000);
  layout(byId('reports-list'), LIST_Y, 900);
  layout(byId('reports-group-2026'), 80, 46);
  layout(byId('reports-group-2016'), 400, 46);
};

const ids = (n: Node): string[] => [String(n.props.testID ?? ''), ...n.children.flatMap(ids)];
beforeEach(() => { h.cells.clear(); h.ctx.clear(); h.effects.length = 0; handles.clear(); scrolls = []; h.state = listState(); });

describe('STORY-025 AC-4 Android Calm: "Go to year" scrolls the scroll area that holds the list', () => {
  for (const large of [false, true]) {
    it(`STORY-025 AC-4 Calm ${large ? 'at large text (the shell scrolls)' : '(the tab scrolls)'}: the year's heading is scrolled to`, () => {
      show(calm(large)); layCalm(large);
      h.state = listState({ seq: 1, target: { kind: 'year', year: '2016' } }); render();
      expect(scrolls).toHaveLength(1);
      expect(scrolls[0]!.view).toBe(listScroller().path);
      expect(scrolls[0]!.y).toBe((large ? CONTENT_Y : 0) + LIST_Y + 400);
    });
  }
});

describe('STORY-025 AC-5 Android Calm: Back from a report returns to its row', () => {
  for (const large of [false, true]) {
    it(`STORY-025 AC-5 Calm ${large ? 'at large text' : 'at normal text'}: scrolls to the row once, after everything above it is laid out, in either order`, () => {
      show(calm(large, 'b'));
      layout(byId('reports-row-b'), 460, 96); // the row may be laid out before the views around it
      expect(scrolls).toHaveLength(0);
      layCalm(large);
      expect(scrolls).toHaveLength(1);
      expect(scrolls[0]!.view).toBe(listScroller().path);
      expect(scrolls[0]!.y).toBe((large ? CONTENT_Y : 0) + LIST_Y + 460 - 46 - 8);
      layout(byId('reports-row-b'), 460, 96);
      expect(scrolls).toHaveLength(1);
    });
  }
});

describe('STORY-025 AC-5 Android Standard: Back leaves the row below the pinned year heading, at any text size', () => {
  for (const [scale, height] of [[1, 46], [2, 76]] as const) {
    it(`STORY-025 AC-5 font scale ${scale}: the heading is ${height} dp high, and the row starts below it`, () => {
      show(standard('b'));
      layout(byId('reports-row-b'), 900, 72);
      layout(byId('reports-group-2016'), 850, height);
      expect(scrolls).toEqual([expect.objectContaining({ y: 900 - height - 8 })]);
      expect(900 - scrolls[0]!.y).toBeGreaterThanOrEqual(height);
    });
  }
});

describe('STORY-025 AC-4 Android Standard: the pinned year heading stays below the status bar', () => {
  it('STORY-025 AC-4 the status bar inset is outside the scroll view, not part of its scrolled content', () => {
    show(standard());
    const list = byId('reports-list');
    expect(list.type).toBe('ScrollView');
    expect(list.props.contentContainerStyle.paddingTop).toBe(gap.top);
    expect(find((n) => n.children.includes(list))!.props.style.paddingTop).toBe(INSET_TOP);
  });
});

describe('STORY-132 Android Standard: "Go to year" stands at the right end of the person\'s line', () => {
  it('STORY-132 STORY-025 AC-4 it is above every group, and the headings that stay in view are still the years', () => {
    h.look = true; show(<ReportsContent {...reports(null)} role="member" frame="scroll" personBar />); h.look = false;
    const list = byId('reports-list');
    const line = find((n) => n.children.some((x) => x.props.testID === 'reports-go-year'))!;
    expect(line.props.style).toMatchObject({ flexDirection: 'row', justifyContent: 'space-between' });
    const top = list.children.findIndex((n) => JSON.stringify(ids(n)).includes('reports-go-year')); const groups = list.children.flatMap((n, i) => (String(n.props.testID).startsWith('reports-group-') ? [i] : []));
    expect(top).toBeGreaterThan(-1); expect(Math.min(...groups)).toBeGreaterThan(top);
    const pinned = list.props.stickyHeaderIndices as number[]; const drawn = (list.props.children as unknown[]).flat() as { props: { testID?: string } }[];
    expect(pinned.length).toBeGreaterThan(1); for (const i of pinned) expect(drawn[i]!.props.testID).toMatch(/^reports-group-/);
  });
});

describe('STORY-025 AC-4 Android: "Go to year" to a year that is not loaded yet scrolls once its heading is laid out', () => {
  // the older pages and the focus arrive in one change, before the new heading has a position
  const loaded = (seq: number, year: string, years: string[]) => ({ ...listState({ seq, target: { kind: 'year', year } }), groups: years.map((y, i) => ({ year: y, docs: [doc(`r${i}`)] })) });
  const older = (y: string) => byId(`reports-group-${y}`);

  for (const look of ['Standard', 'Calm', 'Calm at large text'] as const) {
    it(`STORY-025 AC-4 ${look}: nothing until the heading is laid out, then one scroll to it`, () => {
      const large = look === 'Calm at large text';
      show(look === 'Standard' ? standard() : calm(large));
      if (look !== 'Standard') layCalm(large);
      h.state = loaded(1, '2012', ['2026', '2016', '2012']); render();
      expect(scrolls).toHaveLength(0);
      layout(older('2012'), 2400, 46);
      expect(scrolls.map((x) => x.y)).toEqual([(large ? CONTENT_Y : 0) + (look === 'Standard' ? 0 : LIST_Y) + 2400]);
      layout(older('2012'), 2400, 46);
      expect(scrolls).toHaveLength(1);
    });
  }
  it('STORY-025 AC-4 two quick choices: only the last one is scrolled to, whatever is laid out first', () => {
    show(standard());
    h.state = loaded(1, '2012', ['2026', '2016', '2012']); render();
    h.state = loaded(2, '2009', ['2026', '2016', '2012', '2009']); render();
    layout(older('2012'), 2400, 46);
    expect(scrolls).toHaveLength(0);
    layout(older('2009'), 3100, 46);
    expect(scrolls.map((x) => x.y)).toEqual([3100]);
  });
  it('STORY-025 AC-4 a choice that was still waiting is dropped when the list is loaded again (another person)', () => {
    show(standard());
    h.state = loaded(1, '2012', ['2026', '2012']); render();
    h.state = { ...listState({ seq: 1, target: null }), status: 'loading', groups: [] }; render();
    h.state = loaded(1, '2012', ['2026', '2012']); render();
    layout(older('2012'), 500, 46);
    expect(scrolls).toHaveLength(0);
  });
});
