// STORY-120 AC3 to AC9 (Android): nothing on Home moves when an awaited answer is held back and then arrives, and nothing moves under a finger. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateCheck, UpdateOffer } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ people: 'ready', summary: null as unknown, counts: (() => new Promise(() => {})) as () => Promise<unknown> }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', StyleSheet: { create: <T,>(s: T) => s }, useColorScheme: () => 'light', useWindowDimensions: () => ({ fontScale: 1 }), AccessibilityInfo: {}, findNodeHandle: () => null, Linking: {} }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ body: {} }), Button: () => null, Banner: () => null }));
vi.mock('../src/title-cap.ts', () => ({ useTitleCap: () => ({ style: {} }) }));
vi.mock('../src/home/home-scroll.ts', () => ({ setHomeScroller: () => {} }));
vi.mock('../src/update/UpdateSlot.tsx', () => ({ UpdateSlot: () => null }));
vi.mock('../src/home/ShowDoctorSlot.tsx', () => ({ ShowDoctorSlot: () => null }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: () => <View testID="emergency" /> }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { counts: () => world.counts() } }));
vi.mock('../src/review/access.ts', () => ({ useReviewAccess: () => 'owner', mayAnswer: () => true, openValuesToCheck: () => {}, cachedCounts: () => undefined, cacheCounts: () => {} }));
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
const { ValuesToCheckSlot } = await import('../src/home/ValuesToCheckSlot.tsx');
const { createUpdateStore } = await import('../src/update/store.ts');

const view = (kind: string, personId = 'A') => ({ personId, view: { kind }, online: true, waiting: { by: null, canConfirm: false }, retry: () => {}, refresh: () => {} });
const token = async () => 'token';
const later = () => new Promise((r) => setTimeout(r, 5));
/** The test ids a person can see and press: nothing under an element that is not displayed. */
const seen = (nodes: (Node | string)[]): string[] => nodes.flatMap((n) => (typeof n === 'string' || (n.props.style as { display?: string } | undefined)?.display === 'none' ? [] : [...(n.props.testID ? [String(n.props.testID)] : []), ...seen(n.children)]));
/** What waits for the answers; "Add a report" floats in Standard and is left out there. */
const RESULTS = { standard: ['summary', 'review-card'], calm: ['review-card', 'summary', 'add-report'] } as const;
type Held = 'people' | 'summary' | 'count' | 'add';

/** Home in `look` with `held` not answered yet; `answer()` lets it arrive. */
function home(look: 'standard' | 'calm', held: Held | null, o: { online?: boolean; counts?: () => Promise<unknown> } = {}) {
  const online = o.online ?? true;
  const choice = { resolve: () => ({ personId: world.people === 'ready' ? 'A' : null }) } as never;
  let added = held !== 'add';
  world.people = held === 'people' ? 'loading' : 'ready';
  world.summary = view(held === 'summary' ? 'loading' : 'empty');
  let release = () => {};
  const late = new Promise((r) => { release = () => r({ ok: true, waiting: 2, checked: 1 }); });
  world.counts = o.counts ?? (held === 'count' ? () => late : async () => ({ ok: true, waiting: 2, checked: 1 }));
  const el = () => look === 'standard'
    ? <HomeScreen choice={choice} token={token} online={online} />
    : <CalmTab tab="home" status="empty" role="owner" choice={choice} review={(onCounts) => <ValuesToCheckSlot look="calm" choice={choice} token={token} online={online} onAnswered={onCounts} />} addReport={{ canAdd: true, onOpen: () => {}, answered: added }} />;
  const answer = () => { world.people = 'ready'; world.summary = view('empty'); added = true; release(); };
  const state = async () => {
    const tree = await renderSettled(el());
    const visible = seen(tree);
    return { loading: visible.includes('home-results-loading'), emergency: visible.includes('emergency'), results: RESULTS[look].filter((id) => visible.includes(id)) as string[], summary: byTestId(tree, 'summary') ? textOf([byTestId(tree, 'summary')!]) : null, visible, tree };
  };
  return { state, answer };
}
beforeEach(async () => { touches.onTouchCancel(); await later(); resetRender(); });

describe.each([['standard', ['people', 'summary', 'count']], ['calm', ['people', 'summary', 'count', 'add']]] as const)('STORY-120 Home holds still (Android, %s)', (look, waited) => {
  it.each(waited as readonly Held[])('STORY-120 AC3 AC4 AC6 while %s has not answered: the emergency card, one "Loading results" line, nothing that waits; then all together', async (held) => {
    const h = home(look, held);
    expect(await h.state()).toMatchObject({ loading: true, emergency: true, results: [] });
    h.answer();
    expect(await h.state()).toMatchObject({ loading: false, emergency: true, results: [...RESULTS[look]] });
  });
  it('STORY-120 AC7 a summary that failed does not hold the others back', async () => {
    const h = home(look, null);
    world.summary = view('error');
    expect(await h.state()).toMatchObject({ loading: false, results: [...RESULTS[look]] });
  });
  it.each<[string, () => Promise<unknown>]>([['answers with a failure', async () => ({ ok: false, code: 'failed' })], ['cannot be made', async () => { throw new TypeError('no network'); }]])('STORY-120 AC7 a count that %s is shown in its place and holds nothing back', async (_, counts) => {
    const s = await home(look, null, { counts }).state();
    expect(s).toMatchObject({ loading: false, results: [...RESULTS[look]] });
    expect(s.visible).toContain('review-card-error');
  });
  it('STORY-120 AC7 offline, where no count is read, Home does not stay on "Loading results"', async () => {
    const s = await home(look, null, { online: false, counts: () => new Promise(() => {}) }).state();
    expect(s).toMatchObject({ loading: false, results: RESULTS[look].filter((id) => id !== 'review-card') });
  });
  it('STORY-120 AC8 the page reports its touches, and a new answer is drawn only after the finger has left', async () => {
    const h = home(look, null);
    const { tree } = await h.state();
    const page = (tree[0] as Node).props as { onTouchStart: () => void; onTouchEnd: (e: unknown) => void };
    page.onTouchStart();
    world.summary = view('not_shown');
    expect((await h.state()).summary).toBe('empty');
    page.onTouchEnd({ nativeEvent: { touches: [] } }); await later();
    expect((await h.state()).summary).toBe('not_shown');
  });
});

describe('STORY-120 "Add a report" in Standard', () => {
  it('STORY-120 AC6 STORY-132 AC10 is not on the page: "Add" is in the bottom bar, which waits for no result', async () => {
    const s = await home('standard', 'summary').state();
    expect(s.loading).toBe(true);
    expect(s.visible).not.toContain('add-report');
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
