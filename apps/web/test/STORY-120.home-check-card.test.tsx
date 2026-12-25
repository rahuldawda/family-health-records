// STORY-120 OD-046 (qa-lead, 25 Dec 2026), web: while a value waits, "Values to check" stands after the emergency card and before the results, for the same people as before; nothing waiting, no card.
// The real Home of both looks, summary provider and region, card and review access; only the reads are faked. Where it stands on a wide web page is e2e/web/STORY-120-home-check-card.spec.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SummaryReadResult } from '@fhr/core';
import { row } from './helpers/summary-fixtures.ts';
import { renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ person: 'p1', counts: { waiting: 0, checked: 0 }, fail: false, role: 'owner', went: [] as string[] }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks, useLayoutEffect: () => {} }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('../src/router.ts', () => ({ navigate: (path: string) => world.went.push(path) }));
vi.mock('../src/CalmShell.tsx', () => ({ CalmShell: (p: { children: unknown }) => p.children }));
vi.mock('../src/Heading.tsx', () => ({ PageTitle: 'h1' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'footer' }));
vi.mock('../src/home/ShowDoctorSlot.tsx', () => ({ ShowDoctorSlot: () => null }));
vi.mock('../src/home/AddReportFab.tsx', () => ({ AddReportFab: () => null }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: () => <button data-testid="home-emergency" /> }));
vi.mock('../src/trends/TrendsPage.tsx', () => ({ TrendsPage: 'div' }));
vi.mock('../src/reports/ReportsTab.tsx', () => ({ ReportsContent: 'div' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'div', PersonLoadState: 'div' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { counts: async () => (world.fail ? { ok: false, code: 'failed' } : { ok: true, ...world.counts }) } }));
vi.mock('../src/review/pictures.ts', () => ({ stopRasteriser: () => {} }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'me', buildFamily: () => ({ role: world.role, people: [{ id: 'p-me', isYou: true }] }) }));

const { CalmHost } = await import('../src/CalmHost.tsx');
const { HomeScreen } = await import('../src/HomeScreen.tsx');
const { SummaryProvider } = await import('../src/summary/SummaryProvider.tsx');
const { clearReviewAccess } = await import('../src/review/access.ts');

const rows = { ok: true as const, profiles: [{ id: 'p1', full_name: 'Test Person', account_id: null, managed_by: null }], memberships: [{ account_id: 'me', role: 'owner', own_profile_id: 'p-me' }] };
const family = { loadFamilyRows: async () => rows } as never;
const choice = { resolve: () => ({ personId: world.person }) } as never;
const token = async () => 'token';
type Look = 'standard' | 'calm';
const home = (look: Look, read: SummaryReadResult) => (
  <SummaryProvider choice={choice} read={async () => read} family={family} getToken={token} online>
    {look === 'calm' ? (
      <CalmHost api={family} token={token} tab="home" online choice={choice} addReport={<button data-testid="add-report" />} />
    ) : (
      <HomeScreen choice={choice} token={token} family={family} online />
    )}
  </SummaryProvider>
);
const ids = (nodes: (Node | string)[]): string[] => nodes.flatMap((n) => (typeof n === 'string' ? [] : [...(typeof n.props['data-testid'] === 'string' ? [n.props['data-testid']] : []), ...ids(n.children)]));
beforeEach(() => { resetRender(); clearReviewAccess(); world.person = 'p1'; world.fail = false; world.role = 'owner'; world.counts = { waiting: 0, checked: 0 }; world.went = []; vi.stubGlobal('document', { title: '' }); });

const read: SummaryReadResult = { ok: true, rows: [row()], pending: 2, reports: 1 };
/** The ids Home draws, in order: the order they are read in. */
const drawn = async (look: Look) => ids(await renderSettled(home(look, read)));

describe.each(['standard', 'calm'] as const)('STORY-120 OD-046 "Values to check" on %s Home (web)', (look) => {
  it.each<[string, string, string]>([['the owner', 'owner', 'p1'], ['a caregiver', 'caregiver', 'p1'], ['a member, for their own person', 'member', 'p-me']])(
    'STORY-120 OD-046 while a value waits %s has the card after the emergency card and before the results, once', async (_, role, person) => {
      world.role = role;
      world.person = person;
      world.counts = { waiting: 2, checked: 1 };
      const got = await drawn(look);
      const at = ['home-emergency', 'review-card', 'summary'].map((id) => got.indexOf(id));
      expect(at.every((i) => i >= 0), got.join(' ')).toBe(true);
      expect(at, got.join(' ')).toEqual([...at].sort((a, b) => a - b));
      expect(got.filter((id) => id === 'review-card')).toHaveLength(1);
    });
  it.each<[string, string]>([['a viewer', 'viewer'], ['a member, for another person', 'member']])('STORY-120 OD-046 %s has no card, above the results or anywhere', async (_, role) => {
    world.role = role;
    world.counts = { waiting: 2, checked: 1 };
    const got = await drawn(look);
    expect(got).toContain('summary');
    expect(got).not.toContain('review-card');
  });
  it('STORY-120 OD-046 when nothing waits the card is gone', async () => {
    world.counts = { waiting: 0, checked: 3 };
    const got = await drawn(look);
    expect(got).toContain('summary');
    expect(got).not.toContain('review-card');
  });
});
