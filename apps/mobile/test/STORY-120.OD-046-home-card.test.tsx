// STORY-120, OD-046 (Android): "Values to check" stands above the results while a value waits, and Home is drawn with the count already right after the last check, so nothing jumps up.
// Home, the card, the kept counts and the review's own store are the real ones; only the server's answers are faked. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => {
  return { counts: null as { waiting: number; checked: number } | null, asked: 0, reply: (async () => ({ ok: true })) as () => Promise<unknown>, waiting: 1, cleanups: [] as (() => void)[], store: null as any, read: null as null | (() => Promise<unknown>), box: null as any, said: [] as string[] };
});
vi.mock('react', async (load) => {
  const { hooks } = await import('./helpers/mini-render.ts');
  // the renderer runs no clean-ups: they are kept, so that "the review goes off the screen" can be played
  const useEffect = (fn: () => unknown, deps?: unknown[]) => hooks.useEffect(() => { const c = fn(); if (typeof c === 'function') world.cleanups.push(c as () => void); }, deps);
  return { ...(await load<typeof import('react')>()), ...hooks, useEffect };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: { count?: number }) => (o?.count === undefined ? k : `${k} ${o.count}`) }) }));
vi.mock('../src/review/api.ts', () => ({
  reviewApi: {
    counts: () => { world.asked += 1; if (world.read) return world.read(); return world.counts ? Promise.resolve({ ok: true, ...world.counts }) : new Promise(() => {}); },
    load: async () => ({ ok: true, docs: [{ id: 'd1', status: 'ready', deletedAt: null, docDate: null, createdAt: '2026-01-01' }], values: Array.from({ length: world.waiting }, (_, i) => ({ id: `v${i}`, documentId: 'd1', profileId: 'A', pageNo: 1, bbox: null, rawText: '', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: null, unitNormalised: null, refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending' })) }),
    answer: () => world.reply(),
  },
}));
vi.mock('../src/review/pictures.ts', () => ({ stopRasteriser: () => {} }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready' }) }));
vi.mock('../src/summary/SummaryProvider.tsx', () => ({ useSummary: () => ({ personId: 'A', view: { kind: 'empty' }, online: true, waiting: { by: null, canConfirm: false }, retry: () => {}, refresh: () => {} }) }));
vi.mock('../src/summary/SummaryRegion.tsx', () => ({ SummaryRegion: () => <View testID="summary" /> }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: () => <View testID="emergency" /> }));
vi.mock('../src/home/ShowDoctorSlot.tsx', () => ({ ShowDoctorSlot: () => null }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: () => null }));
vi.mock('../src/reports/ReportsTab.tsx', () => ({ ReportsContent: () => null }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', StyleSheet: { create: <T,>(s: T) => s }, useColorScheme: () => 'light', useWindowDimensions: () => ({ width: 360, fontScale: 1 }), AccessibilityInfo: { announceForAccessibility: (words: string) => { world.said.push(words); } }, findNodeHandle: () => null, Linking: {}, AppState: { addEventListener: () => ({ remove: () => {} }) } }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ body: {}, heading: {} }), useSnackbarMs: () => 8000, Button: 'Button', Banner: 'Banner' }));
vi.mock('../src/title-cap.ts', () => ({ useTitleCap: () => ({ style: {} }) }));
vi.mock('../src/home/home-scroll.ts', () => ({ setHomeScroller: () => {} }));
vi.mock('../src/update/UpdateSlot.tsx', () => ({ UpdateSlot: () => null }));
vi.mock('../src/home/AddReportFab.tsx', () => ({ AddReportFab: () => null, fabReserve: () => 0 }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: () => null, PersonLoadState: () => null, WhoseLoaded: () => null }));
vi.mock('../src/CalmShell.tsx', async () => { const { createContext } = await import('react'); return { InShellScroll: createContext(false), ShellScrollRef: createContext(null) }; });
vi.mock('../src/reports/hostScroll.ts', async () => ({ HostScrollContext: (await import('react')).createContext(null) }));
const { View } = await import('react-native');
const { HomeScreen } = await import('../src/HomeScreen.tsx');
const { CalmTab } = await import('../src/CalmTab.tsx');
const { ValuesToCheckSlot } = await import('../src/home/ValuesToCheckSlot.tsx');
const { useReviewStore } = await import('../src/review/useReview.ts');
const { clearReviewAccess, setReviewAccess } = await import('../src/review/access.ts');
const { ReviewCard } = await import('../src/review/ReviewCard.tsx');

const token = async () => `x.${btoa(JSON.stringify({ sub: 'me' }))}.y`;
const later = () => new Promise((r) => setTimeout(r, 0));
const choice = { resolve: () => ({ personId: 'A' }) } as never;
const home = (look: 'standard' | 'calm') => (look === 'standard'
  ? <HomeScreen choice={choice} token={token} online />
  : <CalmTab tab="home" status="empty" role="owner" choice={choice} review={(onCounts) => <ValuesToCheckSlot look="calm" choice={choice} token={token} onAnswered={onCounts} />} />);
const hidden = (n: Node) => (n.props.style as { display?: string } | undefined)?.display === 'none';
const seen = (nodes: (Node | string)[]): string[] => nodes.flatMap((n) => (typeof n === 'string' || hidden(n) ? [] : [...(typeof n.props['testID'] === 'string' ? [n.props['testID'] as string] : []), ...seen(n.children)]));
/** What a person sees of Home's results, in page order, and the count the card says. */
async function drawHome(look: 'standard' | 'calm') {
  const tree = await renderSettled(home(look));
  const count = byTestId(tree, 'review-card-count');
  return { parts: seen(tree).filter((id) => ['emergency', 'review-card', 'home-results-loading', 'summary'].includes(id)), count: count ? String(count.children[0]) : null };
}
/** What says how many wait: Calm's card, and in Standard the line beside the date (STORY-132). */
const says = (look: 'standard' | 'calm', n: number) => `${look === 'calm' ? 'review.card.count' : 'look.phone.toCheck'} ${n}`;
const keep = (store: unknown) => { world.store = store; };
function Review() { keep(useReviewStore(token)); return null; }
/** Home first (it keeps the count), then the review with `waiting` values, the first of them open. */
async function intoReview(look: 'standard' | 'calm', waiting: number) {
  world.waiting = waiting; world.counts = { waiting, checked: 1 };
  expect(await drawHome(look)).toEqual({ parts: ['emergency', 'review-card', 'summary'], count: says(look, waiting) });
  resetRender(); world.cleanups.length = 0;
  await renderSettled(<Review />);
  await world.store.load('A');
  world.store.start();
  const cleanups = world.cleanups.splice(0);
  // React draws the next screen first and only then cleans up after the review: `open` then `clean`. From here the server is slow: no count comes back.
  const open = () => { resetRender(); world.asked = 0; world.counts = null; };
  const clean = () => { for (const c of cleanups) c(); };
  return { open, clean, leave: () => { clean(); open(); } };
}

beforeEach(() => { resetRender(); clearReviewAccess(); setReviewAccess({ role: 'owner', ownPersonId: 'A' }); world.reply = async () => ({ ok: true }); world.read = null; world.cleanups.length = 0; });

describe.each(['standard', 'calm'] as const)('STORY-120 OD-046 "Values to check" above the results (Android, %s)', (look) => {
  it('STORY-120 OD-046 after the last value is checked, the first drawing of Home has no card and no loading line, before any count comes back', async () => {
    const { open, clean } = await intoReview(look, 1);
    world.store.answer('matches');
    await world.store.leave(); // "Done": the answer is in before Home is drawn
    open();
    const first = { parts: ['emergency', 'summary'], count: null };
    expect(await drawHome(look)).toEqual(first);
    clean();
    expect(await drawHome(look)).toEqual(first);
  });
  it('STORY-120 OD-046 one of two checked: the first drawing says one', async () => {
    const { leave } = await intoReview(look, 2);
    world.store.answer('notResult');
    await world.store.leave();
    leave();
    expect(await drawHome(look)).toEqual({ parts: ['emergency', 'review-card', 'summary'], count: says(look, 1) });
  });
  it('STORY-120 OD-046 left while "Undo" still shows ("Home" tapped): Home is drawn at once with the kept count, the card goes once the server accepts, and the count is read only then', async () => {
    let accept!: () => void;
    world.reply = () => new Promise((r) => { accept = () => r({ ok: true }); });
    const { leave } = await intoReview(look, 1);
    world.store.answer('matches');
    leave();
    expect(await drawHome(look)).toEqual({ parts: ['emergency', 'review-card', 'summary'], count: says(look, 1) });
    expect(world.asked).toBe(0);
    accept(); await later(); await later();
    expect(await drawHome(look)).toEqual({ parts: ['emergency', 'summary'], count: null });
    expect(world.asked).toBe(1);
  });
  it('STORY-120 OD-046 an answer that is not saved changes nothing: the card says what it said', async () => {
    world.reply = async () => ({ ok: false, kind: 'server' });
    const { leave } = await intoReview(look, 1);
    world.store.answer('matches');
    await world.store.leave();
    leave();
    expect(await drawHome(look)).toEqual({ parts: ['emergency', 'review-card', 'summary'], count: says(look, 1) });
  });
});

describe.each(['standard', 'calm'] as const)('STORY-120 OD-046 "Try again" keeps its box until the answer (Android, %s)', (look) => {
  const answers = [
    ['the card', { ok: true, waiting: 1, checked: 1 }, ['emergency', 'review-card', 'summary'], false],
    ['nothing', { ok: true, waiting: 0, checked: 2 }, ['emergency', 'summary'], false],
    ['the same box again', { ok: false, code: 'failed' }, ['emergency', 'review-card', 'summary'], true],
  ] as const;
  it.each(answers)('STORY-120 OD-046 while it reads, the box stays and the button is off; then %s', async (_, answer, parts, failed) => {
    world.read = async () => ({ ok: false, code: 'failed' });
    const box = async () => {
      const tree = await renderSettled(home(look));
      const button = byTestId(tree, 'review-card-retry');
      return { parts: seen(tree).filter((id) => ['emergency', 'review-card', 'home-results-loading', 'summary'].includes(id)), failed: byTestId(tree, 'review-card-error') !== null, busy: !!button && button.props.disabled === true, button };
    };
    const before = await box();
    expect(before).toMatchObject({ parts: ['emergency', 'review-card', 'summary'], failed: true, busy: false });
    let end!: () => void;
    world.read = () => new Promise((r) => { end = () => r(answer); });
    world.asked = 0;
    (before.button!.props.onPress as () => void)();
    const during = await box();
    expect(during).toMatchObject({ parts: ['emergency', 'review-card', 'summary'], failed: true, busy: true });
    (during.button!.props.onPress as () => void)(); // a second press asks nothing more
    await box();
    expect(world.asked).toBe(1);
    end(); await later(); await later();
    expect(await box()).toMatchObject({ parts: [...parts], failed, busy: false });
  });
});

describe('STORY-120 OD-046 a "Try again" that fails too is said again (Android)', () => {
  const parts = () => {
    const [, error, button] = world.box.props.children;
    return { error, banner: error.props.children, button };
  };

  /** The card's own element tree, keys and all: React keeps a node whose place and key are the same, and makes a new one for a new key. */
  function Probe() { world.box = ReviewCard({ look: 'standard', choice, token, online: true }); return null; }
  const draw = async () => { await renderSettled(<Probe />); return parts(); };
  async function failTwice(check: (now: ReturnType<typeof parts>, before: ReturnType<typeof parts>, failures: number) => void) {
    world.read = async () => ({ ok: false, code: 'failed' });
    let before = await draw();
    check(before, before, 1);
    for (const failures of [2, 3]) {
      (before.button.props.onPress as () => void)();
      await draw(); await later();
      const now = await draw();
      check(now, before, failures);
      before = now;
    }
  }
  it('STORY-120 OD-046 the first failure is the live region\'s to say; each later one is announced, and nothing is drawn anew, so focus stays', async () => {
    world.said.length = 0;
    await failTwice((now, before, failures) => {
      expect(world.said).toEqual(Array.from({ length: failures - 1 }, () => 'common.loadFailed'));
      expect([now.error.key, now.banner.key, now.button.key, now.button.props.testID]).toEqual([before.error.key, before.banner.key, before.button.key, 'review-card-retry']);
    });
  });
});
