// STORY-058 (security review, Low 2): "Everyone" on Reports asks only for people whose status is known. Someone without a sign-in may be withdrawn while that list cannot be read.
// Plain Node: ReportsContent is called once with stand-in hooks and its effects are run; what it asks the list for is recorded. Synthetic data only.
import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ effects: [] as (() => void)[], people: [] as unknown[], load: [] as { profileIds: string[] }[] }));
vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useState: (init: unknown) => [typeof init === 'function' ? (init as () => unknown)() : init, () => {}],
  useRef: (init: unknown) => ({ current: init }),
  useMemo: (make: () => unknown) => make(),
  useContext: () => null,
  useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
  useEffect: (fn: () => void) => { h.effects.push(fn); },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ usePersonChoice: () => ({ status: 'ready', people: h.people }) }));
vi.mock('../src/reports/hooks.ts', () => ({ useMinWidth: () => false, useReportsList: () => ({ subscribe: () => () => {}, state: () => ({ status: 'loading', older: 'idle', groups: [], years: [], focus: { seq: 0, target: null } }), load: async (s: { profileIds: string[] }) => { h.load.push(s); }, retry: async () => {} }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', StyleSheet: { create: <T,>(s: T) => s, hairlineWidth: 1 }, AccessibilityInfo: {}, findNodeHandle: () => null, useWindowDimensions: () => ({ width: 360, height: 800, scale: 1, fontScale: 1 }) }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, title: {}, heading: {}, body: {}, label: {} }), Banner: 'View', Body: 'Text', Button: 'Pressable', Title: 'Text' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: () => null, PersonLoadState: () => null }));
vi.mock('../src/reports/YearSheet.tsx', () => ({ YearSheet: () => null }));

const { ReportsContent } = await import('../src/reports/ReportsTab.tsx');
const person = (id: string, more: object = {}) => ({ id, name: `${id} Synthetic`, age: 60, ...more });
const choice = { resolve: () => ({ personId: null, everyone: true, gone: false }) };
const asked = () => {
  h.effects.length = 0; h.load.length = 0;
  ReportsContent({ api: {} as never, token: async () => 'x', online: true, choice: choice as never, role: 'owner', onOpenReport: () => {}, returnTo: null, look: 'standard', frame: 'scroll' } as never);
  for (const f of h.effects) { try { f(); } catch { /* effects that need a page or a device */ } }
  return h.load.map((l) => l.profileIds);
};

describe('STORY-058 "Everyone" leaves out people whose status is unknown', () => {
  it('STORY-058 an unconfirmed person, a withdrawn one and a waiting one are not asked for', () => {
    h.people = [person('me', { isYou: true }), person('a'), person('m', { unconfirmed: true }), person('w', { withdrawn: true }), person('c', { waiting: true })];
    expect(asked()).toEqual([['me', 'a']]);
  });
  it('STORY-058 once the status is known they are asked for again', () => {
    h.people = [person('me', { isYou: true }), person('a'), person('m')];
    expect(asked()).toEqual([['me', 'a', 'm']]);
  });
});
