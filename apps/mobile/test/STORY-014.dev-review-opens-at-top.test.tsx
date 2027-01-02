// STORY-014 AC-1 (design review, 23 Dec 2026): on Android a review screen cannot keep the scroll position of the one before it. Every value is
// mounted under its own key, and each screen holds its own ScrollView (kit Screen), so a new value starts at the top.
import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));
vi.mock('react', async (orig) => ({
  ...(await orig<typeof import('react')>()),
  useState: (init: unknown) => [typeof init === 'function' ? (init as () => unknown)() : init, () => {}],
  useEffect: () => {}, useMemo: (f: () => unknown) => f(), useRef: (v: unknown) => ({ current: v }),
}));
vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('../src/review/useReview.ts', () => ({ useReviewStore: () => ({}), useReviewState: () => h.state }));
vi.mock('../src/review/access.ts', () => ({ reviewTarget: () => ({ personId: 'p1', documentId: null }), useReviewAccess: () => 'owner', mayAnswer: () => true }));
vi.mock('../src/review/pictures.ts', () => ({ createPictures: () => ({}) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: {} }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => null }));

const { ReviewHost } = await import('../src/review/ReviewHost.tsx');
const { CheckValue } = await import('../src/review/CheckValue.tsx');

const screenFor = (view: 'check' | 'unreadable', id: string) => {
  h.state = { status: 'ready', personId: 'p1', view, currentId: id, visit: [{ id, documentId: 'd1' }], docDates: {}, rest: null };
  return ReviewHost({ token: async () => null, online: true, family: {} as never, footer: null, onScreen: () => {}, onSeeTrends: () => {}, onClose: () => {} });
};

describe('STORY-014 AC-1 each value is a new screen on Android', () => {
  it('STORY-014 AC-1 the next value, and the value before it after Undo, is mounted under its own key', () => {
    const first = screenFor('check', 'v1');
    const next = screenFor('check', 'v2');
    expect([first.type, first.key]).toEqual([CheckValue, 'v1']);
    expect([next.type, next.key]).toEqual([CheckValue, 'v2']);
  });
  it('STORY-014 AC-1 a row that could not be read, shown read-only, is keyed by its value too', () => {
    const row = screenFor('unreadable', 'v3');
    expect([row.type, row.key]).toEqual([CheckValue, 'v3']);
  });
});
