// STORY-105 AC2, AC3 (web): the Family list and the actions that were outlined buttons become grouped rows with chevrons. "Add a person" (primary)
// and "Leave the family" (text) are not list rows and stay buttons, as "Sign out" does (AC1). Each role sees exactly what it saw on main 6905dba1.
import { describe, expect, it } from 'vitest';
import { FamilyScreen, type FamilyRole } from '../src/FamilyScreen.tsx';
import { PeopleAndRolesScreen } from '../src/PeopleAndRolesScreen.tsx';
import { all, byId, idsOf } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

const noop = () => {};
const people = [
  { id: 'me', name: 'Asha', age: 40, isYou: true, hasSignIn: true },
  { id: 'p2', name: 'Ravi', age: 70, hasSignIn: false },
];
const family = (role: FamilyRole) => render(<FamilyScreen role={role} people={people} leaveRequests={1} onOpenPerson={noop} onApprove={noop} onAdd={noop} onInvite={noop} onRoles={noop} onRequests={noop} onLeave={noop} />);
const ACTIONS = /^family-(add|invite|roles|requests|leave|person-.+|approve-.+)$/;
// recorded from main 6905dba1 by rendering the same props
const ME = ['family-person-me', 'family-person-p2'];
const RECORDED: Record<FamilyRole, string[]> = {
  owner: [...ME, 'family-invite', 'family-roles', 'family-requests', 'family-add'],
  caregiver: [...ME, 'family-add', 'family-leave'],
  member: [...ME, 'family-leave'],
  viewer: [...ME, 'family-leave'],
};
const BUTTONS: Record<string, string> = { 'family-add': 'btn-primary', 'family-leave': 'btn-text' };
const classes = (e: { attrs: Record<string, string> }) => (e.attrs['class'] ?? '').split(' ');
const inGroup = (html: string, id: string) => all(html, (e) => classes(e).includes('rows')).some((g) => all(g, (e) => e.attrs['data-testid'] === id).length === 1);

describe('STORY-105 family screens', () => {
  it.each(Object.keys(RECORDED) as FamilyRole[])('STORY-105 AC3 %s sees the same actions as before', (role) => {
    expect(idsOf(family(role)).filter((id) => ACTIONS.test(id))).toEqual(RECORDED[role]);
  });
  it.each(Object.keys(RECORDED) as FamilyRole[])('STORY-105 AC2 %s: the rows are in a group and end in a chevron; "Add a person" and "Leave the family" stay buttons', (role) => {
    const html = family(role);
    const ids = idsOf(html).filter((id) => ACTIONS.test(id));
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const button = BUTTONS[id];
      if (button) {
        expect(inGroup(html, id), `${id} is not a row`).toBe(false);
        expect(classes(byId(html, id)!), id).toContain(button);
        continue;
      }
      expect(inGroup(html, id), `${id} is in a group`).toBe(true);
      expect(classes(byId(html, id)!), id).not.toContain('btn-outlined');
      expect(all(byId(html, id)!, (e) => classes(e).includes('row-chevron')), `${id} chevron`).toHaveLength(1);
    }
  });
  it('STORY-105 AC2 People and roles: members and "Transfer" are rows with chevrons; the owner row, which opens nothing, has none', () => {
    const html = render(<PeopleAndRolesScreen members={[{ id: 'o', name: 'Asha', role: 'owner' }, { id: 'm', name: 'Ravi', role: 'member' }] as never} onOpen={noop} onTransfer={noop} />);
    for (const id of ['roles-member-m', 'roles-transfer']) {
      expect(inGroup(html, id), id).toBe(true);
      expect(all(byId(html, id)!, (e) => classes(e).includes('row-chevron')), id).toHaveLength(1);
    }
    expect(all(byId(html, 'roles-owner-o')!, (e) => classes(e).includes('row-chevron'))).toHaveLength(0);
  });
});
