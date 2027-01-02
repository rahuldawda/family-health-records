// STORY-101, STORY-066 and STORY-068: a list that could not be read is never shown as an answer. A withdrawn person is never drawn as a normal one because the withdrawn list failed, and a failed invites read never says
// "no open invites". The last list that was read is kept; with none, the screen says it could not load and offers "Try again".
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/flow-runner.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner: make } = await import('./helpers/flow-runner.ts');
  runner.current = make();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => ({ ...(await import('./helpers/rn-stub-s4.tsx')).reactNativeStub, BackHandler: { addEventListener: () => ({ remove: () => {} }) } }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { FamilyFlow } = await import('../src/FamilyFlow.tsx');

const ME = '00000000-0000-4000-8000-000000000001';
const TOKEN = `x.${btoa(JSON.stringify({ sub: ME }))}.x`;
const profile = (id: string, name: string, account: string | null) => ({ id, full_name: name, date_of_birth: '1950-01-01', account_id: account, managed_by: account ? null : ME, relationship: null, approved_at: null, group_id: 'g' });
const rows = { ok: true as const, memberships: [{ account_id: ME, group_id: 'g', role: 'owner', own_profile_id: 'p-me' }], profiles: [profile('p-me', 'Asha', ME), profile('p-gone', 'Ravi', null)] };
const GONE = { ok: true as const, withdrawn: [{ profileId: 'p-gone', canUndo: true, undoUntil: '2027-01-01', deleteBy: '2027-02-01', backupsGoneBy: '2027-03-01' }] };
const FAILED = { ok: false as const, status: 500, code: 'failed' };
const OFFLINE = { ok: false as const, status: 0, code: 'offline' };
const INVITE = { id: 'i1', role: 'member', forName: null, expiresOn: '2027-01-01', status: 'open' };

function fakeApi() {
  const api = {
    withdrawn: GONE as object,
    invites: { ok: true, invites: [INVITE] } as object,
    loadFamilyRows: async () => rows,
    recordedProfiles: async () => [],
    listWithdrawn: async () => api.withdrawn,
    leave: FAILED as object,
    loadLeaveRows: async () => api.leave,
    listInvites: async () => api.invites,
    createInvite: async () => ({ ok: true, invite: { link: 'https://x.test/j#t', expiresOn: '2027-01-01' } }),
  };
  return api;
}
type Api = ReturnType<typeof fakeApi>;
// the same functions on every render, as the app passes them: a new one would load the family again
const getToken = async () => TOKEN;
const onExit = () => {};
const show = (api: Api, online = true) => runner.current!.settle(FamilyFlow, { api: api as never, token: getToken, online, start: 'family', onExit });
const people = (tree: unknown): { id: string; withdrawn?: boolean }[] | null => all(tree, 'FamilyScreen')[0]?.props['people'] ?? null;
const texts = (tree: unknown) => all(tree, 'Body').map((b) => b.props['children']);
const tryAgain = (tree: unknown) => all(tree, 'Button').find((b) => b.props['label'] === 'common.tryAgain');

beforeEach(() => runner.current!.reset());

describe('STORY-101 the withdrawn list could not be read', () => {
  it('STORY-101 with none read before: the failed state with "Try again", and no person is drawn', async () => {
    const api = fakeApi();
    api.withdrawn = FAILED;
    const tree = await show(api);
    expect(people(tree)).toBeNull();
    expect(texts(tree)).toContain('family.loadFailed');
    api.withdrawn = GONE;
    tryAgain(tree)!.props['onPress']();
    expect(people(await show(api))!.find((x) => x.id === 'p-gone')!.withdrawn).toBe(true);
  });
  it('STORY-101 with no connection it says so', async () => {
    const api = fakeApi();
    api.withdrawn = OFFLINE;
    expect(texts(await show(api))).toContain('family.needsConnection');
  });
  it('STORY-101 the last list read is kept: the person stays withdrawn when the screen is opened again', async () => {
    const api = fakeApi();
    await show(api);
    runner.current!.reset();
    api.withdrawn = FAILED;
    expect(people(await show(api))!.find((x) => x.id === 'p-gone')!.withdrawn).toBe(true);
  });
});

describe('STORY-066 the open invites could not be read', () => {
  async function openInvites(api: Api): Promise<unknown> {
    all(await show(api), 'FamilyScreen')[0]!.props['onInvite']();
    all(await show(api), 'InviteCreateScreen')[0]!.props['onRole']('member');
    all(await show(api), 'InviteCreateScreen')[0]!.props['onCreate']();
    all(await show(api), 'InviteReadyScreen')[0]!.props['onSeeOpen']();
    return show(api);
  }
  const listed = (tree: unknown): { id: string }[] | null => all(tree, 'OpenInvitesScreen')[0]?.props['invites'] ?? null;

  it('STORY-066 with none read before: never the list screen (which would say there are none), but the failed state with "Try again"', async () => {
    const api = fakeApi();
    api.invites = FAILED;
    const tree = await openInvites(api);
    expect(listed(tree)).toBeNull();
    expect(texts(tree)).toContain('family.loadFailed');
    api.invites = { ok: true, invites: [INVITE] };
    tryAgain(tree)!.props['onPress']();
    expect(listed(await show(api))!.map((i) => i.id)).toEqual(['i1']);
  });
  it('STORY-066 while it is being read it says "Loading", not that there are none', async () => {
    const api = fakeApi();
    api.listInvites = () => new Promise<object>(() => {});
    const tree = await openInvites(api);
    expect(listed(tree)).toBeNull();
    expect(texts(tree)).toContain('family.loading');
  });
  it('STORY-066 the last list read is kept', async () => {
    const api = fakeApi();
    const tree = await openInvites(api);
    all(tree, 'OpenInvitesScreen')[0]!.props['onBack']();
    api.invites = FAILED;
    expect(listed(await openInvites(api))!.map((i) => i.id)).toEqual(['i1']);
  });
  it('STORY-066 an earlier empty list is not repeated after a failed read', async () => {
    const api = fakeApi();
    api.invites = { ok: true, invites: [] };
    const tree = await openInvites(api);
    expect(listed(tree)).toEqual([]);
    all(tree, 'OpenInvitesScreen')[0]!.props['onBack']();
    api.invites = FAILED;
    const again = await openInvites(api);
    expect(listed(again)).toBeNull();
    expect(texts(again)).toContain('family.loadFailed');
  });
});

describe('STORY-068 STORY-122 the leave requests could not be read', () => {
  const asked = (tree: unknown) => all(tree, 'FamilyScreen')[0]!.props['leaveRequests'];
  it('STORY-068 STORY-122 AC10 the owner is told that the number is not known, never that nobody asked; once read, the number is there', async () => {
    const api = fakeApi();
    expect(asked(await show(api))).toBe('unknown');
    runner.current!.reset();
    api.leave = { ok: true, requests: [], documents: [] };
    expect(asked(await show(api)), 'read, and nobody asked').toBe(0);
  });
});
