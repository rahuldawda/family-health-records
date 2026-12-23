// STORY-101: the withdraw dates that arrive late are used only by the screen that asked for them, while it is still open (Android).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockReact, render, reset } from './helpers/hooks.ts';

vi.mock('react-native', async () => {
  const { recordingReactNative } = await import('./helpers/recording-rn.tsx');
  return new Proxy(recordingReactNative, { get: (t, k) => (k === 'BackHandler' ? { addEventListener: () => ({ remove: () => {} }) } : Reflect.get(t, k)) });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
vi.mock('react', async (original) => {
  const m = mockReact(await original<typeof import('react')>());
  // FamilyFlow also uses useCallback and useReducer: one cell each, so a callback keeps its identity while its inputs do.
  return {
    ...m,
    useCallback: <T,>(f: T, deps: unknown[]) => { const [c] = m.useState(() => ({ f, deps })); if (deps.some((d, i) => !Object.is(d, c.deps[i]))) Object.assign(c, { f, deps }); return c.f; },
    useReducer: <S, A>(r: (s: S, a: A) => S, init: S) => { const [v, set] = m.useState(init); return [v, (a: A) => set((s: S) => r(s, a))]; },
  };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('@fhr/core', async (original) => ({
  ...(await original<typeof import('@fhr/core')>()),
  accountIdFromToken: () => 'me',
  buildFamily: () => ({ role: 'owner', groupId: 'g', managed: [], members: [], people: [{ id: 'a', name: 'Asha', age: 70, hasSignIn: false, waiting: false }, { id: 'b', name: 'Bina', age: 68, hasSignIn: false, waiting: false }] }),
  buildLeave: () => ({}),
  personPage: () => ({ canWithdraw: true, canUndo: false, mayUndo: true }),
}));
const { FamilyFlow } = await import('../src/FamilyFlow.tsx');

type Node = { type: unknown; props: Record<string, unknown> };
/** The first element that has this prop (child components are not rendered by the runner, so they are found by what they are given). */
const withProp = (node: unknown, prop: string): Node | null => {
  if (node === null || typeof node !== 'object') return null;
  if (Array.isArray(node)) { for (const n of node) { const f = withProp(n, prop); if (f) return f; } return null; }
  const el = node as Node;
  if (el.props && prop in el.props) return el;
  return withProp(el.props?.['children'], prop);
};
const settle = () => new Promise((r) => setTimeout(r, 0));
const call = (el: Node, prop: string) => (el.props[prop] as () => void)();

/** Every preview waits until the test answers it, in the order asked. */
function world() {
  const waiting: ((r: unknown) => void)[] = [];
  const saving: ((r: unknown) => void)[] = [];
  const api = {
    loadFamilyRows: async () => ({ ok: true }), recordedProfiles: async () => [], listWithdrawn: async () => ({ ok: true, withdrawn: [] }), loadLeaveRows: async () => ({ ok: false }),
    previewWithdrawal: () => new Promise((r) => { waiting.push(r); }),
    withdrawConsent: () => new Promise((r) => { saving.push(r); }),
  };
  return { api: api as never, answer: async (i: number, undoUntil: string) => { waiting[i]!({ ok: true, preview: { undoUntil, hasOpenInvite: false } }); await settle(); }, saved: async (undoUntil: string) => { saving[0]!({ ok: true, dates: { undoUntil } }); await settle(); } };
}

const open = async (w: ReturnType<typeof world>) => {
  const props = { api: w.api, token: async () => 't', start: 'list' as const, online: true, onExit: () => {} };
  const show = () => render(FamilyFlow, props as never) as unknown;
  show(); await settle();
  const person = (id: string) => (withProp(show(), 'onOpenPerson')!.props['onOpenPerson'] as (id: string) => void)(id);
  const ask = () => call(withProp(show(), 'onWithdraw')!, 'onWithdraw');
  const dialog = () => withProp(show(), 'mayUndo');
  const toList = () => call(withProp(show(), 'onWithdraw')!, 'onBack');
  return { show, person, ask, dialog, toList };
};

beforeEach(reset);

describe('STORY-101 late withdraw dates (Android)', () => {
  it('STORY-101 AC9 cancel while loading: the screen stays closed when the dates arrive', async () => {
    const w = world(); const s = await open(w);
    s.person('a'); s.ask(); await settle();
    call(s.dialog()!, 'onCancel');
    await w.answer(0, '2026-12-30T00:00:00Z');
    expect(s.dialog()).toBeNull();
    expect(withProp(s.show(), 'onWithdraw')).not.toBeNull();
  });
  it('STORY-101 AC9 other person: the screen for the second person never shows the dates of the first', async () => {
    const w = world(); const s = await open(w);
    s.person('a'); s.ask(); await settle();
    call(s.dialog()!, 'onCancel');
    s.toList(); await settle();
    s.person('b'); s.ask(); await settle();
    await w.answer(0, '2026-12-30T00:00:00Z');
    expect(s.dialog()!.props['name']).toBe('Bina');
    expect(s.dialog()!.props['dates']).toBeNull();
    await w.answer(1, '2027-01-02T00:00:00Z');
    expect(s.dialog()!.props['dates']).toMatchObject({ undoUntil: '2027-01-02T00:00:00Z' });
  });
  // Cancel is off while saving, so this is the second guard: a result reaches only the screen that asked for it.
  it('STORY-101 AC9 a withdrawal that is saved late never says it about the second person', async () => {
    const w = world(); const s = await open(w);
    s.person('a'); s.ask(); await settle();
    await w.answer(0, '2026-12-30T00:00:00Z');
    call(s.dialog()!, 'onConfirm'); await settle();
    call(s.dialog()!, 'onCancel');
    s.toList(); await settle();
    s.person('b'); s.ask(); await settle();
    await w.saved('2026-12-31T00:00:00Z');
    expect(s.dialog()!.props['name']).toBe('Bina');
    expect(s.dialog()!.props['state']).toBe('ready');
    expect(s.dialog()!.props['dates']).toBeNull();
  });
  it('STORY-101 AC9 the screen that asked shows the result', async () => {
    const w = world(); const s = await open(w);
    s.person('a'); s.ask(); await settle();
    await w.answer(0, '2026-12-30T00:00:00Z');
    call(s.dialog()!, 'onConfirm'); await settle();
    expect(s.dialog()!.props['state']).toBe('saving');
    await w.saved('2026-12-31T00:00:00Z');
    expect(s.dialog()!.props['state']).toBe('done');
    expect(s.dialog()!.props['dates']).toMatchObject({ undoUntil: '2026-12-31T00:00:00Z' });
  });
});
