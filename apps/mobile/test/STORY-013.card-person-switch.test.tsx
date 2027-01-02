// STORY-013 AC-8 (design ruling s5-b9-a11, part 3): after a change of person, one person's counts are never shown under another's name, not for one render.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byTestId, renderSettled, resetRender, textOf } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({
  who: 'A', counts: {} as Record<string, () => Promise<unknown>>, cache: new Map<string, { waiting: number; checked: number }>(),
  said: [] as [string, string][],
}));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
// every sentence drawn is written down with the person on screen at that moment
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: { count?: number }) => { const s = o?.count === undefined ? k : `${k}:${o.count}`; world.said.push([world.who, s]); return s; } }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', useWindowDimensions: () => ({ width: 360, height: 640, scale: 2, fontScale: 1 }), StyleSheet: { create: <T,>(s: T) => s } }));
vi.mock('../src/CalmShell.tsx', async () => ({ CalmShell: (p: { children: unknown }) => p.children, InShellScroll: (await import('react')).createContext(false), ShellScrollRef: (await import('react')).createContext(null) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ heading: {}, body: {} }), Banner: 'View', Button: 'Pressable' }));
vi.mock('../src/home/AddReportFab.tsx', () => ({ AddReportFab: 'View' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'View' }));
vi.mock('../src/reports/ReportsTab.tsx', () => ({ ReportsContent: 'View' }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: 'View' }));
vi.mock('../src/trends/TrendsPage.tsx', () => ({ TrendsPage: 'View' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'View', PersonLoadState: 'View', WhoseLoaded: 'View' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { counts: (_t: string, id: string) => world.counts[id]!() } }));
vi.mock('../src/review/access.ts', () => ({ setReviewAccess: () => {}, useReviewAccess: () => 'owner', mayAnswer: () => true, openValuesToCheck: () => {}, cachedCounts: (id: string) => world.cache.get(id), cacheCounts: (id: string, c: { waiting: number; checked: number }) => world.cache.set(id, c) }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'me', buildFamily: () => ({ role: 'owner', people: [] }), log: () => {} }));

const { ReviewCard } = await import('../src/review/ReviewCard.tsx');
const { CalmHost } = await import('../src/CalmHost.tsx');
const choice = { resolve: () => ({ personId: world.who }) } as never;
const token = async () => 'token';
const card = () => <ReviewCard look="standard" choice={choice} token={token} online />;
const calm = () => <CalmHost api={{ loadFamilyRows: async () => ({ ok: true }) } as never} token={token} tab="home" onTab={() => {}} onSettings={() => {}} online choice={choice} />;
const has = (n: number, m: number) => async () => ({ ok: true, waiting: n, checked: m });
const fails = async () => ({ ok: false, code: 'failed' });
const show = async (who: string, el: () => React.ReactElement) => { world.who = who; return renderSettled(el()); };
const saidTo = (who: string) => world.said.filter((s) => s[0] === who).map((s) => s[1]);
beforeEach(() => { resetRender(); world.cache.clear(); world.said = []; world.who = 'A'; });

describe('STORY-013 AC-8 the card after a change of person (Android)', () => {
  it('STORY-013 AC-8 A, B, A: the card of A is back with A\'s count', async () => {
    world.counts = { A: has(3, 1), B: has(7, 2) };
    await show('A', card); await show('B', card);
    const tree = await show('A', card);
    expect(byTestId(tree, 'review-card')).not.toBeNull();
    expect(textOf(tree)).toContain('look.phone.toCheck:3');
    expect(saidTo('A')).not.toContain('look.phone.toCheck:7'); expect(saidTo('B')).not.toContain('look.phone.toCheck:3');
  });
  it('STORY-013 AC-8 while B\'s counts are still loading, nothing of A is drawn under B', async () => {
    world.counts = { A: has(3, 1), B: () => new Promise(() => {}) };
    await show('A', card);
    const tree = await show('B', card);
    expect(byTestId(tree, 'review-card')).toBeNull(); expect(saidTo('B')).toEqual([]);
  });
  it('STORY-013 AC-8 a failed read for A does not show as a failure for B', async () => {
    world.counts = { A: fails, B: () => new Promise(() => {}) };
    expect(byTestId(await show('A', card), 'review-card-error')).not.toBeNull();
    expect(byTestId(await show('B', card), 'review-card')).toBeNull();
  });
  it('STORY-013 AC-8 Calm Home: A has no values; B\'s Home never says "No results yet" on A\'s answer', async () => {
    world.counts = { A: has(0, 0), B: () => new Promise(() => {}) };
    expect(textOf(await show('A', calm))).toContain('calm.tab.noResults');
    world.said = [];
    await show('B', calm);
    expect(saidTo('B')).not.toContain('calm.tab.noResults');
  });
});
