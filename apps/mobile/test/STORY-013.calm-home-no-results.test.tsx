// STORY-013 AC-8 (design review of #125, NAVIGATION 11.4): Calm Home never says "No results yet" when values are waiting or checked, or before that is known. Runs the real CalmHost, CalmTab and Values to check card.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byTestId, renderSettled, resetRender, textOf } from './helpers/mini-render.ts';

const counts = vi.hoisted(() => ({ next: (): Promise<unknown> => new Promise(() => {}), cache: new Map<string, { waiting: number; checked: number }>(), mayAnswer: true }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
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
vi.mock('../src/review/api.ts', () => ({ reviewApi: { counts: () => counts.next() } }));
vi.mock('../src/review/access.ts', () => ({ setReviewAccess: () => {}, useReviewAccess: () => 'member', mayAnswer: () => counts.mayAnswer, openValuesToCheck: () => {}, cachedCounts: (id: string) => counts.cache.get(id), cacheCounts: (id: string, c: { waiting: number; checked: number }) => counts.cache.set(id, c) }));

const { CalmHost } = await import('../src/CalmHost.tsx');
const choice = { resolve: () => ({ personId: 'p1' }) } as never;
const answer = (waiting: number, checked: number) => { counts.next = async () => ({ ok: true, waiting, checked }); };
// the host's own family read is not under test: it succeeds
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'me', buildFamily: () => ({ role: 'member', people: [] }) }));
const host = () => <CalmHost api={{ loadFamilyRows: async () => ({ ok: true }) } as never} token={async () => 'token'} tab="home" onTab={() => {}} onSettings={() => {}} online choice={choice} />;

const draw = async () => { const tree = await renderSettled(host()); return { says: textOf(tree).includes('calm.tab.noResults'), card: byTestId(tree, 'review-card') !== null }; };
beforeEach(() => { resetRender(); counts.cache.clear(); counts.mayAnswer = true; counts.next = () => new Promise(() => {}); });

describe('STORY-013 AC-8 Calm Home and "No results yet" (Android)', () => {
  it('STORY-013 AC-8 some values waiting and some checked: the card, and not the sentence', async () => { answer(3, 2); expect(await draw()).toEqual({ says: false, card: true }); });
  it('STORY-013 AC-8 values waiting, none checked yet (no card): not the sentence', async () => { answer(3, 0); expect(await draw()).toEqual({ says: false, card: false }); });
  it('STORY-013 AC-8 values waiting, a reader who may not answer (no card): not the sentence', async () => { answer(3, 2); counts.mayAnswer = false; expect(await draw()).toEqual({ says: false, card: false }); });
  it('STORY-013 AC-8 values checked, none waiting: not the sentence', async () => { answer(0, 5); expect((await draw()).says).toBe(false); });
  it('STORY-013 AC-8 no values at all: the sentence', async () => { answer(0, 0); expect(await draw()).toEqual({ says: true, card: false }); });
  it('STORY-013 AC-8 while the counts are loading, or when they could not be read: not the sentence', async () => {
    expect((await draw()).says).toBe(false);
    resetRender(); counts.next = async () => ({ ok: false, code: 'failed' });
    expect((await draw()).says).toBe(false);
  });
});
