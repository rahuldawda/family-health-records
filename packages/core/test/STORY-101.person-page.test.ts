// STORY-101 AC9, AC10: who is offered "Withdraw consent" and "Undo withdrawal" on the person page.
import { describe, expect, it } from 'vitest';
import { buildFamily, personPage } from '../src/index.ts';

const memberships = [
  { account_id: 'a-o', group_id: 'g', role: 'owner' as const, own_profile_id: 'p-o' },
  { account_id: 'a-c', group_id: 'g', role: 'caregiver' as const, own_profile_id: 'p-c' },
  { account_id: 'a-m', group_id: 'g', role: 'member' as const, own_profile_id: 'p-m' },
];
const profiles = [
  { id: 'p-o', full_name: 'Olive Owner', date_of_birth: '1975-01-02', account_id: 'a-o', managed_by: null, approved_at: null },
  { id: 'p-c', full_name: 'Carol Caregiver', date_of_birth: '1980-03-04', account_id: 'a-c', managed_by: null, approved_at: null },
  { id: 'p-m', full_name: 'Mina Member', date_of_birth: '1982-03-04', account_id: 'a-m', managed_by: null, approved_at: null },
  { id: 'p-x', full_name: 'Xavier Xtra', date_of_birth: '1950-12-20', account_id: null, managed_by: 'a-c', approved_at: null },
  { id: 'p-k', full_name: 'Kiran Kid', date_of_birth: '2016-06-01', account_id: null, managed_by: 'a-c', approved_at: null },
  { id: 'p-k2', full_name: 'Kavi Kid', date_of_birth: '2018-06-01', account_id: null, managed_by: 'a-o', approved_at: '2026-12-01T00:00:00Z' },
];
const view = (me: string) => buildFamily({ memberships, profiles }, me, '2026-12-20')!;
const person = (me: string, id: string) => view(me).people.find((p) => p.id === id)!;
const page = (me: string, id: string, recorded: string[] = [], w?: { canUndo: boolean }) => personPage(view(me), person(me, id), new Set(recorded), w);

describe('STORY-101 AC9 who may withdraw', () => {
  it('STORY-101 AC9 the owner and a caregiver may, on a managed adult and on an approved child', () => {
    for (const me of ['a-o', 'a-c']) for (const id of ['p-x', 'p-k2']) expect(page(me, id).canWithdraw, `${me} ${id}`).toBe(true);
  });
  it('STORY-101 AC9 a member may only for what they recorded, and never otherwise', () => {
    expect(page('a-m', 'p-x').canWithdraw).toBe(false);
    expect(page('a-m', 'p-x', ['p-x']).canWithdraw).toBe(true);
  });
  it('STORY-101 AC9 never for a person with a login, and never for a child still waiting (the owner declines that one)', () => {
    expect(page('a-o', 'p-c').canWithdraw).toBe(false);
    expect(page('a-o', 'p-k').canWithdraw).toBe(false);
  });
});

describe('STORY-101 AC10 who may undo', () => {
  it('STORY-101 AC10 the owner and the creator may undo while the server says there is time; a caregiver who did not create it may not', () => {
    expect(page('a-o', 'p-x', [], { canUndo: true }).canUndo).toBe(true);
    expect(page('a-c', 'p-x', [], { canUndo: true }).canUndo).toBe(true);
    expect(page('a-c', 'p-k2', [], { canUndo: true }).canUndo).toBe(false);
  });
  it('STORY-101 AC9 once withdrawn the Withdraw row goes; with no time left the late line shows and there is no Undo', () => {
    const late = page('a-o', 'p-x', [], { canUndo: false });
    expect(late).toMatchObject({ withdrawn: true, canWithdraw: false, canUndo: false, late: true });
    expect(page('a-o', 'p-x', [], { canUndo: true }).late).toBe(false);
  });
});
