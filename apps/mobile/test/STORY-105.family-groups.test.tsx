// STORY-105 AC2, AC3 (Android): each list of the family and people screens is a group of rows (STORY-104); a row that opens something ends in a
// chevron. "Add a person" (primary) and "Leave the family" (text) are not list rows and stay buttons. Each role sees what it saw on main 6905dba1.
import { describe, expect, it, vi } from 'vitest';
import { all, byId, type El } from './helpers/html.ts';
import { render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { FamilyScreen } = await import('../src/FamilyScreen.tsx');
const { PeopleAndRolesScreen } = await import('../src/PeopleAndRolesScreen.tsx');
const { OpenInvitesScreen } = await import('../src/OpenInvitesScreen.tsx');
const { LeaveRequestsScreen } = await import('../src/LeaveRequestsScreen.tsx');
const { ActivityScreen } = await import('../src/ActivityScreen.tsx');
const { PersonSheet } = await import('../src/person/PersonSheet.tsx');
type Role = 'owner' | 'caregiver' | 'member' | 'viewer';

const noop = () => {};
const people = [
  { id: 'me', name: 'Asha', age: 40, isYou: true, hasSignIn: true },
  { id: 'p2', name: 'Ravi', age: 70, hasSignIn: false },
];
const family = (role: Role) => render(<FamilyScreen role={role} people={people} leaveRequests={1} onOpenPerson={noop} onApprove={noop} onAdd={noop} onInvite={noop} onRoles={noop} onRequests={noop} onLeave={noop} />);
const ACTIONS = /^family-(add|invite|roles|requests|leave|person-.+|approve-.+)$/;
const BUTTONS = ['family-add', 'family-leave'];
const ME = ['family-person-me', 'family-person-p2'];
// recorded from main 6905dba1 by rendering the same props (order on screen not compared: "Add a person" is pinned at the bottom)
const RECORDED: Record<Role, string[]> = {
  owner: [...ME, 'family-invite', 'family-roles', 'family-requests', 'family-add'],
  caregiver: [...ME, 'family-add', 'family-leave'],
  member: [...ME, 'family-leave'],
  viewer: [...ME, 'family-leave'],
};
const id = (e: El) => e.attrs['data-testid'] ?? '';
const actions = (html: string) => all(html, (e) => ACTIONS.test(id(e))).map(id);
const groups = (html: string) => all(html, (e) => id(e) === 'group');
const inGroup = (html: string, want: string) => groups(html).some((g) => all(g, (e) => id(e) === want).length === 1);
const chevrons = (html: string, want: string) => all(byId(html, want)!, (e) => id(e) === 'row-chevron').length;

describe('STORY-105 family screens (Android)', () => {
  it.each(Object.keys(RECORDED) as Role[])('STORY-105 AC3 %s sees the same actions as before', (role) => {
    expect(actions(family(role)).sort()).toEqual([...RECORDED[role]].sort());
  });
  it.each(Object.keys(RECORDED) as Role[])('STORY-105 AC2 %s: people are rows with their initials, the actions that open something rows with a chevron; "Add a person" and "Leave the family" stay buttons', (role) => {
    const html = family(role);
    for (const a of actions(html)) {
      const button = BUTTONS.includes(a);
      expect(inGroup(html, a), a).toBe(!button);
      expect(chevrons(html, a), a).toBe(button || a.startsWith('family-person-') ? 0 : 1);
    }
  });
  it('STORY-105 AC2 People and roles: the others and "Transfer" are rows with chevrons; the owner row, which opens nothing, has none', () => {
    const html = render(<PeopleAndRolesScreen members={[{ id: 'o', name: 'Asha', role: 'owner' }, { id: 'm', name: 'Ravi', role: 'member' }]} onOpen={noop} onTransfer={noop} />);
    for (const [row, n] of [['roles-owner-o', 0], ['roles-member-m', 1], ['roles-transfer', 1]] as const) {
      expect(inGroup(html, row), row).toBe(true);
      expect(chevrons(html, row), row).toBe(n);
    }
  });
  it('STORY-105 AC2 Open invites and Leave requests: each entry is in a group; with none, no empty group is drawn', () => {
    const invites = (list: { id: string; role: Role; forName: null; expiresOn: string; status: 'open' }[]) => render(<OpenInvitesScreen invites={list} onAddPerson={noop} />);
    const requests = (list: { id: string; name: string; requestedAt: string; goes: number; stays: number }[]) => render(<LeaveRequestsScreen requests={list} onApprove={noop} onConfirmApprove={noop} onCancelApprove={noop} onDecline={noop} />);
    expect(inGroup(invites([{ id: 'i', role: 'member', forName: null, expiresOn: '2027-01-02', status: 'open' }]), 'open-invite-i')).toBe(true);
    expect(inGroup(requests([{ id: 'r', name: 'Ravi', requestedAt: '2026-12-20T10:00:00Z', goes: 1, stays: 2 }]), 'leave-request-r')).toBe(true);
    expect(groups(invites([]))).toEqual([]);
    expect(groups(requests([]))).toEqual([]);
  });
  it('STORY-105 AC2 Activity: the entries are in a group; with none, no empty group is drawn', () => {
    const activity = (entries: { id: string; at: string; action: string; actor: { kind: 'system' } }[]) => render(<ActivityScreen entries={entries} onLoadMore={noop} onRetry={noop} />);
    expect(inGroup(activity([{ id: 'e', at: '2026-12-20T10:00:00Z', action: 'join', actor: { kind: 'system' } }]), 'activity-entry-e')).toBe(true);
    expect(groups(activity([]))).toEqual([]);
  });
  it('STORY-105 AC2 the person sheet: the people are rows of a group', () => {
    const html = render(<PersonSheet people={people} selectedId="me" onPick={noop} onClose={noop} />);
    for (const row of ['whose-row-me', 'whose-row-p2']) expect(inGroup(html, row), row).toBe(true);
  });
});
