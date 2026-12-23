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
const nav = vi.hoisted(() => ({ to: null as string | null }));
vi.mock('../src/router.ts', async (original) => ({ ...(await original<typeof import('../src/router.ts')>()), navigate: (path: string) => { nav.to = path; } }));
const { FamilyFlow } = await import('../src/FamilyFlow.tsx');
const { pathOf } = await import('../src/router.ts');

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
type Route = Parameters<typeof FamilyFlow>[0]['route'];
let route: Route = 'family';
const getToken = async () => TOKEN;
async function show(w: World): Promise<unknown> {
  for (;;) {
    const tree = await runner.current!.settle(FamilyFlow, { api: w.api as never, token: getToken, route, personId: null });
    if (nav.to === null) return tree;
    const to = nav.to; nav.to = null;
    route = (['familyInvite', 'familyInvites', 'familyAdd', 'family'] as const).find((r) => pathOf(r) === to)!;
    runner.current!.reset();
  }
}
const first = (tree: unknown, name: string) => all(tree, name)[0]?.props ?? null;
const words = (tree: unknown) => all(tree, 'p').map((b) => b.props['children']);
const button = (tree: unknown, id: string) => all(tree, 'button').find((b) => b.props['data-testid'] === id)?.props ?? null;
const retry = (tree: unknown) => all(tree, 'button').find((b) => b.props['children'] === 'common.tryAgain')!.props['onClick']();

beforeEach(() => { runner.current!.reset(); route = 'family'; nav.to = null; vi.stubGlobal('document', { querySelector: () => null }); });

async function addPerson(w: World) {
  first(await show(w), 'FamilyScreen')!['onAdd']();
  first(await show(w), 'AddPersonScreen')!['onContinue']({ full_name: 'Nani', date_of_birth: '1950-01-01', relationship: 'parent' });
  first(await show(w), 'RecordAgreementScreen')!['onMethod']('oral');
  first(await show(w), 'RecordAgreementScreen')!['onSave']();
  return show(w);
}

describe('STORY-051 a family change that cannot be read back', () => {
  it('STORY-051 says first that the last change may not be saved, as a status and not an alert', async () => {
    const tree = await addPerson(world());
    expect(words(tree)).toEqual(['family.changeUnsure', 'family.needsConnection']);
    expect(all(tree, 'p')[0]!.props['role']).toBe('status');
  });
  it('STORY-051 adding a person: "Try again" opens the Family list, not the filled form, and the sentence goes', async () => {
    const w = world();
    const tree = await addPerson(w);
    w.state.down = false;
    retry(tree);
    const after = await show(w);
    expect(route).toBe('family');
    expect(first(after, 'FamilyScreen')!['people'].map((p: { name: string }) => p.name)).toContain('Nani');
    expect(words(after)).not.toContain('family.changeUnsure');
  });
  it('STORY-051 still unreadable after "Try again": the sentence stays and the form does not come back', async () => {
    const w = world();
    retry(await addPerson(w));
    const after = await show(w);
    expect(words(after)).toContain('family.changeUnsure');
    expect(first(after, 'AddPersonScreen')).toBeNull();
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
    w.api.createInvite = async () => { w.state.down = false; w.api.listInvites = async () => NONE; return NONE; };
    const tree = await loseLink(w);
    expect(words(tree)).toContain('signin.open.linkLost');
    expect(button(tree, 'invites-retry')).not.toBeNull();
  });
  it('STORY-051 opened again later it says nothing', async () => {
    const w = world();
    first(await loseLink(w), 'OpenInvitesScreen')!['onBack']();
    await show(w);
    route = 'familyInvites';
    runner.current!.reset();
    expect(first(await show(w), 'OpenInvitesScreen')!['linkLost']).toBeFalsy();
  });
});
