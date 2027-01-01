// STORY-110, STORY-091: the consent screen says how many people of the family can sign in only when the app knows it. Before, a failed read said "0 people", and a person whose agreement was
// withdrawn, who reads only their own row, was told "1 person".
import { describe, expect, it } from 'vitest';
import { knownMemberCount } from '../src/index.ts';

const family = (n: number) => ({ ok: true as const, memberships: Array.from({ length: n }, () => ({})) });

describe('STORY-110 the number of people on the family consent screen', () => {
  it('STORY-110 the rows are counted while the family can see the person', () => {
    expect(knownMemberCount(family(3), { familyCanSee: true })).toBe(3);
  });
  it('STORY-110 a failed or missing read is "not known" (0)', () => {
    expect(knownMemberCount({ ok: false }, { familyCanSee: true })).toBe(0);
    expect(knownMemberCount(null, { familyCanSee: true })).toBe(0);
  });
  it('STORY-110 a person whose agreement does not stand sees only their own row: "not known"', () => {
    expect(knownMemberCount(family(1), { familyCanSee: false })).toBe(0);
  });
});
