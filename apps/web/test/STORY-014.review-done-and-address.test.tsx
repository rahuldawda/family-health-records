// STORY-014 AC-1 and AC-5 (design ruling s5-b9-a11, part 2), web: a value id in the address that is not this person's goes to Home without a word; the done state says for whom and only what is true.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({
  values: [] as unknown[], load: null as null | (() => Promise<unknown>), address: null as string | null,
  nav: [] as [string, boolean | undefined][], logs: [] as unknown[], person: { id: 'p-me', name: 'Asha', isYou: true },
}));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: { name?: string }) => (o?.name ? `${k}:${o.name}` : k) }) }));
vi.mock('../src/Heading.tsx', () => ({ PageTitle: 'h1' }));
vi.mock('../src/trends/useSize.ts', () => ({ useWidth: () => [null, 360, 360] }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [world.person] }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { load: () => (world.load ?? (async () => ({ ok: true, values: world.values, docs: [{ id: 'd1', status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' }] })))() } }));
vi.mock('../src/review/access.ts', () => ({ useReviewAccess: () => 'owner', mayAnswer: () => true, reviewTarget: () => ({ personId: null, documentId: null }), invalidateCounts: () => {} }));
vi.mock('../src/router.ts', () => ({
  navigate: (p: string, replace?: boolean) => { world.nav.push([p, replace]); (globalThis as unknown as { location: { pathname: string } }).location.pathname = p; },
  reviewValueIdOf: () => world.address,
}));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'acct-1', choosablePeople: (p: unknown[]) => p, log: (...a: unknown[]) => world.logs.push(a) }));

const noop = () => {};
Object.assign(globalThis, { location: { pathname: '/values-to-check' }, history: { length: 1 }, window: { innerWidth: 360, innerHeight: 800, addEventListener: noop, removeEventListener: noop }, document: { addEventListener: noop, removeEventListener: noop, visibilityState: 'visible' } });
const { ReviewHost } = await import('../src/review/ReviewHost.tsx');

const MINE = '11111111-1111-4111-8111-111111111111'; const DONE = '33333333-3333-4333-8333-333333333333'; const SISTERS = '22222222-2222-4222-8222-222222222222';
const val = (id: string, status: ReviewValue['status']): ReviewValue => ({ id, documentId: 'd1', profileId: 'p-me', pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.03], rawText: 'x', markerCode: 'LDL_C', valueOriginal: '1', unitOriginal: 'mg/dL', valueNormalised: 1, unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status });
const host = (look: 'standard' | 'calm' = 'standard') => <ReviewHost look={look} choice={{ resolve: () => ({ personId: world.person.id }) } as never} token={async () => 'token'} online family={{} as never} footer={null} onSeeTrends={noop} onClose={noop} />;
async function open(address: string | null, look: 'standard' | 'calm' = 'standard') {
  world.address = address;
  (globalThis as unknown as { location: { pathname: string } }).location.pathname = address ? `/values-to-check/${address}` : '/values-to-check';
  return renderSettled(host(look));
}
beforeEach(() => { resetRender(); world.values = []; world.load = null; world.nav = []; world.logs = []; world.person = { id: 'p-me', name: 'Asha', isYou: true }; });

describe('STORY-014 AC-5 an address that names a value which is not this person\'s', () => {
  for (const look of ['standard', 'calm'] as const) {
    it(`STORY-014 AC-5 ${look}: another person's id and an unknown id both go to Home, replacing the address, with no message and no log`, async () => {
      for (const id of [SISTERS, 'no-such-value']) {
        for (const values of [[], [val(MINE, 'pending')]]) {
          resetRender(); world.nav = []; world.values = values;
          const tree = await open(id, look);
          expect(world.nav, id).toEqual([['/', true]]);
          for (const t of ['review-done', 'review-list', 'review-gone', 'review-refused']) expect(byTestId(tree, t), t).toBeNull();
        }
      }
      expect(world.logs).toEqual([]);
    });
  }
  it('STORY-014 AC-5 this person\'s own checked value does not go to Home', async () => {
    world.values = [val(DONE, 'confirmed')];
    await open(DONE);
    expect(world.nav.map((x) => x[0])).not.toContain('/');
  });
  it('STORY-014 AC-5 while loading, offline or after a failed read, nothing is decided', async () => {
    for (const load of [() => new Promise(() => {}), async () => ({ ok: false, code: 'offline' }), async () => ({ ok: false, code: 'failed' })]) {
      resetRender(); world.nav = []; world.load = load;
      await open(SISTERS);
      expect(world.nav).toEqual([]);
    }
  });
});

describe('STORY-014 AC-1 the done state says for whom, and only what is true', () => {
  const done = async (values: ReviewValue[]) => {
    world.values = values;
    const tree = await open(null);
    return { person: byTestId(tree, 'review-person') ? textOf([byTestId(tree, 'review-person')!]) : null, done: textOf([byTestId(tree, 'review-done')!]), tree };
  };
  it('STORY-014 AC-1 own person with a confirmed value: "For Asha" above, and the line about what shows in Trends', async () => {
    const r = await done([val(DONE, 'confirmed')]);
    expect(r.person).toBe('review.person:Asha');
    expect(r.done).toContain('review.done.title'); expect(r.done).toContain('review.done.lineSome');
    expect(textOf(r.tree).indexOf('review.person')).toBeLessThan(textOf(r.tree).indexOf('review.done.title'));
  });
  it('STORY-014 AC-1 another person with a confirmed value: "For Meera" above, and no line that promises a chart', async () => {
    world.person = { id: 'p-sis', name: 'Meera', isYou: false };
    const r = await done([val(DONE, 'confirmed')]);
    expect(r.person).toBe('review.person:Meera'); expect(r.done).toContain('review.done.lineSome'); expect(r.done).not.toMatch(/review\.done\.line(?!Some)/);
  });
  it('STORY-014 AC-1 only rejected: "All done." and no line', async () => {
    const r = await done([val(DONE, 'rejected')]);
    expect(r.done).toContain('review.done.title'); expect(r.done).not.toContain('review.done.line');
  });
  it('STORY-014 AC-1 nothing was ever checked: "No values to check.", never "All done.", with both buttons', async () => {
    const r = await done([]);
    expect(r.done).toContain('review.done.none'); expect(r.done).not.toContain('review.done.title'); expect(r.done).not.toContain('review.done.line');
    for (const id of ['review-see-trends', 'review-done-close']) expect(byTestId(r.tree, id), id).not.toBeNull();
  });
});
