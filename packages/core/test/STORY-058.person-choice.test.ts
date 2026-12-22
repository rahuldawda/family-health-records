// STORY-058 (S5-B4, core): the rules behind the "Whose reports?" sheet, as pure functions. Plan: docs/testing/s5/S5-B4.md (PC-1, 2, 6, 7, 9, 13, 15). Contract: docs/design/contracts/S5-B4.md.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/person-choice.ts
//   type Person = { id: string; name: string; age: number; isYou?: boolean; waiting?: boolean; withdrawn?: boolean }
//   type Stored = { person: string | null; reports: string | null; reportsEveryone: boolean }   // the two stored choices (contract: "Two stored choices")
//   choosablePeople(people) -> Person[]            // not waiting, not withdrawn (OPEN-2: listed, never chosen), own person first, input order kept for the rest
//   showPersonButton(people) -> boolean            // at least two choosable people (OPEN-5)
//   resolveChoice({ people, stored, tab, ownId }) -> { personId: string | null, everyone: boolean, gone: boolean }   // tab: 'home' | 'reports' | 'trends'; personId null only when everyone
//   applyPick(stored, pick) -> Stored              // pick: { kind: 'person', id } | { kind: 'everyone' }
//   goneDismissMs(screenReaderOn: boolean) -> number
import { describe, expect, it } from 'vitest';
import { applyPick, choosablePeople, goneDismissMs, resolveChoice, showPersonButton, type Stored } from '../src/person-choice.ts';

const P = {
  O: { id: 'p-o', name: 'Olive Owner', age: 51 },
  C: { id: 'p-c', name: 'Carol Caregiver', age: 46 },
  M: { id: 'p-m', name: 'Mina Member', age: 41, isYou: true },
  V: { id: 'p-v', name: 'Vik Viewer', age: 36 },
  X: { id: 'p-x', name: 'Xavier Xtra', age: 76 },
  Y: { id: 'p-y', name: 'Yara Yonder', age: 74, withdrawn: true },
  K: { id: 'p-k', name: 'Kiran Kid', age: 10, waiting: true },
  K2: { id: 'p-k2', name: 'Kavi Kid', age: 8 },
};
const visible = [P.O, P.C, P.M, P.V, P.X, P.K2];
const none: Stored = { person: null, reports: null, reportsEveryone: false };
const ids = (ps: Array<{ id: string }>) => ps.map((p) => p.id);

describe('STORY-058 who can be chosen', () => {
  it('STORY-058 the own person comes first and the rest keep the order the server gave', () => {
    expect(ids(choosablePeople(visible))).toEqual(['p-m', 'p-o', 'p-c', 'p-v', 'p-x', 'p-k2']);
  });
  it('STORY-058 a child waiting for approval and an adult whose consent is withdrawn are never choosable', () => {
    const list = choosablePeople([...visible, P.Y, P.K]);
    expect(ids(list)).not.toContain('p-y');
    expect(ids(list)).not.toContain('p-k');
    expect(list).toHaveLength(6);
  });
  it('STORY-058 the function does not change its input', () => {
    const input = [...visible, P.Y, P.K];
    const copy = JSON.stringify(input);
    choosablePeople(input);
    resolveChoice({ people: input, stored: { person: 'p-y', reports: 'p-k', reportsEveryone: false }, tab: 'home', ownId: 'p-m' });
    expect(JSON.stringify(input)).toBe(copy);
  });
});

describe('STORY-058 the person button is shown only when there is someone to choose', () => {
  it('STORY-058 one person: no button', () => expect(showPersonButton([P.M])).toBe(false));
  it('STORY-058 two people: the button is shown', () => expect(showPersonButton([P.M, P.O])).toBe(true));
  it('STORY-058 the owner with one adult and a waiting child sees two server rows but one choosable person: no button', () => {
    expect(showPersonButton([{ ...P.O, isYou: true }, P.K])).toBe(false);
  });
  it('STORY-058 the owner with one adult and a withdrawn adult: no button', () => {
    expect(showPersonButton([{ ...P.O, isYou: true }, P.Y])).toBe(false);
  });
});

describe('STORY-058 what a stored choice means on each tab', () => {
  const r = (stored: Stored, tab: 'home' | 'reports' | 'trends', people = visible) => resolveChoice({ people, stored, tab, ownId: 'p-m' });
  it('STORY-058 nothing stored: the own person on every tab, nothing "gone"', () => {
    for (const tab of ['home', 'reports', 'trends'] as const) expect(r(none, tab)).toEqual({ personId: 'p-m', everyone: false, gone: false });
  });
  it('STORY-058 a stored person who is in the list is the person on Home and Trends', () => {
    const s = { person: 'p-x', reports: 'p-x', reportsEveryone: false };
    expect(r(s, 'home')).toEqual({ personId: 'p-x', everyone: false, gone: false });
    expect(r(s, 'trends')).toEqual({ personId: 'p-x', everyone: false, gone: false });
    expect(r(s, 'reports')).toEqual({ personId: 'p-x', everyone: false, gone: false });
  });
  it('STORY-058 Everyone applies on Reports only; Trends and Home keep the last single person', () => {
    const s = { person: 'p-x', reports: null, reportsEveryone: true };
    expect(r(s, 'reports')).toEqual({ personId: null, everyone: true, gone: false });
    expect(r(s, 'trends')).toEqual({ personId: 'p-x', everyone: false, gone: false });
    expect(r(s, 'home')).toEqual({ personId: 'p-x', everyone: false, gone: false });
  });
});

describe('STORY-058 a chosen person who is no longer available', () => {
  const r = (stored: Stored, tab: 'home' | 'reports' | 'trends', people = visible) => resolveChoice({ people, stored, tab, ownId: 'p-m' });
  const gone = (id: string): Stored => ({ person: id, reports: id, reportsEveryone: false });
  it('STORY-058 an id that is not in the list falls back to the own person on every tab, Reports included, and says "gone"', () => {
    for (const tab of ['home', 'reports', 'trends'] as const) expect(r(gone('p-zzz'), tab)).toEqual({ personId: 'p-m', everyone: false, gone: true });
  });
  it('STORY-058 hidden, left, removed and non-existent look the same: one result for all of them (the app cannot tell which, and must not)', () => {
    const left = r(gone('p-left'), 'home');
    expect(r(gone('00000000-0000-0000-0000-000000000000'), 'home')).toEqual(left);
    expect(r(gone('p-from-another-family'), 'home')).toEqual(left);
  });
  it('STORY-058 a stored person who is listed but not choosable (waiting child, withdrawn adult) counts as gone', () => {
    const people = [...visible, P.Y, P.K];
    expect(r(gone('p-y'), 'home', people)).toEqual({ personId: 'p-m', everyone: false, gone: true });
    expect(r(gone('p-k'), 'trends', people)).toEqual({ personId: 'p-m', everyone: false, gone: true });
  });
  it('STORY-058 the result never has an empty person: personId is the own person, never null, unless Everyone is chosen', () => {
    expect(r(gone('p-zzz'), 'reports').personId).toBe('p-m');
  });
  it('STORY-058 a stored Everyone is not "gone" and stays on Reports', () => {
    expect(r({ person: null, reports: null, reportsEveryone: true }, 'reports')).toEqual({ personId: null, everyone: true, gone: false });
  });
  it('STORY-058 a stored Everyone is dropped silently when the family shrinks to one person: the own person, no message', () => {
    const only = [{ ...P.M }];
    expect(resolveChoice({ people: only, stored: { person: null, reports: null, reportsEveryone: true }, tab: 'reports', ownId: 'p-m' })).toEqual({ personId: 'p-m', everyone: false, gone: false });
  });
  it('STORY-058 the message is shown for the gone person on Home even when Reports points at a person who is still there', () => {
    expect(r({ person: 'p-gone', reports: 'p-x', reportsEveryone: false }, 'home').gone).toBe(true);
    expect(r({ person: 'p-gone', reports: 'p-x', reportsEveryone: false }, 'reports')).toEqual({ personId: 'p-x', everyone: false, gone: false });
  });
});

describe('STORY-058 one pick rule', () => {
  it('STORY-058 a single-person pick sets both stored choices to that person and turns Everyone off, from any tab', () => {
    const before: Stored = { person: 'p-o', reports: null, reportsEveryone: true };
    expect(applyPick(before, { kind: 'person', id: 'p-x' })).toEqual({ person: 'p-x', reports: 'p-x', reportsEveryone: false });
  });
  it('STORY-058 Everyone sets the Reports choice only and leaves the other person as it was', () => {
    const before: Stored = { person: 'p-x', reports: 'p-x', reportsEveryone: false };
    expect(applyPick(before, { kind: 'everyone' })).toEqual({ person: 'p-x', reports: null, reportsEveryone: true });
  });
  it('STORY-058 pick Ravi on Reports, then Home shows Ravi; pick Ravi on Trends, then Reports shows Ravi', () => {
    const people = [P.M, { id: 'p-ravi', name: 'Ravi Fixture', age: 30 }];
    const s = applyPick(none, { kind: 'person', id: 'p-ravi' });
    for (const tab of ['home', 'reports', 'trends'] as const) expect(resolveChoice({ people, stored: s, tab, ownId: 'p-m' }).personId).toBe('p-ravi');
  });
  it('STORY-058 Everyone on Reports, then a pick on Home: Reports follows the pick (Everyone is off)', () => {
    const s = applyPick(applyPick(none, { kind: 'everyone' }), { kind: 'person', id: 'p-x' });
    expect(resolveChoice({ people: visible, stored: s, tab: 'reports', ownId: 'p-m' })).toEqual({ personId: 'p-x', everyone: false, gone: false });
  });
  it('STORY-058 applyPick returns a new object and never changes the old one', () => {
    const before: Stored = { person: 'p-o', reports: 'p-o', reportsEveryone: false };
    const copy = JSON.stringify(before);
    const after = applyPick(before, { kind: 'person', id: 'p-x' });
    expect(JSON.stringify(before)).toBe(copy);
    expect(after).not.toBe(before);
  });
});

describe('STORY-058 the "person gone" message timing', () => {
  it('STORY-058 it hides after 8 seconds, and after 15 with a screen reader on', () => {
    expect(goneDismissMs(false)).toBe(8000);
    expect(goneDismissMs(true)).toBe(15000);
  });
});
