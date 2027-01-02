// STORY-120, OD-046 (Android): "Back", "Done" and "See Trends" wait for a held answer before they leave the review. Left another way meanwhile, the late close does nothing: it must not pull the person
// out of the screen they went to. The answer is still sent and the kept count still moves. The real review host and its store; only the server's answers are faked. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderSettled, resetRender } from './helpers/mini-render.ts';

const world = vi.hoisted(() => {
  return { props: null as any, accept: (() => {}) as () => void, sent: 0, cleanups: [] as (() => void)[] };
});
vi.mock('react', async (load) => {
  const { hooks } = await import('./helpers/mini-render.ts');
  const useEffect = (fn: () => unknown, deps?: unknown[]) => hooks.useEffect(() => { const c = fn(); if (typeof c === 'function') world.cleanups.push(c as () => void); }, deps);
  return { ...(await load<typeof import('react')>()), ...hooks, useEffect };
});
vi.mock('../src/review/api.ts', () => ({
  reviewApi: {
    load: async () => ({ ok: true, docs: [{ id: 'd1', status: 'ready', deletedAt: null, docDate: null, createdAt: '2026-01-01' }], values: [{ id: 'v1', documentId: 'd1', profileId: 'A', pageNo: 1, bbox: null, rawText: '', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: null, unitNormalised: null, refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending' }] }),
    answer: () => { world.sent += 1; return new Promise((r) => { world.accept = () => r({ ok: true }); }); },
  },
}));
vi.mock('../src/review/pictures.ts', () => ({ createPictures: () => ({ dispose: async () => {} }), stopRasteriser: () => {} }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/review/ValuesToCheck.tsx', () => ({ ValuesToCheck: (p: unknown) => { world.props = p; return null; } }));
vi.mock('../src/review/CheckValue.tsx', () => ({ CheckValue: () => null }));
vi.mock('../src/review/check/CheckHost.tsx', () => ({ CheckHost: () => null })); // the page of a whole report (STORY-134) has its own tests
vi.mock('../src/review/UnreadableRow.tsx', () => ({ UnreadableRow: () => null }));
vi.mock('../src/review/ReportChecked.tsx', () => ({ ReportChecked: () => null }));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => {} }) } }));
vi.mock('../src/kit.tsx', () => ({ useSnackbarMs: () => 8000 }));
vi.mock('../src/unsaved-work.ts', () => ({ useUnsavedWork: () => {} }));
const { ReviewHost } = await import('../src/review/ReviewHost.tsx');
const { cacheCounts, cachedCounts, clearReviewAccess, setReviewAccess } = await import('../src/review/access.ts');

const token = async () => `x.${btoa(JSON.stringify({ sub: 'me' }))}.y`;
const choice = { resolve: () => ({ personId: 'A' }) } as never;
const later = () => new Promise((r) => setTimeout(r, 5));
const onClose = vi.fn(); const onSeeTrends = vi.fn();
const backRef = { current: null as null | (() => boolean) };
const host = () => <ReviewHost onScreen={() => {}} backRef={backRef} choice={choice} token={token} online family={{} as never} footer={null} onClose={onClose} onSeeTrends={onSeeTrends} />;
/** The review with its one value answered "Yes": the list again, the answer held for "Undo". */
async function answered() {
  await renderSettled(host());
  world.props.store.start();
  world.props.store.answer('matches');
  await renderSettled(host());
}
/** Another screen takes the review's place; then the slow save comes back. */
async function leftThenSaved() {
  for (const c of world.cleanups.splice(0)) c();
  resetRender();
  await later();
  expect(world.sent).toBe(1); // sent all the same
  world.accept();
  await later();
}
beforeEach(() => { resetRender(); clearReviewAccess(); setReviewAccess({ role: 'owner', ownPersonId: 'A' }); cacheCounts('A', { waiting: 1, checked: 1 }); world.sent = 0; world.cleanups.length = 0; onClose.mockClear(); onSeeTrends.mockClear(); });

describe('STORY-120 OD-046 a close that comes late (Android)', () => {
  it.each(['onBack', 'onDone', 'onSeeTrends'] as const)('STORY-120 OD-046 "%s" on the screen, another screen, then the save: the screen stays, the count moved', async (press) => {
    await answered();
    world.props[press]();
    await leftThenSaved();
    expect([onClose.mock.calls.length, onSeeTrends.mock.calls.length]).toEqual([0, 0]);
    expect(cachedCounts('A')).toEqual({ waiting: 0, checked: 2 });
  });
  it.each(['onBack', 'onSeeTrends'] as const)('STORY-120 OD-046 still on the review when the save comes back: "%s" goes, once', async (press) => {
    await answered();
    world.props[press]();
    await later();
    expect(onClose.mock.calls.length + onSeeTrends.mock.calls.length).toBe(0); // still waiting for the save
    world.accept();
    await later();
    expect(onClose.mock.calls.length + onSeeTrends.mock.calls.length).toBe(1);
  });
  it('STORY-120 OD-046 Android Back twice (the second is the app\'s own), another screen, then the save: the screen stays, the count moved', async () => {
    await answered();
    expect(backRef.current!()).toBe(true);
    expect(backRef.current!()).toBe(false); // AppRoot goes Home at once
    await leftThenSaved();
    expect(onClose).not.toHaveBeenCalled();
    expect(cachedCounts('A')).toEqual({ waiting: 0, checked: 2 });
  });
});
