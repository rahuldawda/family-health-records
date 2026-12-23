// STORY-051: a family write with no answer. The family is read again and the screen shows what is there; "Nothing was changed" is said only when that is what the read shows, and when nothing can be read
// the screen says only that it could not load.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/flow-runner.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner } = await import('./helpers/flow-runner.ts');
  runner.current = flowRunner();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
// navigation is a fake: a new address is a new mount, as App gives the flow key={route}
const nav = vi.hoisted(() => ({ to: null as string | null }));
vi.mock('../src/router.ts', async (original) => ({ ...(await original<typeof import('../src/router.ts')>()), navigate: (path: string) => { nav.to = path; } }));
const { FamilyFlow } = await import('../src/FamilyFlow.tsx');
const { pathOf } = await import('../src/router.ts');

const ME = '00000000-0000-4000-8000-000000000001';
const BEA = '00000000-0000-4000-8000-000000000002';
const TOKEN = `x.${btoa(JSON.stringify({ sub: ME }))}.x`;
const NONE = { ok: false as const, status: 0, code: 'offline' };
const profile = (id: string, name: string, account: string | null) => ({ id, full_name: name, date_of_birth: '1950-01-01', account_id: account, managed_by: account ? null : ME, relationship: null, approved_at: null, group_id: 'g' });
const member = (account: string, role: string, own: string) => ({ account_id: account, group_id: 'g', role, own_profile_id: own });

/** The server's state; a write with no answer changes it (`lands`) or not. */
function world(lands: boolean) {
  const state = {
    down: false,
    memberships: [member(ME, 'owner', 'p-me'), member(BEA, 'member', 'p-bea')],
    profiles: [profile('p-me', 'Asha', ME), profile('p-bea', 'Bea', BEA), profile('p-gone', 'Ravi', null)],
    withdrawn: [] as object[],
    invites: [] as object[],
  };
  const write = (change: () => void) => async () => { if (lands) change(); return NONE; };
  const api = {
    loadFamilyRows: async () => (state.down ? NONE : { ok: true, memberships: [...state.memberships], profiles: [...state.profiles] }),
    recordedProfiles: async () => [],
    listWithdrawn: async () => (state.down ? NONE : { ok: true, withdrawn: [...state.withdrawn] }),
    loadLeaveRows: async () => ({ ok: true, requests: [], documents: [] }),
    listInvites: async () => (state.down ? NONE : { ok: true, invites: [...state.invites] }),
    removeMember: write(() => { state.memberships = state.memberships.filter((m) => m.account_id !== BEA); }),
    changeRole: write(() => { state.memberships = [state.memberships[0]!, member(BEA, 'viewer', 'p-bea')]; }),
    transferOwnership: write(() => { state.memberships = [member(ME, 'caregiver', 'p-me'), member(BEA, 'owner', 'p-bea')]; }),
    createProfile: write(() => { state.profiles.push(profile('p-new', 'Nani', null)); }),
    createInvite: write(() => { state.invites.push({ id: 'i1', role: 'member', forName: null, expiresOn: '2027-01-01', status: 'open' }); }),
    withdrawConsent: write(() => { state.withdrawn = [{ profileId: 'p-gone', canUndo: true, undoUntil: '2027-01-01', deleteBy: '2027-02-01', backupsGoneBy: '2027-03-01' }]; }),
    previewWithdrawal: async () => ({ ok: true, preview: { undoUntil: '2027-01-01', deleteBy: '2027-02-01', backupsGoneBy: '2027-03-01', hasOpenInvite: false } }),
  };
  return { api, state };
}
type World = ReturnType<typeof world>;
type Route = Parameters<typeof FamilyFlow>[0]['route'];
let route: Route = 'family';
let personId: string | null = null;
// the same functions on every render, as the app passes them: a new one would load the family again
const getToken = async () => TOKEN;
async function show(w: World): Promise<unknown> {
  for (;;) {
    const tree = await runner.current!.settle(FamilyFlow, { api: w.api as never, token: getToken, route, personId });
    if (nav.to === null) return tree;
    const to = nav.to; nav.to = null;
    const person = /^\/family\/person\/(.+)$/.exec(to);
    route = person ? 'familyPerson' : (['familyRoles', 'familyTransfer', 'familyInvite', 'familyInvites', 'familyAdd', 'family'] as const).find((r) => pathOf(r) === to)!;
    personId = person?.[1] ?? null;
    runner.current!.reset();
  }
}
const first = (tree: unknown, name: string) => all(tree, name)[0]?.props ?? null;
const failedState = (tree: unknown) => all(tree, 'p').map((b) => b.props['children']).some((x) => x === 'family.needsConnection' || x === 'family.loadFailed');
async function open(w: World, on: string) { first(await show(w), 'FamilyScreen')![on](); return show(w); }

beforeEach(() => { runner.current!.reset(); route = 'family'; personId = null; nav.to = null; vi.stubGlobal('document', { querySelector: () => null }); });

async function remove(w: World) {
  first(await open(w, 'onRoles'), 'PeopleAndRolesScreen')!['onOpen'](BEA);
  first(await show(w), 'RoleSheet')!['onRemove']();
  first(await show(w), 'RemoveMemberDialog')!['onConfirm']();
  return show(w);
}

describe('STORY-051 remove a member, no answer', () => {
  it('STORY-051 it was removed: the dialog closes and the list is without them', async () => {
    const tree = await remove(world(true));
    expect(first(tree, 'RemoveMemberDialog')).toBeNull();
    expect(first(tree, 'PeopleAndRolesScreen')!['members'].map((m: { id: string }) => m.id)).toEqual([ME]);
  });
  it('STORY-051 it was not: the dialog says so', async () => {
    expect(first(await remove(world(false)), 'RemoveMemberDialog')!['status']).toBe('failed');
  });
  it('STORY-051 it cannot be read: no sentence about the removal, only that the family could not load', async () => {
    const w = world(true);
    w.api.removeMember = async () => { w.state.down = true; return NONE; };
    const tree = await remove(w);
    expect(first(tree, 'RemoveMemberDialog')).toBeNull();
    expect(failedState(tree)).toBe(true);
  });
});

describe('STORY-051 the other family writes, no answer', () => {
  it.each([[true, 'snack'], [false, 'failed']] as const)('STORY-051 change role (saved: %s) shows %s', async (lands, shows) => {
    const w = world(lands);
    first(await open(w, 'onRoles'), 'PeopleAndRolesScreen')!['onOpen'](BEA);
    first(await show(w), 'RoleSheet')!['onPick']('viewer');
    const tree = await show(w);
    expect(first(tree, 'Snackbar') !== null).toBe(shows === 'snack');
    expect(first(tree, 'PeopleAndRolesScreen')!['failed']).toBe(shows === 'failed');
  });
  it.each([[true, 'Bea', 'idle'], [false, null, 'failed']] as const)('STORY-051 transfer (saved: %s)', async (lands, done, status) => {
    const w = world(lands);
    first(await open(w, 'onRoles'), 'PeopleAndRolesScreen')!['onTransfer']();
    first(await show(w), 'TransferOwnershipScreen')!['onSelect'](BEA);
    first(await show(w), 'TransferOwnershipScreen')!['onConfirm']();
    const screen = first(await show(w), 'TransferOwnershipScreen')!;
    expect(screen['doneName']).toBe(done);
    expect(screen['status']).toBe(status);
  });
  it.each([true, false])('STORY-051 add a person (saved: %s)', async (lands) => {
    const w = world(lands);
    first(await open(w, 'onAdd'), 'AddPersonScreen')!['onContinue']({ full_name: 'Nani', date_of_birth: '1950-01-01', relationship: 'parent' });
    first(await show(w), 'RecordAgreementScreen')!['onMethod']('oral');
    first(await show(w), 'RecordAgreementScreen')!['onSave']();
    const tree = await show(w);
    if (lands) expect(first(tree, 'FamilyScreen')!['people'].map((x: { name: string }) => x.name)).toContain('Nani');
    else expect(first(tree, 'RecordAgreementScreen')!['status']).toBe('failed');
  });
  it('STORY-051 an invite: its link is lost, so the open invites are shown, with no sentence', async () => {
    const w = world(true);
    first(await open(w, 'onInvite'), 'InviteCreateScreen')!['onRole']('member');
    first(await show(w), 'InviteCreateScreen')!['onCreate']();
    const tree = await show(w);
    expect(first(tree, 'OpenInvitesScreen')!['invites'].map((i: { id: string }) => i.id)).toEqual(['i1']);
  });
  it.each([[true, 'done'], [false, 'error']] as const)('STORY-051 withdraw consent (saved: %s) is %s', async (lands, stateShown) => {
    const w = world(lands);
    first(await show(w), 'FamilyScreen')!['onOpenPerson']('p-gone');
    first(await show(w), 'PersonScreen')!['onWithdraw']();
    first(await show(w), 'WithdrawConsentDialog')!['onConfirm']();
    expect(first(await show(w), 'WithdrawConsentDialog')!['state']).toBe(stateShown);
  });
});
