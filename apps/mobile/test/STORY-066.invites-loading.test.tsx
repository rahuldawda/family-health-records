// STORY-066 SI-9 (Android): the list says "No open invites" only after the server has answered with none.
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
  }));
const { FamilyFlow } = await import('../src/FamilyFlow.tsx');

type Node = { type: (p: never) => unknown; props: Record<string, unknown> };
/** The first element that has this prop (child components are not rendered by the runner, so they are found by what they are given). */
const withProp = (node: unknown, prop: string): Node | null => {
  if (node === null || typeof node !== 'object') return null;
  if (Array.isArray(node)) { for (const n of node) { const f = withProp(n, prop); if (f) return f; } return null; }
  const el = node as Node;
  if (el.props && prop in el.props) return el;
  return withProp(el.props?.['children'], prop);
};
const settle = () => new Promise((r) => setTimeout(r, 0));
const call = (el: Node, prop: string, ...a: unknown[]) => (el.props[prop] as (...x: unknown[]) => void)(...a);
/** What the open invites screen draws for what it is given (the translator returns keys). */
const words = (tree: unknown) => { const el = withProp(tree, 'invites')!; return JSON.stringify(el.type(el.props as never)); };

/** Every list-invites waits until the test answers it, in the order asked. */
function world() {
  const waiting: ((r: unknown) => void)[] = [];
  const api = {
    loadFamilyRows: async () => ({ ok: true }), recordedProfiles: async () => [], listWithdrawn: async () => ({ ok: true, withdrawn: [] }), loadLeaveRows: async () => ({ ok: false }),
    listInvites: () => new Promise((r) => { waiting.push(r); }),
    createInvite: async () => ({ ok: true, invite: { link: 'https://example.test/i', expiresOn: '2026-12-30' } }),
  };
  return { api: api as never, asked: () => waiting.length, answer: async (i: number, r: unknown) => { waiting[i]!(r); await settle(); } };
}

const open = async (w: ReturnType<typeof world>) => {
  const props = { api: w.api, token: async () => 't', start: 'family' as const, online: true, onExit: () => {} };
  const show = () => render(FamilyFlow, props as never) as unknown;
  show(); await settle();
  // The list is reached from the invite that was just made: Family, Invite someone, Create, See open invites.
  call(withProp(show(), 'onInvite')!, 'onInvite');
  call(withProp(show(), 'onCreate')!, 'onRole', 'member');
  call(withProp(show(), 'onCreate')!, 'onCreate'); await settle();
  call(withProp(show(), 'onSeeOpen')!, 'onSeeOpen');
  show(); await settle();
  return show;
};

beforeEach(reset);

describe('STORY-066 SI-9 the open invites list while it is loading (Android)', () => {
  it('STORY-066 SI-9 before the answer: "Loading...", never "No open invites"; after an empty answer: "No open invites"', async () => {
    const w = world(); const show = await open(w);
    expect(words(show())).toContain('family.loading');
    expect(words(show())).not.toContain('signin.open.empty');
    await w.answer(0, { ok: true, invites: [] });
    expect(words(show())).toContain('signin.open.empty');
    expect(words(show())).not.toContain('family.loading');
  });
  it('STORY-066 SI-9 a failed answer says the load failed, and offline says a connection is needed', async () => {
    for (const [code, said] of [['failed', 'family.loadFailed'], ['offline', 'family.needsConnection']] as const) {
      reset();
      const w = world(); const show = await open(w);
      await w.answer(0, { ok: false, code });
      expect(words(show())).toContain(said);
      expect(words(show())).not.toContain('signin.open.empty');
      expect(words(show())).not.toContain('family.loading');
    }
  });
  it('STORY-066 SI-9 opening the list again asks again and shows "Loading...", not the earlier answer', async () => {
    const w = world(); const show = await open(w);
    await w.answer(0, { ok: true, invites: [] });
    call(withProp(show(), 'invites')!, 'onBack');
    call(withProp(show(), 'onInvite')!, 'onInvite');
    call(withProp(show(), 'onCreate')!, 'onRole', 'member');
    call(withProp(show(), 'onCreate')!, 'onCreate'); await settle();
    call(withProp(show(), 'onSeeOpen')!, 'onSeeOpen');
    expect(words(show())).toContain('family.loading');
    expect(words(show())).not.toContain('signin.open.empty');
  });
});
