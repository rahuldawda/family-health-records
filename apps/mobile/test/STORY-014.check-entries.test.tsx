// STORY-014 and STORY-028 where S5-A11 meets S5-B8 (Android): Calm Home's order, the way in from Home when every value of a first report still waits, whose values "Check them" opens,
// and nothing of it left after a sign-out. The real CalmHost, CalmTab, summary provider and region, Values to check card and review access; only the reads are faked.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import type { SummaryReadResult } from '@fhr/core';
import { fine, row } from './helpers/summary-fixtures.ts';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ person: 'p1', counts: { waiting: 0, checked: 0 }, fail: false, role: 'owner', opened: 0 }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks, }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', useWindowDimensions: () => ({ width: 360, height: 800, scale: 1, fontScale: 1 }), StyleSheet: { create: <T,>(s: T) => s }, AccessibilityInfo: { setAccessibilityFocus: () => {} }, findNodeHandle: () => null }));
vi.mock('../src/CalmShell.tsx', async () => ({ CalmShell: (p: { children: unknown }) => p.children, InShellScroll: (await import('react')).createContext(false), ShellScrollRef: (await import('react')).createContext(null) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ heading: {}, body: {} }), Banner: 'View', Button: 'Pressable' }));
vi.mock('../src/summary/Glyph.tsx', () => ({ SummaryGlyph: 'View' }));
vi.mock('../src/RangeStatus.tsx', () => ({ RangeStatus: 'View', StatusChip: 'View' }));
vi.mock('../src/home/AddReportFab.tsx', () => ({ AddReportFab: () => <View testID="add-report" /> }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'View' }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: () => <View testID="home-emergency" /> }));
vi.mock('../src/trends/TrendsPage.tsx', () => ({ TrendsPage: 'View' }));
vi.mock('../src/reports/ReportsTab.tsx', () => ({ ReportsContent: 'View' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'View', PersonLoadState: 'View', WhoseLoaded: 'View' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { counts: async () => (world.fail ? { ok: false, code: 'failed' } : { ok: true, ...world.counts }) } }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'me', buildFamily: () => ({ role: world.role, people: [{ id: 'p-me', isYou: true }] }) }));

const { CalmHost } = await import('../src/CalmHost.tsx');
const { SummaryProvider } = await import('../src/summary/SummaryProvider.tsx');
const { clearReviewAccess, mayAnswer, registerReviewOpener, reviewTarget } = await import('../src/review/access.ts');
const { View } = await import('react-native');

const rows = { ok: true as const, profiles: [{ id: 'p1', full_name: 'Test Person', account_id: null, managed_by: null }], memberships: [{ account_id: 'me', role: 'owner', own_profile_id: 'p-me' }] };
const family = { loadFamilyRows: async () => rows } as never;
const choice = { resolve: () => ({ personId: world.person }) } as never;
const token = async () => 'token';
const home = (read: SummaryReadResult) => (
  <SummaryProvider choice={choice} read={async () => read} family={family} getToken={token} online>
    <CalmHost api={family} token={async () => 'token'} tab="home" onTab={() => {}} onSettings={() => {}} onOpenEmergency={() => {}} online choice={choice} addReport={{ canAdd: true, onOpen: () => {} }} />
  </SummaryProvider>
);
const ids = (nodes: (Node | string)[]): string[] => nodes.flatMap((n) => (typeof n === 'string' ? [] : [...(typeof n.props.testID === 'string' ? [n.props.testID] : []), ...ids(n.children)]));
const tap = (tree: (Node | string)[], id: string) => (byTestId(tree, id)!.props.onPress as () => void)();

beforeEach(() => { resetRender(); clearReviewAccess(); world.person = 'p1'; world.fail = false; world.role = 'owner'; world.counts = { waiting: 0, checked: 0 }; world.opened = 0; registerReviewOpener(() => { world.opened += 1; }); });

describe('STORY-014 Home when the health summary and Values to check are both there (Android)', () => {
  it('STORY-014 STORY-028 STORY-120 Calm Home order: Emergency card, Values to check, summary, Add a report (OD-046)', async () => {
    world.counts = { waiting: 2, checked: 1 };
    const got = ids(await renderSettled(home({ ok: true, rows: [row()], pending: 2, reports: 1 })));
    const at = ['home-emergency', 'review-card', 'summary', 'add-report'].map((id) => got.indexOf(id));
    expect(at.every((i) => i >= 0), got.join(' ')).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
  it('STORY-014 a first report with only waiting values: "Check them" on Home opens Values to check for the person on screen', async () => {
    world.counts = { waiting: 3, checked: 0 };
    const tree = await renderSettled(home({ ok: true, rows: [], pending: 3, reports: 1 }));
    expect(byTestId(tree, 'review-card')).toBeNull(); // the waiting panel is the one way in (S5-A11 question 5)
    tap(tree, 'summary-waiting-check');
    expect(world.opened).toBe(1);
    expect(reviewTarget()).toEqual({ personId: 'p1', documentId: null });
  });
  it('STORY-014 after a change of person "Check them" opens the new person, never the one before', async () => {
    await renderSettled(home({ ok: true, rows: [], pending: 3, reports: 1 }));
    world.person = 'p2';
    tap(await renderSettled(home({ ok: true, rows: [], pending: 1, reports: 1 })), 'summary-waiting-check');
    expect(reviewTarget().personId).toBe('p2');
  });
  it('STORY-014 a sign-out leaves no review person, no right to answer and no card-to-trend hop', async () => {
    tap(await renderSettled(home({ ok: true, rows: [], pending: 3, reports: 1 })), 'summary-waiting-check');
    clearReviewAccess();
    expect(reviewTarget()).toEqual({ personId: null, documentId: null });
    expect(mayAnswer('p1')).toBe(false);
    const root = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');
    const from = root.indexOf('const endOffline = useCallback');
    const end = root.slice(from, root.indexOf('const rt = await offlineRuntime', from));
    expect(end).toContain('resetTrendHop();');
    expect(end).toContain("if (reason === 'sign_out') await flushReviewForSignOut(); else dropReviewHold();");
    expect(end).toContain('clearReviewAccess();');
  });
});

describe('STORY-028 AC-7 the count of waiting values is said once, by the card while it shows it (Android)', () => {
  const high = { ok: true as const, rows: [row()], pending: 2, reports: 1 };
  const noneHigh = { ok: true as const, rows: [fine('LDL_C', '90', '2026-06-14')], pending: 2, reports: 1 };
  const draw = async (read: SummaryReadResult) => { const got = ids(await renderSettled(home(read))); return { card: got.includes('review-card-count'), line: got.includes('summary-waiting-more') }; };

  it('STORY-028 STORY-013 the card shows the count: the summary does not say it again under the last section', async () => {
    world.counts = { waiting: 2, checked: 1 };
    expect(await draw(high)).toEqual({ card: true, line: false });
  });
  it('STORY-028 under "No High or Low in the latest results" the line stays, card or not', async () => {
    world.counts = { waiting: 2, checked: 1 };
    expect(await draw(noneHigh)).toEqual({ card: true, line: true });
  });
  it('STORY-028 a person who may not answer has no card and keeps the line', async () => {
    world.counts = { waiting: 2, checked: 1 };
    world.role = 'viewer';
    expect(await draw(high)).toEqual({ card: false, line: true });
  });
  it('STORY-028 counts that could not be read: the card says so and the line stays', async () => {
    world.fail = true;
    const got = ids(await renderSettled(home(high)));
    expect(got).toContain('review-card-error');
    expect(got).toContain('summary-waiting-more');
  });
  it('STORY-013 Home shown again reads the counts again: nothing waits any more, so the card goes', async () => {
    world.counts = { waiting: 1, checked: 1 };
    expect((await draw(high)).card).toBe(true);
    resetRender(); // Home left and opened again
    world.counts = { waiting: 0, checked: 2 };
    expect((await draw({ ...high, pending: 0 }))).toEqual({ card: false, line: false });
  });
  it('STORY-013 a read that fails on the way back keeps the card as it was', async () => {
    world.counts = { waiting: 1, checked: 1 };
    await draw(high);
    resetRender();
    world.fail = true;
    expect(await draw(high)).toEqual({ card: true, line: false });
  });
});
