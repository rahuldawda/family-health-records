// STORY-058: what a read brings to Home waits while a finger or mouse button is down, so a press on a button below lands (NAVIGATION rule 11). Never another person's values. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SummaryView } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf } from './helpers/mini-render.ts';

const world = vi.hoisted(() => {
  const target = new EventTarget();
  (globalThis as { window?: unknown }).window = target;
  return { target, summary: null as unknown, who: null as string | null, counts: { waiting: 0, checked: 0 }, answers: true };
});
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: { count?: number }) => (o?.count === undefined ? k : `${k}:${o.count}`) }) }));
vi.mock('../src/summary/SummaryProvider.tsx', () => ({ useSummary: () => world.summary }));
vi.mock('../src/summary/SummaryRegion.tsx', () => ({ SummaryRegion: (p: { view: SummaryView }) => <div data-testid="summary">{p.view.kind === 'not_shown' ? `not_shown ${p.view.flagged}` : p.view.kind}</div> }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: world.who ? 'ready' : 'loading' }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { counts: async () => ({ ok: true, ...world.counts }) } }));
vi.mock('../src/review/access.ts', () => ({ useReviewAccess: () => 'owner', mayAnswer: () => world.answers, openValuesToCheck: () => {}, cachedCounts: () => undefined, cacheCounts: () => {} }));
const { SummarySlot } = await import('../src/home/SummarySlot.tsx');
const { ReviewCard } = await import('../src/review/ReviewCard.tsx');

const press = (type: string) => { world.target.dispatchEvent(new Event(type)); };
const view = (personId: string | null, v: SummaryView) => { world.summary = { personId, view: v, online: true, waiting: { by: null, canConfirm: false }, retry: () => {}, refresh: () => {} }; };
const summary = async () => { const tree = await renderSettled(<SummarySlot />); return byTestId(tree, 'summary') ? textOf(tree) : null; };
const choice = { resolve: () => ({ personId: world.who }) } as never;
const token = async () => 'token';
const card = async () => byTestId(await renderSettled(<ReviewCard look="standard" choice={choice} token={token} online />), 'review-card-count');
beforeEach(async () => { press('pointercancel'); await new Promise((r) => setTimeout(r, 1)); resetRender(); world.who = null; world.answers = true; world.counts = { waiting: 2, checked: 1 }; });

describe('STORY-058 nothing on Home moves under a finger (web)', () => {
  it.each(['pointerup', 'pointercancel', 'blur'])('STORY-058 the summary that arrives during a press is drawn after it ends (%s)', async (end) => {
    view(null, { kind: 'loading' }); expect(await summary()).toBeNull();
    press('pointerdown');
    view('A', { kind: 'empty' }); expect(await summary()).toBeNull();
    press(end); expect(await summary()).toBe('empty');
  });
  it('STORY-058 new results of the same person wait too', async () => {
    view('A', { kind: 'empty' }); await summary();
    press('pointerdown');
    view('A', { kind: 'not_shown', flagged: 2 }); expect(await summary()).toBe('empty');
    press('pointerup'); expect(await summary()).toBe('not_shown 2');
  });
  it('STORY-058 another person, a refused read and a sign-out never wait', async () => {
    view('A', { kind: 'not_shown', flagged: 1 }); await summary();
    press('pointerdown');
    view('B', { kind: 'loading' }); expect(await summary()).toBe('loading');
    view('B', { kind: 'not_shown', flagged: 1 }); expect(await summary()).toBe('loading');
    press('pointerup'); expect(await summary()).toBe('not_shown 1');
    press('pointerdown');
    view('B', { kind: 'error' }); expect(await summary()).toBe('error');
    world.summary = null; expect(await summary()).toBeNull();
  });
  it('STORY-058 values taken away (content, then empty: access lost) go at once, also during a press', async () => {
    view('A', { kind: 'content' } as SummaryView); expect(await summary()).toBe('content');
    press('pointerdown');
    view('A', { kind: 'empty' }); expect(await summary()).toBe('empty');
  });
  it('STORY-058 a long press that opens a menu ends the press: what was waiting is drawn', async () => {
    view('A', { kind: 'empty' }); await summary();
    press('pointerdown');
    view('A', { kind: 'not_shown', flagged: 2 }); expect(await summary()).toBe('empty');
    press('contextmenu'); expect(await summary()).toBe('not_shown 2');
  });
  it('STORY-058 the "Values to check" card waits as well, and goes at once when the person may not answer any more', async () => {
    expect(await card()).toBeNull();
    press('pointerdown'); world.who = 'A';
    expect(await card()).toBeNull();
    press('pointerup'); expect(textOf([(await card())!])).toBe('review.card.count:2');
    press('pointerdown'); world.answers = false;
    expect(await card()).toBeNull();
  });
});
