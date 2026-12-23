// STORY-120 AC3 to AC9 (Android): nothing on Home moves when an awaited answer is held back and then arrives, and nothing moves under a finger. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateCheck, UpdateOffer } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ people: 'ready', summary: null as unknown, counted: null as ((id: string) => void) | null }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', StyleSheet: { create: <T,>(s: T) => s }, useColorScheme: () => 'light', useWindowDimensions: () => ({ fontScale: 1 }), AccessibilityInfo: {}, findNodeHandle: () => null, Linking: {} }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ body: {} }), Button: () => null }));
vi.mock('../src/title-cap.ts', () => ({ useTitleCap: () => ({ style: {} }) }));
vi.mock('../src/home/home-scroll.ts', () => ({ setHomeScroller: () => {} }));
vi.mock('../src/update/UpdateSlot.tsx', () => ({ UpdateSlot: () => null }));
vi.mock('../src/home/ShowDoctorSlot.tsx', () => ({ ShowDoctorSlot: () => null }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: () => <View testID="emergency" /> }));
vi.mock('../src/home/ValuesToCheckSlot.tsx', () => ({ ValuesToCheckSlot: (p: { onAnswered?: (id: string) => void }) => { world.counted = p.onAnswered ?? null; return null; } }));
vi.mock('../src/home/AddReportFab.tsx', () => ({ AddReportFab: () => <View testID="add-report" />, fabReserve: () => 0 }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: () => null, PersonLoadState: () => null, WhoseLoaded: () => null }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: world.people }) }));
vi.mock('../src/summary/SummaryProvider.tsx', () => ({ useSummary: () => world.summary }));
vi.mock('../src/summary/SummaryRegion.tsx', () => ({ SummaryRegion: (p: { view: { kind: string } }) => <Text testID="summary">{p.view.kind}</Text> }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: () => null }));
vi.mock('../src/CalmShell.tsx', async () => { const { createContext } = await import('react'); return { InShellScroll: createContext(false), ShellScrollRef: createContext(null) }; });
vi.mock('../src/reports/ReportsTab.tsx', () => ({ ReportsContent: () => null }));
vi.mock('../src/reports/hostScroll.ts', async () => ({ HostScrollContext: (await import('react')).createContext(null) }));
const { View, Text } = await import('react-native');
const { HomeScreen } = await import('../src/HomeScreen.tsx');
const { CalmTab } = await import('../src/CalmTab.tsx');
const { touches } = await import('../src/home/steady.ts');
const { createUpdateStore } = await import('../src/update/store.ts');

const view = (kind: string, personId = 'A') => ({ personId, view: { kind }, online: true, waiting: { by: null, canConfirm: false }, retry: () => {}, refresh: () => {} });
const token = async () => 'token';
const later = () => new Promise((r) => setTimeout(r, 5));
const lift = () => touches.onTouchEnd({ nativeEvent: { touches: [] } } as never);
type Held = 'people' | 'summary' | 'count' | 'add';

/** Home in `look` with `held` not answered yet; `answer()` lets it arrive. */
function home(look: 'standard' | 'calm', held: Held | null) {
  const choice = { resolve: () => ({ personId: world.people === 'ready' ? 'A' : null }) } as never;
  let added = held !== 'add';
  let count = held !== 'count';
  world.people = held === 'people' ? 'loading' : 'ready';
  world.summary = view(held === 'summary' ? 'loading' : 'empty');
  const el = () => look === 'standard'
    ? <HomeScreen choice={choice} token={token} />
    : <CalmTab tab="home" status="empty" role="owner" choice={choice} review={(onCounts) => { world.counted = onCounts; return null; }} addReport={{ canAdd: true, onOpen: () => {}, answered: added }} />;
  const draw = async () => { await renderSettled(el()); if (count) world.counted?.('A'); return renderSettled(el()); };
  const answer = () => { world.people = 'ready'; world.summary = view('empty'); added = true; count = true; };
  const state = async () => {
    const tree = await draw();
    const results = byTestId(tree, 'home-results');
    return { loading: byTestId(tree, 'home-results-loading') !== null, shown: results !== null && (results.props.style as { display?: string } | undefined)?.display !== 'none', emergency: byTestId(tree, 'emergency') !== null, summary: byTestId(tree, 'summary') ? textOf([byTestId(tree, 'summary')!]) : null, tree };
  };
  return { state, answer };
}
beforeEach(async () => { touches.onTouchCancel(); await later(); resetRender(); world.counted = null; });

describe.each([['standard', ['people', 'summary', 'count']], ['calm', ['people', 'summary', 'count', 'add']]] as const)('STORY-120 Home holds still (Android, %s)', (look, waited) => {
  it.each(waited as readonly Held[])('STORY-120 AC3 AC4 AC6 while %s has not answered: the emergency card, one "Loading results" line, nothing else; then all together', async (held) => {
    const h = home(look, held);
    expect(await h.state()).toMatchObject({ loading: true, shown: false, emergency: true });
    h.answer();
    expect(await h.state()).toMatchObject({ loading: false, shown: true, emergency: true });
  });
  it('STORY-120 AC7 a part that failed does not hold the others back', async () => {
    const h = home(look, null);
    world.summary = view('error');
    expect(await h.state()).toMatchObject({ loading: false, shown: true });
  });
  it('STORY-120 AC8 the page reports its touches, and a new answer is drawn only after the finger has left', async () => {
    const h = home(look, null);
    const { tree } = await h.state();
    const root = tree[0] as { props: Record<string, unknown> };
    expect(root.props.onTouchStart).toBe(touches.onTouchStart);
    expect(root.props.onTouchEnd).toBe(touches.onTouchEnd);
    expect(root.props.onTouchCancel).toBe(touches.onTouchCancel);
    touches.onTouchStart();
    world.summary = view('not_shown');
    expect((await h.state()).summary).toBe('empty');
    lift(); await later();
    expect((await h.state()).summary).toBe('not_shown');
  });
});

describe('STORY-120 the Standard "Add a report" button', () => {
  it('STORY-120 AC6 floats and does not wait for the results', async () => {
    const { tree } = await home('standard', 'summary').state();
    expect(byTestId(tree, 'add-report')).not.toBeNull();
    expect(byTestId(byTestId(tree, 'home-results')!.children, 'add-report')).toBeNull();
  });
});

describe('STORY-120 the update offer', () => {
  it('STORY-120 AC9 one found while Home is on screen waits until Home is opened again or the app comes to the front', async () => {
    const offer: UpdateOffer = { version: '1.4.0', downloadUrl: 'https://example.test/1.4.0' };
    const found: UpdateCheck = { saved: async () => ({ offer: null, available: null }), latest: async () => offer, check: async () => offer, dismiss: async () => {} };
    const store = createUpdateStore();
    store.homeShown();
    store.attach(found); await store.refresh();
    expect(store.view().offer).toBeNull();
    store.reveal();
    expect(store.view().offer).toEqual(offer);
  });
});
