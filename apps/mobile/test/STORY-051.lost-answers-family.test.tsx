// STORY-051, LOST-ANSWERS sections 5 and 6: a family change with no answer that cannot be read back says it may not be saved, adding a person cannot be pressed twice over, and a lost invite link says so.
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
const NONE = { ok: false as const, status: 0, code: 'offline' };
const profile = (id: string, name: string, account: string | null) => ({ id, full_name: name, date_of_birth: '1950-01-01', account_id: account, managed_by: account ? null : ME, relationship: null, approved_at: null, group_id: 'g' });

function world() {
  const state = { down: false, profiles: [profile('p-me', 'Asha', ME)], invites: [] as object[] };
  const api = {
    loadFamilyRows: async () => (state.down ? NONE : { ok: true, memberships: [{ account_id: ME, group_id: 'g', role: 'owner', own_profile_id: 'p-me' }], profiles: [...state.profiles] }),
    recordedProfiles: async () => [],
    listWithdrawn: async () => (state.down ? NONE : { ok: true, withdrawn: [] }),
    loadLeaveRows: async () => ({ ok: true, requests: [], documents: [] }),
    listInvites: async () => (state.down ? NONE : { ok: true, invites: [...state.invites] }),
    createProfile: async () => { state.profiles.push(profile('p-new', 'Nani', null)); state.down = true; return NONE; },
    createInvite: async () => NONE,
  };
  return { api, state };
}
type World = ReturnType<typeof world>;
const getToken = async () => TOKEN;
const onExit = () => {};
let online = true;
const show = (w: World) => runner.current!.settle(FamilyFlow, { api: w.api as never, token: getToken, start: 'family', onExit, online });
const first = (tree: unknown, name: string) => all(tree, name)[0]?.props ?? null;
const words = (tree: unknown) => [...all(tree, 'Banner'), ...all(tree, 'Body')].map((b) => b.props['children']);
const button = (tree: unknown, id: string) => all(tree, 'Button').find((b) => b.props['testID'] === id)?.props ?? null;
const retry = (tree: unknown) => all(tree, 'Button').find((b) => b.props['label'] === 'common.tryAgain')!.props['onPress']();

beforeEach(() => { runner.current!.reset(); online = true; });

async function addPerson(w: World) {
  first(await show(w), 'FamilyScreen')!['onAdd']();
  first(await show(w), 'AddPersonScreen')!['onContinue']({ full_name: 'Nani', date_of_birth: '1950-01-01', relationship: 'parent' });
  first(await show(w), 'RecordAgreementScreen')!['onMethod']('button');
  first(await show(w), 'RecordAgreementScreen')!['onSave']();
  return show(w);
}

describe('STORY-051 a family change that cannot be read back', () => {
  it('STORY-051 says first that the last change may not be saved', async () => {
    const tree = await addPerson(world());
    expect(words(tree)).toEqual(['family.changeUnsure', 'family.needsConnection']);
  });
  it('STORY-051 the sentence is in the plain notice box, not in error colours', async () => {
    const notice = first(await addPerson(world()), 'Banner')!;
    expect(notice).toMatchObject({ testID: 'family-change-unsure', children: 'family.changeUnsure' });
    expect(notice['error']).toBeFalsy();
  });
  it('STORY-051 adding a person: "Try again" opens the Family list, not the filled form, and the sentence goes', async () => {
    const w = world();
    const tree = await addPerson(w);
    w.state.down = false;
    retry(tree);
    const after = await show(w);
    expect(first(after, 'FamilyScreen')!['people'].map((p: { name: string }) => p.name)).toContain('Nani');
    expect(first(after, 'RecordAgreementScreen')).toBeNull();
    expect(words(after)).not.toContain('family.changeUnsure');
  });
  it('STORY-051 still unreadable after "Try again": the sentence stays', async () => {
    const w = world();
    retry(await addPerson(w));
    expect(words(await show(w))).toContain('family.changeUnsure');
  });
  it('STORY-051 a family that simply cannot load says nothing about a change', async () => {
    const w = world();
    w.state.down = true;
    expect(words(await show(w))).not.toContain('family.changeUnsure');
  });
});

async function loseLink(w: World) {
  first(await show(w), 'FamilyScreen')!['onInvite']();
  first(await show(w), 'InviteCreateScreen')!['onRole']('member');
  first(await show(w), 'InviteCreateScreen')!['onCreate']();
  return show(w);
}

describe('STORY-051 the invite link was lost', () => {
  it('STORY-051 Open invites says so and offers a new invite, which opens an empty form', async () => {
    const w = world();
    const list = first(await loseLink(w), 'OpenInvitesScreen')!;
    expect(list['linkLost']).toBe(true);
    list['onInvite']();
    expect(first(await show(w), 'InviteCreateScreen')!['role']).toBeNull();
  });
  it('STORY-051 the list cannot be read: the notice still shows above "Try again"', async () => {
    const w = world();
    w.api.createInvite = async () => { w.state.down = true; return NONE; };
    const tree = await loseLink(w);
    expect(all(tree, 'Banner').map((b) => b.props['children'])).toContain('signin.open.linkLost');
    expect(button(tree, 'invites-retry')).not.toBeNull();
  });
  it('STORY-051 opened by the person themselves it says nothing', async () => {
    const w = world();
    const tree = await loseLink(w);
    first(tree, 'OpenInvitesScreen')!['onBack']();
    first(await show(w), 'FamilyScreen')!['onInvite']();
    w.api.createInvite = async () => ({ ok: true, invite: { link: 'l', expiresOn: '2027-01-01' } }) as never;
    first(await show(w), 'InviteCreateScreen')!['onRole']('member');
    first(await show(w), 'InviteCreateScreen')!['onCreate']();
    first(await show(w), 'InviteReadyScreen')!['onSeeOpen']();
    expect(first(await show(w), 'OpenInvitesScreen')!['linkLost']).toBeFalsy();
  });
});
