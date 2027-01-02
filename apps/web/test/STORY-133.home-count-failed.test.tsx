// STORY-133 (web), asked for by the qa-lead: Standard Home on a laptop and on a phone when only the count of waiting values could not be read. The real Home, its provider, results and "Values to check"; only the reads are faked.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { row } from './helpers/summary-fixtures.ts';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ fail: true }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks, useLayoutEffect: () => {} }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: { count?: number }) => (o?.count === undefined ? k : `${k} ${o.count}`), i18n: { language: 'en-IN' } }) }));
vi.mock('../src/router.ts', () => ({ navigate: () => {} }));
vi.mock('../src/look/AboutBars.tsx', () => ({ AboutBars: 'span' })); // what a bar means: not asked here, and it needs an id of React's
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'div', PersonLoadState: 'div' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { counts: async () => (world.fail ? { ok: false, code: 'failed' } : { ok: true, waiting: 2, checked: 1 }) } }));
vi.mock('../src/review/pictures.ts', () => ({ stopRasteriser: () => {} }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'me', buildFamily: () => ({ role: 'owner', people: [{ id: 'p-me', isYou: true }] }) }));
vi.stubGlobal('document', { title: '', addEventListener: () => {}, removeEventListener: () => {}, querySelector: () => null, documentElement: { hasAttribute: () => false } });

const { HomeScreen } = await import('../src/HomeScreen.tsx');
const { SummaryProvider } = await import('../src/summary/SummaryProvider.tsx');
const { clearReviewAccess } = await import('../src/review/access.ts');

const rows = { ok: true as const, profiles: [{ id: 'p1', full_name: 'Test Person', account_id: null, managed_by: null }], memberships: [{ account_id: 'me', role: 'owner', own_profile_id: 'p-me' }] };
const family = { loadFamilyRows: async () => rows } as never;
const choice = { resolve: () => ({ personId: 'p1' }) } as never;
const token = async () => 'token';
const home = (size: 'laptop' | 'phone') => (
  <SummaryProvider choice={choice} read={async () => ({ ok: true, rows: [row()], pending: 2, reports: 1 })} family={family} getToken={token} online>
    <HomeScreen laptop={size === 'laptop'} phone={size === 'phone'} choice={choice} token={token} family={family} online uploadAnswered />
  </SummaryProvider>
);
const words = (n: Node | string | null): string => (n === null ? '' : typeof n === 'string' ? n : n.children.map(words).join(' ')).replace(/\s+/g, ' ').trim();

beforeEach(() => { resetRender(); clearReviewAccess(); world.fail = true; });

describe.each(['laptop', 'phone'] as const)('STORY-133 Home on a %s, the count of waiting values', (size) => {
  it('STORY-028 AC-7 STORY-133 only the count could not be read: the top line says so with "Try again", and the results still say how many wait', async () => {
    const tree = await renderSettled(home(size));
    expect(words(byTestId(tree, 'review-card-error'))).toContain('common.loadFailed'); expect(byTestId(tree, 'review-card-retry')).not.toBeNull();
    expect(words(byTestId(tree, 'summary-waiting-more'))).toBe('summary.waitingMore 2');
  });
  it('STORY-028 AC-7 STORY-133 the count was read: it stands in the top line, and the results do not say it again', async () => {
    world.fail = false;
    const tree = await renderSettled(home(size));
    expect(words(byTestId(tree, 'review-card-count'))).toBe('review.card.count 2'); expect(byTestId(tree, 'review-card-error')).toBeNull();
    expect(byTestId(tree, 'summary-waiting-more')).toBeNull();
  });
});
