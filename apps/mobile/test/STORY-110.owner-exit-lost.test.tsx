// STORY-110 AC15, AC16 with STORY-051 (Android): a change that got no answer is read back and the screen shows what is there; when that fails too, it says only that it may not be saved.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { find, mockReact, render, reset } from './helpers/hooks.ts';

vi.mock('react', async (original) => {
  const m = mockReact(await original<typeof import('react')>());
  return { ...m, useCallback: <T,>(f: T) => f, useReducer: (r: (x: number) => number, init: number) => { const [v, set] = m.useState(init); return [v, () => set((x: number) => r(x))]; } };
});
vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
const world = vi.hoisted(() => ({ people: [] as unknown[], members: [] as unknown[] }));
vi.mock('@fhr/core', async (original) => ({
  ...(await original<typeof import('@fhr/core')>()),
  accountIdFromToken: () => 'me',
  buildFamily: () => ({ role: 'owner', groupId: 'g', managed: [], members: world.members }),
  heldPeople: () => world.people,
}));
const { useState: hookSlot } = await import('react');
const { OwnerExit } = await import('../src/OwnerExit.tsx');

const KEY = 'testID';
const PRESS = 'onPress';
const person = { id: 'p1', name: 'Nani', age: 70, waiting: false, invited: false, addedBy: 'x', withdrawal: null };
const LOST = { ok: false as const, code: 'offline' };
const dates = { undoUntil: '2026-12-30T00:00:00Z', deleteBy: '2027-01-12T00:00:00Z', backupsGoneBy: '2027-01-19T00:00:00Z' };
/** What the server holds; `down` makes every read after the lost answer fail. */
const server = { withdrawn: [] as unknown[], down: false };
const api = () => ({
  loadFamilyRows: vi.fn(async () => (server.down ? { ok: false, code: 'offline' } : { ok: true })), listWithdrawn: vi.fn(async () => ({ ok: true, withdrawn: server.withdrawn })), listInvites: vi.fn(async () => ({ ok: true, invites: [] })),
  transferOwnership: vi.fn(), previewWithdrawal: vi.fn(async () => ({ ok: true, preview: { hasOpenInvite: false } })), withdrawConsent: vi.fn(), declineChild: vi.fn(), undoWithdrawal: vi.fn(), createInvite: vi.fn(),
});
type Api = ReturnType<typeof api>;
/** The request reaches the server (or not), and no answer comes back. */
const lost = (f: ReturnType<typeof vi.fn>, then: () => void = () => {}) => f.mockImplementation((async () => { then(); return LOST; }) as never);

type El = { type: (p: never) => unknown; props: Record<string, unknown> };
const withProp = (node: unknown, prop: string): El | null => {
  if (node === null || typeof node !== 'object') return null;
  if (Array.isArray(node)) { for (const n of node) { const f = withProp(n, prop); if (f) return f; } return null; }
  const el = node as El;
  if (el.props && prop in el.props) return el;
  return withProp(el.props?.['children'], prop);
};
const settle = () => new Promise((r) => setTimeout(r, 0));
const call = (el: El, prop: string, ...a: unknown[]) => (el.props[prop] as (...x: unknown[]) => void)(...a);

/** The screen with the view it shows: the view's component runs in the hook slots after the screen's own, so both keep their state. */
async function open(kind: 'transfer' | 'people', a: Api) {
  reset();
  const props = { api: a as never, token: async () => 't', kind, online: true, fromUpdate: false, onBack: () => {}, onDone: () => {}, onTransferred: vi.fn() };
  const whole = (p: typeof props) => { const t = OwnerExit(p as never) as unknown as El; if (!t.props || !('fam' in t.props || 'person' in t.props)) return t;
    // The invite form follows the person's page: React mounts it anew, so it gets hook slots of its own here.
    if (t.type.name === 'Invite') for (let i = 0; i < 12; i++) hookSlot(null);
    return t.type(t.props as never); };
  const show = () => render(whole, props) as El;
  show(); await settle();
  // A screen's main button sits in its footer, not among the children.
  const get = (id: string) => find(show(), id, KEY) ?? find(show().props['footer'], id, KEY);
  const press = (id: string) => (get(id)!.props[PRESS] as () => void)();
  return { show, get, press, onTransferred: props.onTransferred, says: () => JSON.stringify(show()) };
}
type Screen_ = Awaited<ReturnType<typeof open>>;

const unsure = (s: Screen_) => {
  const words = s.says();
  expect(words).toContain('family.changeUnsure');
  expect(words).toMatch(/family\.(loadFailed|needsConnection)/);
  expect(words).not.toContain('family.nothingChanged');
  expect(s.get('held-retry')).not.toBeNull();
};

beforeEach(() => { world.people = [person]; world.members = [{ id: 'b', name: 'Bina', role: 'member' }]; server.withdrawn = []; server.down = false; });

describe('STORY-110 AC15 AC16 STORY-051 no answer to a change (Android)', () => {
  const transfer = async (a: Api) => {
    const s = await open('transfer', a);
    call(withProp(s.show(), 'onConfirm')!, 'onSelect', 'b');
    call(withProp(s.show(), 'onConfirm')!, 'onConfirm');
    await settle();
    return s;
  };
  it('STORY-110 AC15 STORY-051 transfer that was saved: it counts as done', async () => {
    const a = api(); lost(a.transferOwnership, () => { world.members = [{ id: 'b', name: 'Bina', role: 'owner' }]; });
    const s = await transfer(a);
    expect(s.onTransferred).toHaveBeenCalledWith('Bina');
  });
  it('STORY-110 AC15 STORY-051 transfer that was not saved: the screen says it failed', async () => {
    const a = api(); lost(a.transferOwnership);
    const s = await transfer(a);
    expect(s.onTransferred).not.toHaveBeenCalled();
    expect(withProp(s.show(), 'onConfirm')!.props).toMatchObject({ status: 'failed', confirming: false });
  });
  it('STORY-110 AC15 STORY-051 transfer that cannot be read back: only "may not be saved", and the sentence goes when the family loads', async () => {
    const a = api(); lost(a.transferOwnership, () => { server.down = true; });
    const s = await transfer(a);
    unsure(s);
    server.down = false;
    s.press('held-retry'); s.show(); await settle();
    expect(s.says()).not.toContain('family.changeUnsure');
  });

  const person1 = async (a: Api) => { const s = await open('people', a); call(withProp(s.show(), 'onOpen')!, 'onOpen', 'p1'); return s; };
  const withdraw = async (a: Api) => {
    const s = await person1(a);
    s.press('held-withdraw'); await settle();
    call(withProp(s.show(), 'onConfirm')!, 'onConfirm');
    await settle();
    return s;
  };
  it('STORY-110 AC16 STORY-051 withdraw that was saved: the dialog shows it done with the server dates', async () => {
    const a = api(); lost(a.withdrawConsent, () => { server.withdrawn = [{ profileId: 'p1', canUndo: true, ...dates }]; });
    const s = await withdraw(a);
    expect(withProp(s.show(), 'onConfirm')!.props['state']).toBe('done');
    expect(withProp(s.show(), 'onConfirm')!.props['dates']).toMatchObject(dates);
  });
  it('STORY-110 AC16 STORY-051 withdraw that was not saved: the dialog shows its error', async () => {
    const a = api(); lost(a.withdrawConsent);
    const s = await withdraw(a);
    expect(withProp(s.show(), 'onConfirm')!.props['state']).toBe('error');
  });
  it('STORY-110 AC16 STORY-051 withdraw that cannot be read back: only "may not be saved"', async () => {
    const a = api(); lost(a.withdrawConsent, () => { server.down = true; });
    unsure(await withdraw(a));
  });

  const decline = async (a: Api) => {
    world.people = [{ ...person, age: 9, waiting: true }];
    const s = await person1(a);
    s.press('held-decline');
    call(withProp(s.show(), 'onConfirmDecline')!, 'onConfirmDecline');
    await settle();
    return s;
  };
  it('STORY-110 AC16 STORY-051 decline that was saved: back to the list, no failure said', async () => {
    const a = api(); lost(a.declineChild, () => { world.people = []; });
    const s = await decline(a);
    s.show(); await settle();
    expect(s.says()).not.toContain('family.nothingChanged');
    expect(withProp(s.show(), 'people')!.props['people']).toEqual([]);
  });
  it('STORY-110 AC16 STORY-051 decline that was not saved: the failure is shown', async () => {
    const a = api(); lost(a.declineChild);
    expect((await decline(a)).says()).toContain('family.nothingChanged');
  });
  it('STORY-110 AC16 STORY-051 decline that cannot be read back: only "may not be saved"', async () => {
    const a = api(); lost(a.declineChild, () => { server.down = true; });
    unsure(await decline(a));
  });

  const undo = async (a: Api) => {
    const x = { ...person, age: 9, withdrawal: { canUndo: true, undoUntil: dates.undoUntil } };
    world.people = [x]; server.withdrawn = [{ profileId: 'p1', canUndo: true, ...dates }];
    const s = await open('people', a);
    call(withProp(s.show(), 'onUndo')!, 'onUndo', x);
    call(withProp(s.show(), 'onAgree')!, 'onAgree');
    await settle();
    return s;
  };
  it('STORY-110 AC16 STORY-051 undo that was saved: back to the list', async () => {
    const a = api(); lost(a.undoWithdrawal, () => { server.withdrawn = []; world.people = [person]; });
    const s = await undo(a);
    s.show(); await settle();
    expect(withProp(s.show(), 'onAgree')).toBeNull();
    expect(withProp(s.show(), 'people')).not.toBeNull();
  });
  it('STORY-110 AC16 STORY-051 undo that was not saved: the form shows its failure', async () => {
    const a = api(); lost(a.undoWithdrawal);
    expect(withProp((await undo(a)).show(), 'onAgree')!.props['status']).toBe('failed');
  });
  it('STORY-110 AC16 STORY-051 undo that cannot be read back: only "may not be saved"', async () => {
    const a = api(); lost(a.undoWithdrawal, () => { server.down = true; });
    unsure(await undo(a));
  });

  const invite = async (a: Api) => {
    const s = await person1(a);
    s.press('held-invite');
    call(withProp(s.show(), 'onCreate')!, 'onRole', 'member');
    call(withProp(s.show(), 'onCreate')!, 'onCreate');
    await settle();
    return s;
  };
  it('STORY-110 AC16 STORY-051 invite that was made: the list shows the person as invited (the link cannot be fetched again)', async () => {
    const a = api(); lost(a.createInvite, () => { world.people = [{ ...person, invited: true }]; });
    const s = await invite(a);
    s.show(); await settle();
    expect(withProp(s.show(), 'onCreate')).toBeNull();
    expect((withProp(s.show(), 'people')!.props['people'] as { invited: boolean }[])[0]!.invited).toBe(true);
  });
  it('STORY-110 AC16 STORY-051 invite that was not made: the form shows its failure', async () => {
    const a = api(); lost(a.createInvite);
    expect(withProp((await invite(a)).show(), 'onCreate')!.props['status']).toBe('failed');
  });
  it('STORY-110 AC16 STORY-051 invite that cannot be read back: only "may not be saved"', async () => {
    const a = api(); lost(a.createInvite, () => { server.down = true; });
    unsure(await invite(a));
  });
});
