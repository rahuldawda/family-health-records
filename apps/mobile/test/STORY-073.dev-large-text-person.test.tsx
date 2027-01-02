// STORY-073 AC3 (Android, Calm, large text): the person button is a full-width row in the scroll area, after the tab rows (calm-mode.md, "Shell: large text and icons").
// In the fixed top bar beside Settings it got about 34 dp of text width at 200% on 320 dp, wrapped to one letter a line and left no room for the page (CI run 51267064942).
// Plain Node: the real CalmHost, CalmShell, CalmTab, PersonBar and ReportsContent run in a tiny renderer; layouts are given by the test. Synthetic data only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';

type Cell = { v?: unknown; deps?: unknown[] | undefined };
const h = vi.hoisted(() => ({ cells: new Map<string, Cell[]>(), path: '', at: 0, ctx: new Map<unknown, unknown>(), effects: [] as (() => void)[], fontScale: 2, focused: [] as unknown[], listState: null as unknown }));
const cell = (init: () => Cell): Cell => { const list = h.cells.get(h.path) ?? []; h.cells.set(h.path, list); return (list[h.at++] ??= init()); };
const changed = (a: unknown[] | undefined, b: unknown[] | undefined) => !a || !b || a.some((x, i) => !Object.is(x, b[i]));

vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useState: (init: unknown) => { const c = cell(() => ({ v: typeof init === 'function' ? (init as () => unknown)() : init })); return [c.v, (n: unknown) => { c.v = typeof n === 'function' ? (n as (x: unknown) => unknown)(c.v) : n; }]; },
  useRef: (init: unknown) => cell(() => ({ v: { current: init } })).v,
  useMemo: (make: () => unknown) => make(),
  useCallback: (fn: unknown) => cell(() => ({ v: fn })).v,
  useContext: (c: { _currentValue: unknown }) => (h.ctx.has(c) ? h.ctx.get(c) : c._currentValue),
  useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
  useEffect: (fn: () => void, deps?: unknown[]) => { const c = cell(() => ({})); if (changed(c.deps, deps)) h.effects.push(fn); c.deps = deps; },
}));
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal',
  StyleSheet: { create: <T,>(s: T) => s, hairlineWidth: 1 },
  AccessibilityInfo: { setAccessibilityFocus: (n: unknown) => { h.focused.push(n); } }, findNodeHandle: (n: unknown) => n,
  useWindowDimensions: () => ({ width: 320, height: 640, scale: 1, fontScale: h.fontScale }),
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: true, title: {}, heading: {}, body: {}, label: {} }), Banner: 'View', Body: 'Text', Button: 'Pressable', Title: 'Text' }));
vi.mock('../src/CalmIcons.tsx', () => ({ CalmIcon: 'View' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'View' }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: 'View' }));
vi.mock('../src/home/AddReportFab.tsx', () => ({ AddReportFab: 'View' }));
vi.mock('../src/person/PersonSheet.tsx', () => ({
  useTitleRoom: () => 56,
  PersonSheet: (p: { onClose: () => void }) => <Modal testID="whose-sheet" onRequestClose={p.onClose} />,
  WhoseButton: (p: { anchor: never; onOpen: () => void }) => <Pressable ref={p.anchor} testID="whose-button" onPress={p.onOpen} />,
  WhoseGone: 'View', WhoseNotSaved: 'View',
}));
const ready = { status: 'ready', people: [{ id: 'p1', name: 'Asha Synthetic', isYou: true }, { id: 'p2', name: 'Ravi Synthetic' }], notSaved: false, goneNotice: false, refresh: 'ok' };
vi.mock('../src/person/usePersonChoice.ts', () => ({ usePersonChoice: () => ready, useOptionalPersonChoice: () => ready }));
const doc = (id: string) => ({ id, profileId: 'p1', typeKey: 'lab_report', documentDate: null, lab: null, counts: { out: 0, outHigh: 0, outLow: 0, waiting: 0 }, handwritten: false });
const listState = (focus: { seq: number; target: unknown } = { seq: 0, target: null }) => ({ status: 'ready', older: 'idle', hasMore: false, years: ['2016'], count: null, groups: [{ year: '2016', docs: [doc('b')] }], focus });
vi.mock('../src/reports/hooks.ts', () => ({ useReportsList: () => ({ subscribe: () => () => {}, state: () => h.listState, load: async () => {}, retry: async () => {}, goToYear: async () => {}, showOlder: async () => {} }) }));
vi.mock('../src/reports/YearSheet.tsx', () => ({ YearSheet: 'View' }));

const { Modal, Pressable } = await import('react-native');
const { CalmHost } = await import('../src/CalmHost.tsx');

let scrolls: number[] = [];
interface Node { path: string; type: string; props: Record<string, any>; children: Node[] }
const handles = new Map<string, unknown>();

function walk(el: ReactNode, path: string): Node[] {
  if (el === null || typeof el !== 'object') return [];
  if (Array.isArray(el)) return el.flatMap((x, i) => walk(x, `${path}.${(x as ReactElement | null)?.key ?? i}`));
  const { type, props } = el as ReactElement<Record<string, any>>;
  const t = type as any;
  if (typeof t === 'string') {
    const node: Node = { path, type: t, props, children: walk(props.children as ReactNode, `${path}>`) };
    const hd = handles.get(path) ?? { path, scrollTo: (o: { y: number }) => { scrolls.push(o.y); } };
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
const find = (p: (n: Node) => boolean, nodes: Node[]): Node | null => { for (const n of nodes) { if (p(n)) return n; const f = find(p, n.children); if (f) return f; } return null; };

const all = (p: (n: Node) => boolean, nodes: Node[]): Node[] => nodes.flatMap((n) => [...(p(n) ? [n] : []), ...all(p, n.children)]);
const id = (x: string) => (n: Node) => n.props.testID === x;

const token = `x.${btoa(JSON.stringify({ sub: 'a1' }))}.y`;
const rows = { memberships: [{ account_id: 'a1', group_id: 'g1', role: 'owner', own_profile_id: 'p1' }], profiles: [{ id: 'p1', full_name: 'Asha Synthetic', date_of_birth: '1960-01-01', account_id: 'a1', managed_by: null, approved_at: null }] };
const choice = { resolve: () => ({ personId: 'p1', everyone: false }), refreshPeople: async () => {}, dismissGone: () => {}, pick: async () => {}, pickEveryone: async () => {} };

let tree: Node[] = [];
let draw = () => {};
async function mount(p: { tab?: 'home' | 'reports'; returnReport?: string | null } = {}) {
  const api = { loadFamilyRows: async () => ({ ok: true, ...rows }) } as never;
  const props = { api, token: async () => token, tab: p.tab ?? ('reports' as const), onTab: () => {}, onSettings: () => {}, onOpenReport: () => {}, returnReport: p.returnReport ?? null, choice: choice as never, online: true };
  draw = () => { tree = walk(<CalmHost {...props} />, 'root'); for (const f of h.effects.splice(0)) f(); };
  draw();
  for (let i = 0; i < 3; i++) { await new Promise((r) => setTimeout(r, 0)); draw(); }
}
const one = (p: (n: Node) => boolean): Node => { const n = find(p, tree); if (!n) throw new Error('not drawn'); return n; };
const layout = (n: Node, y: number, height = 0) => { n.props.onLayout({ nativeEvent: { layout: { y, height } } }); draw(); };
/** The order a screen reader meets them in: the tree, depth first. */
const order = () => all((n) => ['settings-open', 'calm-tab-home', 'calm-tab-trends', 'whose-button', 'reports-title', 'home-title'].includes(n.props.testID), tree).map((n) => n.props.testID as string);
const scrollArea = () => one((n) => n.type === 'ScrollView' && find(id('calm-tab-home'), n.children) !== null);
/** CalmTab's content container: the direct child of the shell's scroll area that reports where it starts. */
const content = () => scrollArea().children.find((n) => typeof n.props.onLayout === 'function')!;

/** The list moves TalkBack 100 ms after it scrolls. Waited for here, or on a slow machine it lands in the next test. */
const focusedOn = async (row: string) => {
  await vi.waitFor(() => expect(h.focused).toHaveLength(1), { timeout: 5000 });
  expect((h.focused[0] as { path: string }).path).toMatch(new RegExp(`\\.${row}[>/]`));
};

beforeEach(() => { h.cells.clear(); h.ctx.clear(); h.effects.length = 0; handles.clear(); h.focused.length = 0; h.listState = listState(); h.fontScale = 2; scrolls = []; });
// The list moves TalkBack focus 100 ms later (ReportsTab's focusNode). Wait that out here, or a test's own late focus lands in the next test's `h.focused` on a loaded machine.
afterEach(() => new Promise((r) => setTimeout(r, 150)));

describe('STORY-073 AC3 large text: where the person button is (Android, Calm)', () => {
  for (const tab of ['home', 'reports'] as const) {
    it(`STORY-073 AC3 ${tab}: a row of its own in the scroll area after the tabs; Settings stays in the fixed top bar; read as Settings, tabs, person`, async () => {
      await mount({ tab });
      expect(order()).toEqual(['settings-open', 'calm-tab-home', 'calm-tab-trends', 'whose-button', `${tab}-title`]);
      const area = scrollArea();
      expect(find(id('whose-button'), area.children)).not.toBeNull();
      expect(find(id('settings-open'), area.children)).toBeNull();
      // a direct child of the scroll content, stretched to its width: not in a row beside anything
      const row = area.children.find((n) => n.props.testID === 'whose-button' || find(id('whose-button'), n.children) !== null)!;
      expect(row.props.style?.flexDirection).toBeUndefined();
      expect(row.props.style?.alignItems).toBeUndefined();
    });
  }
  it('STORY-073 AC3 normal size is as before: the button is in the top bar with Settings, outside any scroll area', async () => {
    h.fontScale = 1;
    await mount();
    expect(order().slice(0, 2)).toEqual(['whose-button', 'settings-open']);
    const bar = one((n) => n.type === 'View' && n.props.style?.flexDirection === 'row' && find(id('settings-open'), n.children) !== null);
    expect(find(id('whose-button'), bar.children)).not.toBeNull();
    expect(all(id('whose-button'), tree)).toHaveLength(1);
  });
});

describe('STORY-073 AC3 large text: the list still scrolls to the right place below the person button', () => {
  it('STORY-025 AC-4 STORY-073 AC3 "Go to year": the content starts below the button, in the same scroll area, and that start is added', async () => {
    await mount();
    layout(content(), 500, 900); // tab rows and the person button are above it
    layout(one(id('reports-list')), 120, 900);
    layout(one(id('reports-group-2016')), 400, 46);
    h.listState = listState({ seq: 1, target: { kind: 'year', year: '2016' } }); draw();
    expect(scrolls).toEqual([500 + 120 + 400]);
    await focusedOn('h-2016');
  });
  it('STORY-025 AC-5 STORY-073 AC3 Back: the button is there from the first commit, and the row is scrolled to from the content start below it', async () => {
    await mount();
    h.cells.clear(); handles.clear(); scrolls = [];
    await mount({ returnReport: 'b' });
    expect(find(id('whose-button'), scrollArea().children)).not.toBeNull();
    layout(one(id('reports-row-b')), 460, 96);
    layout(content(), 500, 900);
    layout(one(id('reports-list')), 120, 900);
    layout(one(id('reports-group-2016')), 80, 46);
    expect(scrolls).toEqual([500 + 120 + 460 - 46 - 8]);
    await focusedOn('b');
  });
});

describe('STORY-073 AC3 large text: "Whose reports?" from the moved button', () => {
  it('STORY-047 STORY-073 AC3 opens the sheet, and closing it gives the focus back to that button', async () => {
    await mount();
    const button = one(id('whose-button'));
    expect(find(id('whose-sheet'), tree)).toBeNull();
    button.props.onPress(); draw();
    vi.useFakeTimers();
    one(id('whose-sheet')).props.onRequestClose(); draw();
    vi.runAllTimers();
    vi.useRealTimers();
    expect(find(id('whose-sheet'), tree)).toBeNull();
    expect(h.focused).toEqual([expect.objectContaining({ path: button.path })]);
  });
});
