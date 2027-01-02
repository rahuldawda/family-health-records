// STORY-014 AC-1 (design ruling s5-b9-a11, part 2), Android: the done state says for whom and only what is true. Android has no address, so the redirect of the web app does not apply.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ values: [] as unknown[], person: { id: 'p-me', name: 'Asha', isYou: true } }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: { name?: string }) => (o?.name ? `${k}:${o.name}` : k) }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', StyleSheet: { create: <T,>(s: T) => s } }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ heading: {}, body: {}, title: {} }), Banner: 'View', Button: 'Pressable', Body: 'Text', Title: 'Text', BackButton: 'Pressable', Screen: (p: { children: unknown }) => p.children }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [world.person] }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { load: async () => ({ ok: true, values: world.values, docs: [{ id: 'd1', status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' }] }) } }));
vi.mock('../src/review/access.ts', () => ({ useReviewAccess: () => 'owner', mayAnswer: () => true, reviewTarget: () => ({ personId: null, documentId: null }), invalidateCounts: () => {} }));
vi.mock('../src/review/check/CheckHost.tsx', () => ({ CheckHost: 'View' })); // the page of a whole report (STORY-134) has its own tests
vi.mock('../src/review/CheckValue.tsx', () => ({ CheckValue: 'View' }));
vi.mock('../src/review/UnreadableRow.tsx', () => ({ UnreadableRow: 'View' }));
vi.mock('../src/review/ReportChecked.tsx', () => ({ ReportChecked: 'View' }));
vi.mock('../src/review/Notices.tsx', () => ({ Snack: 'View' }));
vi.mock('../src/review/pictures.ts', () => ({ createPictures: () => ({ dispose: async () => {} }) }));
vi.mock('../src/review/useReview.ts', async () => {
  const React = await import('react');
  const { createReview } = await import('@fhr/core');
  const { reviewApi } = await import('../src/review/api.ts');
  return {
    useReviewStore: (token: () => Promise<string | null>) => React.useMemo(() => createReview({ api: reviewApi, token, durationMs: () => 15000, startTimer: () => 0, clearTimer: () => {} }), [token]),
    useReviewState: (s: ReturnType<typeof createReview>) => React.useSyncExternalStore(s.subscribe, s.state),
  };
});
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'acct-1', choosablePeople: (p: unknown[]) => p }));

const { ReviewHost } = await import('../src/review/ReviewHost.tsx');
const noop = () => {};
const token = async () => 'token';
const host = () => <ReviewHost choice={{ resolve: () => ({ personId: world.person.id }) } as never} token={token} online family={{} as never} footer={null} onScreen={noop} onSeeTrends={noop} onClose={noop} />;
const val = (status: ReviewValue['status']): ReviewValue => ({ id: '33333333-3333-4333-8333-333333333333', documentId: 'd1', profileId: 'p-me', pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.03], rawText: 'x', markerCode: 'LDL_C', valueOriginal: '1', unitOriginal: 'mg/dL', valueNormalised: 1, unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status });
async function done(values: ReviewValue[]) {
  world.values = values;
  const tree = await renderSettled(host());
  const node = (id: string) => byTestId(tree, id);
  return { person: node('review-person') ? textOf([node('review-person')!]) : null, done: textOf([node('review-done')!]), all: textOf(tree), node };
}
beforeEach(() => { resetRender(); world.person = { id: 'p-me', name: 'Asha', isYou: true }; });

describe('STORY-014 AC-1 the done state says for whom, and only what is true (Android)', () => {
  it('STORY-014 AC-1 own person with a confirmed value: "For Asha" above, and the line about what shows in Trends', async () => {
    const r = await done([val('confirmed')]);
    expect(r.person).toBe('review.person:Asha');
    expect(r.done).toContain('review.done.title'); expect(r.done).toContain('review.done.lineSome');
    expect(r.all.indexOf('review.person')).toBeLessThan(r.all.indexOf('review.done.title'));
  });
  it('STORY-014 AC-1 another person with a confirmed value: "For Meera" above, and no line that promises a chart', async () => {
    world.person = { id: 'p-sis', name: 'Meera', isYou: false };
    const r = await done([val('confirmed')]);
    expect(r.person).toBe('review.person:Meera'); expect(r.done).toContain('review.done.lineSome'); expect(r.done).not.toMatch(/review\.done\.line(?!Some)/);
  });
  it('STORY-014 AC-1 only rejected: "All done." and no line', async () => {
    const r = await done([val('rejected')]);
    expect(r.done).toContain('review.done.title'); expect(r.done).not.toContain('review.done.line');
  });
  it('STORY-014 AC-1 nothing was ever checked: "No values to check.", never "All done.", no tick, with both buttons', async () => {
    const r = await done([]);
    expect(r.done).toContain('review.done.none'); expect(r.done).not.toContain('review.done.title'); expect(r.done).not.toContain('review.done.line'); expect(r.done).not.toContain('\u2713');
    for (const id of ['review-see-trends', 'review-done-close']) expect(r.node(id), id).not.toBeNull();
  });
});
