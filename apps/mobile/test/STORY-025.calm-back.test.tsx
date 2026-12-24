// STORY-025 AC-5 (Android, Calm): Back from a report returns to its row. CI job "android" on 274e526e: the list came back at the top. Cause: Back mounts the Calm host again, which first drew
// its scroll area with only "Loading" and added the list later. React Native sends `onLayout` and runs a `scrollTo` command before the new views are mounted (Fabric: layout events at commit,
// view commands before mount items), and ReactScrollView clamps a `scrollTo` to the content it has: in an existing short scroll area the scroll is lost. A scroll area mounted together
// with its content keeps it (as Standard does). So the property held here: on Back, there is never a commit with the list's scroll area and without the list.
// Plain Node: the real CalmHost, CalmShell, CalmTab and ReportsContent run in a tiny renderer. Synthetic data only.
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';

type Cell = { v?: unknown; deps?: unknown[] | undefined };
const h = vi.hoisted(() => ({ cells: new Map<string, Cell[]>(), path: '', at: 0, ctx: new Map<unknown, unknown>(), effects: [] as (() => void)[] }));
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
  AccessibilityInfo: { setAccessibilityFocus() {} }, findNodeHandle: () => null,
  useWindowDimensions: () => ({ width: 320, height: 640, scale: 1, fontScale: 1 }),
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: true, title: {}, heading: {}, body: {}, label: {} }), Banner: 'View', Body: 'Text', Button: 'Pressable', Title: 'Text' }));
vi.mock('../src/CalmIcons.tsx', () => ({ CalmIcon: 'View' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'View' }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: 'View' }));
vi.mock('../src/home/AddReportFab.tsx', () => ({ AddReportFab: 'View' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'View', PersonLoadState: 'View', WhoseLoaded: 'View' }));
const ready = { status: 'ready', people: [] };
vi.mock('../src/person/usePersonChoice.ts', () => ({ usePersonChoice: () => ready, useOptionalPersonChoice: () => ready }));
const doc = (id: string) => ({ id, profileId: 'p1', typeKey: 'lab_report', documentDate: null, lab: null, counts: { out: 0, outHigh: 0, outLow: 0, waiting: 0 }, handwritten: false });
const listState = { status: 'ready', older: 'idle', hasMore: false, years: ['2016'], count: null, groups: [{ year: '2016', docs: [doc('b')] }], focus: { seq: 0, target: null } };
const forgetList = vi.hoisted(() => vi.fn());
vi.mock('../src/reports/hooks.ts', () => ({ forgetList, useReportsList: () => ({ subscribe: () => () => {}, state: () => listState, load: async () => {}, retry: async () => {}, goToYear: async () => {}, showOlder: async () => {} }) }));
vi.mock('../src/reports/YearSheet.tsx', () => ({ YearSheet: 'View' }));

const { CalmHost } = await import('../src/CalmHost.tsx');

interface Node { path: string; type: string; props: Record<string, any>; children: Node[] }
const handles = new Map<string, unknown>();

function walk(el: ReactNode, path: string): Node[] {
  if (el === null || typeof el !== 'object') return [];
  if (Array.isArray(el)) return el.flatMap((x, i) => walk(x, `${path}.${(x as ReactElement | null)?.key ?? i}`));
  const { type, props } = el as ReactElement<Record<string, any>>;
  const t = type as any;
  if (typeof t === 'string') {
    const node: Node = { path, type: t, props, children: walk(props.children as ReactNode, `${path}>`) };
    const hd = handles.get(path) ?? { scrollTo: () => {} };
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

const token = `x.${btoa(JSON.stringify({ sub: 'a1' }))}.y`;
const rows = { memberships: [{ account_id: 'a1', group_id: 'g1', role: 'owner', own_profile_id: 'p1' }], profiles: [{ id: 'p1', full_name: 'Asha Synthetic', date_of_birth: '1960-01-01', account_id: 'a1', managed_by: null, approved_at: null }] };

/** One mount of the host, as AppRoot does it: every commit's tree, until the family read has settled. */
async function mount(p: { choice: object; returnReport: string | null; offline?: boolean; answer?: object }) {
  h.cells.clear(); h.ctx.clear(); h.effects.length = 0; handles.clear();
  const api = { loadFamilyRows: async () => p.answer ?? (p.offline ? { ok: false, status: 0, code: 'offline' } : { ok: true, ...rows }) } as never;
  const props = { api, token: async () => token, tab: 'reports' as const, onTab: () => {}, onSettings: () => {}, onOpenReport: () => {}, returnReport: p.returnReport, choice: p.choice as never, online: !p.offline };
  const commits: Node[][] = [];
  const commit = () => { commits.push(walk(<CalmHost {...props} />, 'root')); for (const f of h.effects.splice(0)) f(); };
  commit();
  for (let i = 0; i < 3; i++) { await new Promise((r) => setTimeout(r, 0)); commit(); }
  return commits;
}
const hasList = (t: Node[]) => find((n) => n.props.testID === 'reports-list', t) !== null;
const hasScrollArea = (t: Node[]) => find((n) => n.type === 'ScrollView', t) !== null;



describe('STORY-025 AC-5 Android Calm: Back mounts the list together with its scroll area', () => {
  it('STORY-025 AC-5 on Back the first commit already holds the list: no scroll area is ever mounted without it', async () => {
    const choice = { resolve: () => ({ personId: 'p1', everyone: false }) };
    await mount({ choice, returnReport: null });
    const back = await mount({ choice, returnReport: 'b' });
    expect(hasList(back[0]!)).toBe(true);
    expect(back.filter((t) => hasScrollArea(t) && !hasList(t))).toEqual([]);
  });

  it('STORY-025 AC-5 offline on Back: the kept list stays, it is not replaced by "Nothing saved on this phone"', async () => {
    const choice = { resolve: () => ({ personId: 'p1', everyone: false }) };
    await mount({ choice, returnReport: null });
    const back = await mount({ choice, returnReport: 'b', offline: true });
    expect(back.every(hasList)).toBe(true);
  });

  it('STORY-025 AC-5 a first visit (and a new sign-in) still waits for the family read', async () => {
    const commits = await mount({ choice: { resolve: () => ({ personId: 'p1', everyone: false }) }, returnReport: 'b' });
    expect(hasList(commits[0]!)).toBe(false);
    expect(hasList(commits.at(-1)!)).toBe(true);
  });

  // Security review of #113 (L1): after Back, only no connection or a server fault keeps what is drawn.
  it.each([
    ['401', { ok: false, status: 401, code: 'failed' }],
    ['403', { ok: false, status: 403, code: 'failed' }],
    ['no membership', { ok: true, memberships: [], profiles: [] }],
  ])('STORY-025 AC-5 on Back, %s: the kept list and the remembered role are removed and the error shows', async (_name, answer) => {
    const choice = { resolve: () => ({ personId: 'p1', everyone: false }) };
    await mount({ choice, returnReport: null });
    forgetList.mockClear();
    const back = await mount({ choice, returnReport: 'b', answer });
    expect(hasList(back.at(-1)!)).toBe(false);
    expect(find((n) => n.props.testID === 'calm-retry', back.at(-1)!)).not.toBeNull();
    expect(forgetList).toHaveBeenCalledWith(choice);
    const again = await mount({ choice, returnReport: 'b' });
    expect(hasList(again[0]!)).toBe(false); // the role was forgotten: it waits for a good read
  });

  it('STORY-025 AC-5 on Back, a server fault (500) keeps the list', async () => {
    const choice = { resolve: () => ({ personId: 'p1', everyone: false }) };
    await mount({ choice, returnReport: null });
    const back = await mount({ choice, returnReport: 'b', answer: { ok: false, status: 500, code: 'failed' } });
    expect(back.every(hasList)).toBe(true);
  });
});
