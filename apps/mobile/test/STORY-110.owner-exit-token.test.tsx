// STORY-110 AC15, AC16: (Android) every action on the screens an owner reaches before agreeing ends in its failure state when the token cannot be read, and never stays "working".
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { find, mockReact, render, reset } from './helpers/hooks.ts';

vi.mock('react', async (original) => {
  const m = mockReact(await original<typeof import('react')>());
  return { ...m, useCallback: <T,>(f: T) => f, useReducer: (r: (x: number) => number, init: number) => { const [v, set] = m.useState(init); return [v, () => set((x: number) => r(x))]; } };
});
vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
const world = vi.hoisted(() => ({ people: [] as unknown[] }));
vi.mock('@fhr/core', async (original) => ({
  ...(await original<typeof import('@fhr/core')>()),
  accountIdFromToken: () => 'me',
  buildFamily: () => ({ role: 'owner', groupId: 'g', managed: [], members: [{ id: 'b', name: 'Bina', role: 'member' }] }),
  heldPeople: () => world.people,
}));
const { OwnerExit } = await import('../src/OwnerExit.tsx');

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
const press = (tree: unknown, id: string) => (find(tree, id, 'testID')!.props['onPress'] as () => void)();

const person = { id: 'p1', name: 'Nani', age: 70, waiting: false, invited: false, addedBy: 'x', withdrawal: null };
const api = () => ({
  loadFamilyRows: vi.fn(async () => ({ ok: true })), listWithdrawn: vi.fn(async () => ({ ok: true, withdrawn: [] })), listInvites: vi.fn(async () => ({ ok: true, invites: [] })),
  transferOwnership: vi.fn(), previewWithdrawal: vi.fn(async () => ({ ok: true, preview: { hasOpenInvite: false } })), withdrawConsent: vi.fn(), declineChild: vi.fn(), undoWithdrawal: vi.fn(), createInvite: vi.fn(),
});
const gone = (): Promise<string> => Promise.reject(new Error('the session could not be read'));

/** Loads the list, moves to a view, and returns that view's component. */
async function open(kind: 'transfer' | 'people', token: () => Promise<string>, a: ReturnType<typeof api>, go?: (list: Node) => void) {
  reset();
  const props = { api: a as never, token, kind, online: true, fromUpdate: false, onBack: () => {}, onDone: () => {}, onTransferred: vi.fn() };
  render(OwnerExit, props);
  await settle();
  let tree = render(OwnerExit, props) as Node;
  if (go) { go(tree); tree = render(OwnerExit, props) as Node; }
  reset();
  return { type: tree.type, props: tree.props };
}
const show = (c: Node) => render(c.type, c.props as never) as unknown;
/** The token is read well for the first `ok` calls, then every read rejects. */
const tokens = (ok: number) => { let n = 0; return () => (n++ < ok ? Promise.resolve('t') : gone()); };

beforeEach(() => { world.people = [person]; });

describe('STORY-110 AC15 AC16 the token cannot be read (Android)', () => {
  it('STORY-110 AC15 transfer: the confirm closes, the screen says it failed, nothing is sent', async () => {
    const a = api(); const c = await open('transfer', tokens(1), a);
    call(withProp(show(c), 'onConfirm')!, 'onSelect', 'b');
    call(withProp(show(c), 'onConfirm')!, 'onConfirm');
    await settle();
    expect(withProp(show(c), 'onConfirm')!.props).toMatchObject({ status: 'failed', confirming: false });
    expect(a.transferOwnership).not.toHaveBeenCalled();
  });
  it('STORY-110 AC16 the withdraw preview: the dialog shows its error state', async () => {
    const a = api(); const c = await open('people', tokens(1), a, (l) => call(l, 'onOpen', 'p1'));
    press(show(c), 'held-withdraw');
    await settle();
    expect(withProp(show(c), 'onConfirm')!.props['state']).toBe('error');
    expect(a.previewWithdrawal).not.toHaveBeenCalled();
  });
  it('STORY-110 AC16 withdraw: the dialog leaves "saving" for its error state', async () => {
    const a = api(); const c = await open('people', tokens(2), a, (l) => call(l, 'onOpen', 'p1'));
    press(show(c), 'held-withdraw');
    await settle();
    call(withProp(show(c), 'onConfirm')!, 'onConfirm');
    await settle();
    expect(withProp(show(c), 'onConfirm')!.props['state']).toBe('error');
    expect(a.withdrawConsent).not.toHaveBeenCalled();
  });
  it('STORY-110 AC16 a withdraw dialog closed while its dates are loading stays closed when they arrive', async () => {
    let answer: (r: unknown) => void = () => {};
    const a = api(); a.previewWithdrawal.mockImplementation(() => new Promise((r) => { answer = r as never; }) as never);
    const c = await open('people', tokens(9), a, (l) => call(l, 'onOpen', 'p1'));
    press(show(c), 'held-withdraw');
    await settle();
    call(withProp(show(c), 'onConfirm')!, 'onCancel');
    answer({ ok: true, preview: { hasOpenInvite: false } });
    await settle();
    expect(withProp(show(c), 'onConfirm')).toBeNull();
  });
  it('STORY-110 AC16 a late answer for one person never fills the withdraw dialog of another', async () => {
    const answers: ((r: unknown) => void)[] = [];
    const a = api(); a.previewWithdrawal.mockImplementation(() => new Promise((r) => { answers.push(r as never); }) as never);
    const c = await open('people', tokens(9), a, (l) => call(l, 'onOpen', 'p1'));
    press(show(c), 'held-withdraw');
    await settle();
    call(withProp(show(c), 'onConfirm')!, 'onCancel');
    c.props = { ...c.props, person: { ...person, id: 'p2', name: 'Dada' } };
    press(show(c), 'held-withdraw');
    await settle();
    answers[0]!({ ok: true, preview: { undoUntil: '2026-12-30T00:00:00Z', hasOpenInvite: false } });
    await settle();
    expect(withProp(show(c), 'onConfirm')!.props['dates']).toBeNull();
    answers[1]!({ ok: true, preview: { undoUntil: '2027-01-02T00:00:00Z', hasOpenInvite: false } });
    await settle();
    expect(withProp(show(c), 'onConfirm')!.props['dates']).toMatchObject({ undoUntil: '2027-01-02T00:00:00Z' });
  });
  it('STORY-110 AC16 decline: the dialog closes and the failure is shown', async () => {
    world.people = [{ ...person, age: 9, waiting: true }];
    const a = api(); const c = await open('people', tokens(1), a, (l) => call(l, 'onOpen', 'p1'));
    press(show(c), 'held-decline');
    call(withProp(show(c), 'onConfirmDecline')!, 'onConfirmDecline');
    await settle();
    expect(withProp(show(c), 'onConfirmDecline')).toBeNull();
    expect(JSON.stringify(show(c))).toContain('family.nothingChanged');
    expect(a.declineChild).not.toHaveBeenCalled();
  });
  it('STORY-110 AC16 undo: the form leaves "saving" for its failed state', async () => {
    const x = { ...person, age: 9, withdrawal: { canUndo: true, undoUntil: '2026-12-30T00:00:00Z' } };
    world.people = [x];
    const a = api(); const c = await open('people', tokens(1), a, (l) => call(l, 'onUndo', x));
    call(withProp(show(c), 'onAgree')!, 'onAgree');
    await settle();
    expect(withProp(show(c), 'onAgree')!.props['status']).toBe('failed');
    expect(a.undoWithdrawal).not.toHaveBeenCalled();
  });
  it('STORY-110 AC16 invite: the form leaves "creating" for its failed state', async () => {
    // the person page offers the invite, which is its own view of the list
    const a = api(); reset();
    const props = { api: a as never, token: tokens(1), kind: 'people' as const, online: true, fromUpdate: false, onBack: () => {}, onDone: () => {}, onTransferred: () => {} };
    render(OwnerExit, props); await settle();
    call(render(OwnerExit, props) as Node, 'onOpen', 'p1');
    call(render(OwnerExit, props) as Node, 'onInvite');
    const inside = render(OwnerExit, props) as Node;
    reset();
    call(withProp(show(inside), 'onCreate')!, 'onRole', 'member');
    call(withProp(show(inside), 'onCreate')!, 'onCreate');
    await settle();
    expect(withProp(show(inside), 'onCreate')!.props['status']).toBe('failed');
    expect(a.createInvite).not.toHaveBeenCalled();
  });
  it('STORY-110 AC2 agreeing again does not stay "saving" either', () => {
    expect(readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8')).toMatch(/async function recordAgain\(\) \{[\s\S]{0,200}accessToken\(\)\.catch\(\(\) => ''\)/);
  });
});
