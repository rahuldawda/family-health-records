// STORY-101, STORY-064, STORY-066, STORY-092, STORY-069, STORY-068, STORY-062: on Android a late answer about one person or screen never moves or marks another.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/flow-runner.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner } = await import('./helpers/flow-runner.ts');
  runner.current = flowRunner();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => ({ ...(await import('./helpers/rn-stub-s4.tsx')).reactNativeStub, BackHandler: { addEventListener: () => ({ remove: () => {} }) } }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { FamilyFlow } = await import('../src/FamilyFlow.tsx');

const ME = '00000000-0000-4000-8000-000000000001';
const TOKEN = `x.${btoa(JSON.stringify({ sub: ME }))}.x`;
const profile = (id: string, name: string, account: string | null, extra: object = {}) => ({ id, full_name: name, date_of_birth: '1950-01-01', account_id: account, managed_by: account ? null : ME, relationship: null, approved_at: '2026-01-01T00:00:00Z', group_id: 'g', ...extra });
const member = (id: string, role: string, own: string) => ({ account_id: id, group_id: 'g', role, own_profile_id: own });
const child = (id: string, name: string) => profile(id, name, null, { date_of_birth: '2018-01-01', approved_at: null });

interface Held { answer: (r: unknown) => void }
function world(o: { role?: string; requests?: boolean } = {}) {
  const held: Record<string, Held[]> = {};
  const hold = (name: string) => () => new Promise((answer) => { (held[name] ??= []).push({ answer }); });
  const state = { withdrawn: [] as object[] };
  const api = {
    loadFamilyRows: async () => ({
      ok: true,
      memberships: [member(ME, o.role ?? 'owner', 'p-me'), member('acc-c', 'member', 'p-c'), member('acc-d', 'member', 'p-d')],
      profiles: [profile('p-me', 'Asha', ME), profile('p-c', 'Chitra', 'acc-c'), profile('p-d', 'Dev', 'acc-d'), profile('p-a', 'Anil', null), profile('p-b', 'Bina', null), child('k-1', 'Kiran'), child('k-2', 'Kavya')],
    }),
    recordedProfiles: async () => [],
    listWithdrawn: async () => ({ ok: true, withdrawn: [...state.withdrawn] }),
    loadLeaveRows: async () => ({ ok: true, requests: o.requests ? ['c', 'd'].map((x) => ({ id: `req-${x}`, account_id: `acc-${x}`, group_id: 'g', status: 'pending', requested_at: '2026-12-01T00:00:00Z' })) : [], documents: [] }),
    listInvites: async () => ({ ok: true, invites: [] }),
    undoWithdrawal: hold('undo'), createProfile: hold('create'), createInvite: hold('invite'), approveChild: hold('approve'), declineChild: hold('decline'),
    removeMember: hold('remove'), cancelLeave: hold('cancelLeave'), requestLeave: hold('requestLeave'), decideLeave: hold('decide'), transferOwnership: hold('transfer'),
  };
  const later = () => new Promise((r) => setTimeout(r, 0));
  const answer = async (name: string, r: unknown, i = 0) => { held[name]![i]!.answer(r); await later(); await later(); };
  return { api, state, answer, held };
}
type World = ReturnType<typeof world>;
const OK = { ok: true as const };
const REFUSED = { ok: false as const, status: 500, code: 'server' };
const getToken = async () => TOKEN;
const onExit = () => {};
let start: 'family' | 'leave' = 'family';
const show = (w: World) => runner.current!.settle(FamilyFlow, { api: w.api as never, token: getToken, start, onExit, online: true });
const one = async (w: World, name: string) => all(await show(w), name)[0]?.props ?? null;
const family = async (w: World) => (await one(w, 'FamilyScreen'))!;

beforeEach(() => { runner.current!.reset(); start = 'family'; });

const gone = (id: string) => ({ profileId: id, canUndo: true, undoUntil: '2027-01-01T00:00:00Z', deleteBy: '2027-02-01T00:00:00Z', backupsGoneBy: '2027-03-01T00:00:00Z' });
/** Undo for Anil is sent; the person leaves and starts the undo for Bina. */
async function undoThenBina(w: World) {
  w.state.withdrawn = [gone('p-a'), gone('p-b')];
  (await family(w))['onOpenPerson']('p-a');
  (await one(w, 'PersonScreen'))!['onUndo']();
  (await one(w, 'RecordAgreementScreen'))!['onMethod']('button');
  (await one(w, 'RecordAgreementScreen'))!['onSave']();
  await show(w);
  (await one(w, 'RecordAgreementScreen'))!['onOk']();
  (await one(w, 'PersonScreen'))!['onBack']();
  (await family(w))['onOpenPerson']('p-b');
  (await one(w, 'PersonScreen'))!['onUndo']();
  await show(w);
}
const onBinaUndo = async (w: World) => expect(await one(w, 'RecordAgreementScreen')).toMatchObject({ name: 'Bina', status: 'idle' });

describe('STORY-101 a late undo', () => {
  it("STORY-101 success for the first person does not leave the second person's screen", async () => {
    const w = world(); await undoThenBina(w);
    await w.answer('undo', OK);
    await onBinaUndo(w);
  });
  it("STORY-101 a refusal for the first person is not said on the second person's screen", async () => {
    const w = world(); await undoThenBina(w);
    await w.answer('undo', { ok: false, status: 409, code: 'undo_expired' });
    await onBinaUndo(w);
  });
  it('STORY-101 "nothing was saved" for the first person is not said on the second person\'s screen', async () => {
    const w = world(); await undoThenBina(w);
    await w.answer('undo', REFUSED);
    await onBinaUndo(w);
  });
});

async function fillAdd(w: World, name: string) {
  (await one(w, 'AddPersonScreen'))!['onContinue']({ full_name: name, date_of_birth: '1950-01-01', relationship: 'parent' });
  (await one(w, 'RecordAgreementScreen'))!['onMethod']('button');
}
describe('STORY-064 a late "add person"', () => {
  for (const [label, r] of [['success', { ok: true, profileId: 'p-new' }], ['failure', REFUSED]] as const) {
    it(`STORY-064 ${label} for the first person leaves the second person's screen as it is`, async () => {
      const w = world();
      (await family(w))['onAdd']();
      await fillAdd(w, 'Nani');
      (await one(w, 'RecordAgreementScreen'))!['onSave']();
      await show(w);
      (await one(w, 'RecordAgreementScreen'))!['onOk']();
      (await family(w))['onAdd']();
      await fillAdd(w, 'Nana');
      await show(w);
      await w.answer('create', r);
      expect(await one(w, 'RecordAgreementScreen')).toMatchObject({ name: 'Nana', status: 'idle', method: 'button' });
    });
  }
});

describe('STORY-066 a late invite', () => {
  for (const [label, r] of [['link', { ok: true, invite: { link: 'https://example.test/i/1', expiresOn: '2027-01-01' } }], ['failure', REFUSED], ['wrong email', { ok: false, status: 400, code: 'invalid_email' }], ['lost answer', { ok: false, status: 0, code: 'offline' }]] as const) {
    it(`STORY-066 the ${label} of the first invite leaves the second form as it is`, async () => {
      const w = world();
      (await family(w))['onInvite']();
      (await one(w, 'InviteCreateScreen'))!['onRole']('member');
      (await one(w, 'InviteCreateScreen'))!['onCreate']();
      await show(w);
      (await one(w, 'InviteCreateScreen'))!['onBack']();
      (await family(w))['onInvite']();
      (await one(w, 'InviteCreateScreen'))!['onRole']('viewer');
      await show(w);
      await w.answer('invite', r);
      expect(await one(w, 'InviteCreateScreen')).toMatchObject({ role: 'viewer', status: 'idle', emailRejected: false });
    });
  }
});

describe('STORY-092 a late child answer', () => {
  for (const [label, send] of [['approve', 'onApprove'], ['decline', 'onConfirmDecline']] as const) {
    it(`STORY-092 AC9 a late ${label} answer for the first child leaves the second child's dialog open`, async () => {
      const w = world();
      (await family(w))['onApprove']('k-1');
      (await one(w, 'ChildApprovalDialog'))![send]();
      await show(w);
      (await one(w, 'ChildApprovalDialog'))!['onCancel']();
      (await family(w))['onApprove']('k-2');
      await show(w);
      await w.answer(label, OK);
      expect(await one(w, 'ChildApprovalDialog')).toMatchObject({ name: 'Kavya', status: 'idle', result: null });
    });
  }
});

describe('STORY-069 a late removal', () => {
  const pick = async (w: World, account: string) => {
    (await one(w, 'PeopleAndRolesScreen'))!['onOpen'](account);
    (await one(w, 'RoleSheet'))!['onRemove']();
  };
  for (const [label, r] of [['success', OK], ['failure', REFUSED]] as const) {
    it(`STORY-069 ${label} for the first member leaves the second member's dialog as it is`, async () => {
      const w = world();
      (await family(w))['onRoles']();
      await pick(w, 'acc-c');
      (await one(w, 'RemoveMemberDialog'))!['onConfirm']();
      await show(w);
      (await one(w, 'RemoveMemberDialog'))!['onCancel']();
      await pick(w, 'acc-d');
      await show(w);
      await w.answer('remove', r);
      expect(await one(w, 'RemoveMemberDialog')).toMatchObject({ name: 'Dev', status: 'idle' });
    });
  }
});

describe('STORY-068 a late leave request', () => {
  it('STORY-068 a late failure of "ask to leave" is not said after the person left the screen and came back', async () => {
    const w = world({ role: 'member' });
    (await family(w))['onLeave']();
    (await one(w, 'LeaveScreen'))!['onConfirm']();
    await show(w);
    (await one(w, 'LeaveScreen'))!['onCancel']();
    (await family(w))['onLeave']();
    await show(w);
    await w.answer('requestLeave', REFUSED);
    expect((await one(w, 'LeaveScreen'))!['busy']).toBe('idle');
  });
  it('STORY-068 a late failure of "cancel my request" is not said on the next visit', async () => {
    const w = world({ role: 'member' });
    (await family(w))['onLeave']();
    (await one(w, 'LeaveScreen'))!['onCancelRequest']();
    await show(w);
    (await one(w, 'LeaveScreen'))!['onCancel']();
    (await family(w))['onLeave']();
    await show(w);
    await w.answer('cancelLeave', REFUSED);
    expect((await one(w, 'LeaveScreen'))!['busy']).toBe('idle');
  });
  for (const [label, r] of [['success', OK], ['failure', REFUSED]] as const) {
    it(`STORY-068 a late ${label} for the first request leaves the second request's question open`, async () => {
      const w = world({ requests: true });
      (await family(w))['onRequests']();
      (await one(w, 'LeaveRequestsScreen'))!['onApprove']('req-c');
      (await one(w, 'LeaveRequestsScreen'))!['onConfirmApprove']();
      await show(w);
      (await one(w, 'LeaveRequestsScreen'))!['onCancelApprove']();
      (await one(w, 'LeaveRequestsScreen'))!['onApprove']('req-d');
      await show(w);
      await w.answer('decide', r);
      expect(await one(w, 'LeaveRequestsScreen')).toMatchObject({ confirmId: 'req-d', busy: 'idle' });
    });
  }
});

describe('STORY-062 a late ownership transfer', () => {
  for (const [label, r] of [['success', OK], ['failure', REFUSED]] as const) {
    it(`STORY-062 ${label} after the person left says nothing on the next transfer screen`, async () => {
      const w = world();
      const open = async () => { (await family(w))['onRoles'](); (await one(w, 'PeopleAndRolesScreen'))!['onTransfer'](); };
      await open();
      (await one(w, 'TransferOwnershipScreen'))!['onSelect']('acc-c');
      (await one(w, 'TransferOwnershipScreen'))!['onConfirm']();
      await show(w);
      (await one(w, 'TransferOwnershipScreen'))!['onBack']();
      await open();
      await show(w);
      await w.answer('transfer', r);
      expect(await one(w, 'TransferOwnershipScreen')).toMatchObject({ doneName: null, status: 'idle' });
    });
  }
});
