// STORY-058 (design ruling, design-manager 23 Dec 2026 section 12): when "Everyone" leaves people out, the Reports list says so, names nobody and gives no number.
// Plain Node: ReportsContent is called with stand-in hooks and the elements it returns are read. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { createI18n } from '@fhr/i18n';

const h = vi.hoisted(() => ({ effects: [] as (() => void)[], cells: [] as { current: unknown }[], at: 0, people: [] as unknown[], state: null as unknown, refresh: 'idle' }));
vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useState: (init: unknown) => {
    const cell = (h.cells[h.at++] ??= { current: typeof init === 'function' ? (init as () => unknown)() : init });
    return [cell.current, (next: unknown) => { cell.current = typeof next === 'function' ? (next as (v: unknown) => unknown)(cell.current) : next; }];
  },
  useRef: (init: unknown) => (h.cells[h.at++] ??= { current: init }),
  useMemo: (make: () => unknown) => make(),
  useContext: () => null,
  useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
  useEffect: (fn: () => void) => { h.effects.push(fn); },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: object) => (k.startsWith('reports.count') ? [k, ...Object.values(o ?? {})].join(' ') : k) }) }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ usePersonChoice: () => ({ status: 'ready', people: h.people, refresh: h.refresh }) }));
vi.mock('../src/reports/hooks.ts', () => ({ useMinWidth: () => false, useReportsList: () => ({ subscribe: () => () => {}, state: () => h.state, load: async () => {}, retry: async () => {} }) }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: () => null, PersonLoadState: () => null }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', StyleSheet: { create: <T,>(s: T) => s, hairlineWidth: 1 }, AccessibilityInfo: {}, findNodeHandle: () => null, useWindowDimensions: () => ({ width: 360, height: 800, scale: 1, fontScale: 1 }) }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, title: {}, heading: {}, body: {}, label: {} }), Banner: 'View', Body: 'Text', Button: 'Button', Title: 'Text' }));
vi.mock('../src/reports/YearSheet.tsx', () => ({ YearSheet: () => null }));

const { ReportsContent } = await import('../src/reports/ReportsTab.tsx');

interface El { props: Record<string, any> }
const ID = 'testID';
/** Every element, in the order it is drawn. */
function flat(node: ReactNode): El[] {
  if (Array.isArray(node)) return node.flatMap(flat);
  if (node === null || typeof node !== 'object') return [];
  const el = node as unknown as El;
  return [el, ...flat(el.props.children as ReactNode)];
}
const person = (id: string, more: object = {}) => ({ id, name: `${id} Synthetic`, age: 60, ...more });
const refreshPeople = vi.fn(async () => {});
const onMissingGone = vi.fn();
let everyone = true;
const choice = { resolve: () => ({ personId: everyone ? null : 'me', everyone, gone: false }), refreshPeople };
const ready = { status: 'ready', older: 'idle', hasMore: false, years: ['2026', '2016'], count: { kind: 'all', total: 5 }, groups: [{ year: '2026', docs: [] }], focus: { seq: 0, target: null } };
const draw = (online = true) => {
  h.effects.length = 0; h.at = 0;
  const tree = flat(ReportsContent({ api: {} as never, token: async () => 'x', online, choice: choice as never, role: 'owner', onOpenReport: () => {}, returnTo: null, look: 'standard', frame: 'scroll', onMissingGone } as never) as ReactNode);
  for (const f of h.effects) { try { f(); } catch { /* effects that need a page or a device */ } }
  return tree;
};
const ids = (tree: El[]) => tree.map((e) => e.props[ID] as string | undefined).filter((x): x is string => !!x);
const byId = (tree: El[], id: string) => tree.find((e) => e.props[ID] === id);
/** The message keys drawn inside the notice. */
const words = (tree: El[]) => flat(byId(tree, 'reports-some-missing') as unknown as ReactNode).flatMap((e) => [e.props.children, e.props.label].flat()).filter((x) => typeof x === 'string' && /^(reports|common)\./.test(x));
const some = [person('me', { isYou: true }), person('a'), person('m', { unconfirmed: true })];

beforeEach(() => { h.refresh = 'idle'; h.cells.length = 0; h.people = some; h.state = ready; everyone = true; refreshPeople.mockClear(); });

describe('STORY-058 "Everyone" says when people are left out', () => {
  it('STORY-058 the line and "Try again" sit directly above the count line and the first year, and "Showing all n reports." is not drawn', () => {
    const tree = draw();
    const seen = ids(tree);
    expect(words(tree)).toEqual(expect.arrayContaining(['reports.someMissing', 'common.tryAgain']));
    expect(byId(tree, 'reports-some-missing')!.props.role ?? byId(tree, 'reports-some-missing')!.props.accessibilityLiveRegion).toBeTruthy();
    expect(seen.indexOf('reports-some-missing')).toBeGreaterThan(seen.indexOf('reports-go-year'));
    expect(seen.indexOf('reports-some-missing')).toBeLessThan(seen.findIndex((x) => x.startsWith('reports-group-')));
    expect(seen).not.toContain('reports-count');
  });
  it('STORY-058 "Try again" reads the people again', () => {
    byId(draw(), 'reports-some-missing-retry')!.props.onPress();
    expect(refreshPeople).toHaveBeenCalledTimes(1);
  });
  it('STORY-058 a count of older years stays', () => {
    h.state = { ...ready, count: { kind: 'one', from: '2026', older: 3 } };
    expect(ids(draw())).toContain('reports-count');
  });
  it('STORY-025 STORY-122 the count line is there for TalkBack, with its words and its number', () => {
    everyone = false;
    const line = () => byId(draw(), 'reports-count')!.props.children;
    expect(line()).toBe('reports.countAll 5');
    h.state = { ...ready, count: { kind: 'one', from: '2026', older: 3 } }; expect(line()).toBe('reports.countOne 2026 3');
    h.state = { ...ready, count: { kind: 'range', from: '2026', to: '2019', older: 2 } }; expect(line()).toBe('reports.countRange 2026 2019 2');
  });
  it('STORY-058 it takes the place of "No reports yet"', () => {
    h.state = { ...ready, status: 'empty', groups: [], years: [] };
    const seen = ids(draw());
    expect(seen).toContain('reports-some-missing');
    expect(seen).not.toContain('reports-empty');
  });
  it('STORY-058 offline: the other words and no button; the people are read again once the connection returns', () => {
    const tree = draw(false);
    expect(words(tree)).toContain('reports.someMissingOffline');
    expect(words(tree)).not.toContain('reports.someMissing');
    expect(ids(tree)).not.toContain('reports-some-missing-retry');
    expect(refreshPeople).not.toHaveBeenCalled();
    draw(true);
    expect(refreshPeople).toHaveBeenCalledTimes(1);
  });
  it('STORY-058 nobody left out, or one person chosen: no line, and the count is as before', () => {
    h.people = [person('me', { isYou: true }), person('a'), person('w', { withdrawn: true })];
    expect(ids(draw())).toContain('reports-count');
    expect(ids(draw())).not.toContain('reports-some-missing');
    h.people = some; everyone = false;
    expect(ids(draw())).not.toContain('reports-some-missing');
    draw(false); draw(true);
    expect(refreshPeople).not.toHaveBeenCalled();
  });
  it('STORY-058 the words name nobody and give no number', () => {
    const t = createI18n({ locale: 'en-IN' }).instance.t;
    expect(t('reports.someMissing')).toBe("Some people's reports are not shown. Try again.");
    expect(t('reports.someMissingOffline')).toBe("Some people's reports are not shown. Needs a connection.");
  });
  it('STORY-025 STORY-058 the pinned year headings are still the pinned ones, with and without the line (the scroll view drops empty children)', () => {
    for (const people of [some, [person('me', { isYou: true }), person('a')]]) {
      h.people = people;
      const scroll = draw().find((e) => Array.isArray(e.props.stickyHeaderIndices))!;
      const children = [scroll.props.children].flat().filter((x) => x !== null && x !== undefined && typeof x !== 'boolean') as El[];
      expect(scroll.props.stickyHeaderIndices.map((i: number) => children[i]?.props.testID)).toEqual(['reports-group-2026']);
    }
  });
  it('STORY-058 after "Try again" it says that it is loading; a read nobody asked for says nothing', () => {
    h.refresh = 'loading';
    expect(ids(draw())).not.toContain('reports-some-missing-loading');
    byId(draw(), 'reports-some-missing-retry')!.props.onPress();
    expect(words(draw())).toContain('reports.loading');
    h.refresh = 'failed';
    expect(ids(draw())).not.toContain('reports-some-missing-loading');
    expect(ids(draw())).toContain('reports-some-missing-retry');
  });
  it('STORY-058 when the line goes after "Try again", focus moves to the page title, once', () => {
    onMissingGone.mockClear();
    byId(draw(), 'reports-some-missing-retry')!.props.onPress();
    draw();
    expect(onMissingGone).not.toHaveBeenCalled();
    h.people = [person('me', { isYou: true }), person('a'), person('m')];
    draw(); draw();
    expect(onMissingGone).toHaveBeenCalledTimes(1);
  });
  it('STORY-058 the line going by itself, or after a person was picked, moves no focus', () => {
    onMissingGone.mockClear();
    draw();
    h.people = [person('me', { isYou: true }), person('a'), person('m')];
    draw();
    h.people = some;
    byId(draw(), 'reports-some-missing-retry')!.props.onPress();
    everyone = false; draw();
    everyone = true; h.people = [person('me', { isYou: true }), person('a'), person('m')]; draw();
    expect(onMissingGone).not.toHaveBeenCalled();
  });
});
