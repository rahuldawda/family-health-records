// STORY-014 and STORY-028 where S5-A11 meets S5-B8 (web): Calm Home's order, the way in from Home when every value of a first report still waits, whose values "Check them" opens,
// and nothing of it left after a sign-out. The real CalmHost, CalmTab, summary provider and region, Values to check card and review access; only the reads are faked.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import type { SummaryReadResult } from '@fhr/core';
import { row } from './helpers/summary-fixtures.ts';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ person: 'p1', counts: { waiting: 0, checked: 0 }, went: [] as string[] }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks, useLayoutEffect: () => {} }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('../src/router.ts', () => ({ navigate: (path: string) => world.went.push(path) }));
vi.mock('../src/CalmShell.tsx', () => ({ CalmShell: (p: { children: unknown }) => p.children }));
vi.mock('../src/Heading.tsx', () => ({ PageTitle: 'h1' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'footer' }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: () => <button data-testid="home-emergency" /> }));
vi.mock('../src/trends/TrendsPage.tsx', () => ({ TrendsPage: 'div' }));
vi.mock('../src/reports/ReportsTab.tsx', () => ({ ReportsContent: 'div' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'div', PersonLoadState: 'div' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { counts: async () => ({ ok: true, ...world.counts }) } }));
vi.mock('../src/review/pictures.ts', () => ({ stopRasteriser: () => {} }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'me', buildFamily: () => ({ role: 'owner', people: [{ id: 'p-me', isYou: true }] }) }));

const { CalmHost } = await import('../src/CalmHost.tsx');
const { SummaryProvider } = await import('../src/summary/SummaryProvider.tsx');
const { clearReviewAccess, mayAnswer, reviewTarget } = await import('../src/review/access.ts');

const rows = { ok: true as const, profiles: [{ id: 'p1', full_name: 'Test Person', account_id: null, managed_by: null }], memberships: [{ account_id: 'me', role: 'owner', own_profile_id: 'p-me' }] };
const family = { loadFamilyRows: async () => rows } as never;
const choice = { resolve: () => ({ personId: world.person }) } as never;
const token = async () => 'token';
const home = (read: SummaryReadResult) => (
  <SummaryProvider choice={choice} read={async () => read} family={family} getToken={token} online>
    <CalmHost api={family} token={token} tab="home" online choice={choice} addReport={<button data-testid="add-report" />} />
  </SummaryProvider>
);
const ids = (nodes: (Node | string)[]): string[] => nodes.flatMap((n) => (typeof n === 'string' ? [] : [...(typeof n.props['data-testid'] === 'string' ? [n.props['data-testid']] : []), ...ids(n.children)]));
const tap = (tree: (Node | string)[], id: string) => (byTestId(tree, id)!.props.onClick as () => void)();

beforeEach(() => { resetRender(); clearReviewAccess(); world.person = 'p1'; world.counts = { waiting: 0, checked: 0 }; world.went = []; });

describe('STORY-014 Home when the health summary and Values to check are both there (web)', () => {
  it('STORY-014 STORY-028 Calm Home order: summary, Values to check, Emergency card, Add a report', async () => {
    world.counts = { waiting: 2, checked: 1 };
    const got = ids(await renderSettled(home({ ok: true, rows: [row()], pending: 2, reports: 1 })));
    const at = ['summary', 'review-card', 'home-emergency', 'add-report'].map((id) => got.indexOf(id));
    expect(at.every((i) => i >= 0), got.join(' ')).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
  it('STORY-014 a first report with only waiting values: "Check them" on Home opens Values to check for the person on screen', async () => {
    world.counts = { waiting: 3, checked: 0 };
    const tree = await renderSettled(home({ ok: true, rows: [], pending: 3, reports: 1 }));
    expect(byTestId(tree, 'review-card')).toBeNull(); // the waiting panel is the one way in (S5-A11 question 5)
    tap(tree, 'summary-waiting-check');
    expect(world.went).toEqual(['/values-to-check']);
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
    const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
    expect(app).toMatch(/const signOut = async \(\) => \{[^\n]*resetTrendHop\(\);[^\n]*setAuth\('out'\)/);
    expect(app).toMatch(/if \(auth !== 'in' && auth !== 'loading'\) clearReviewAccess\(\);/);
  });
  it('STORY-014 STORY-028 at 1280 the Values to check card sits in the right column, above the emergency card (contract S5-B8 section 2)', () => {
    const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
    expect(css).toContain('.home:has(> .summary) > .review-card, .home:has(> .summary) > .ec-home { grid-column: 2; grid-row: 3; align-self: start; }');
    expect(css).toContain('.home:has(> .summary) > .review-card ~ .ec-home { grid-row: 4; }');
  });
});
