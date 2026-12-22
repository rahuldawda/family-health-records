// STORY-011 AC-4 (S5-A8) and security 2.1, 2.6: the name on the report is matched to ONE of the people the user may add reports for, on the device. A wrong or an ambiguous match gives no suggestion (a report filed
// to the wrong person is the cost of a wrong yes). Contract (the builders' signatures, packages/core/src/extraction/metadata.ts):
//   `matchPerson(reportName: string, profiles: { id: string; name: string }[], allowedIds?: string[]) => { profileId: string | null; unique: boolean }`
//   `allowedIds`, when given, filters the profiles BEFORE matching (the caller lists who the user may add for: a child still waiting for the owner is not in it, a member's list is their own id only).
//   `profileId` is set only when exactly one allowed person matches; `unique` is true exactly then. The answer holds no name.
import { describe, expect, it } from 'vitest';
import { matchPerson } from '../src/extraction/metadata.ts';

const P = (id: string, name: string) => ({ id, name });
const PEOPLE = [P('p-parent', 'Fixture Parent'), P('p-child', 'Fixture Child'), P('p-ravi', 'Ravi Fixture')];

describe('STORY-011 AC-4 the name on the report is matched to an allowed person', () => {
  it('STORY-011 AC-4 "Mr. FIXTURE PARENT" matches Fixture Parent', () => {
    expect(matchPerson('Mr. FIXTURE PARENT', PEOPLE)).toEqual({ profileId: 'p-parent', unique: true });
  });

  it.each([['Mr'], ['Mr.'], ['Mrs'], ['Mrs.'], ['Ms'], ['Ms.'], ['Dr'], ['Dr.'], ['Shri'], ['Smt'], ['Smt.'], ['MR.'], ['dr']])('STORY-011 AC-4 the title "%s" is ignored', (title) => {
    expect(matchPerson(`${title} Fixture Parent`, PEOPLE).profileId).toBe('p-parent');
  });

  it('STORY-011 AC-4 case and spacing are ignored: "  fixture   PARENT  ", "FIXTURE PARENT", a tab or a non-breaking space between the words', () => {
    for (const n of ['  fixture   PARENT  ', 'FIXTURE PARENT', 'fixture\tparent', 'Fixture\u00a0Parent', 'Fixture Parent\n']) expect(matchPerson(n, PEOPLE).profileId, JSON.stringify(n)).toBe('p-parent');
  });

  it('STORY-011 AC-4 the same letters written composed or decomposed (NFC and NFD) are the same name', () => {
    const people = [P('p-r', 'Ren\u00e9e Fixture')];
    expect(matchPerson('Rene\u0301e Fixture', people).profileId).toBe('p-r');
    expect(matchPerson('Ren\u00e9e Fixture', people).profileId).toBe('p-r');
  });

  it('STORY-011 AC-4 no profile matches: no person, not unique', () => {
    expect(matchPerson('Someone Else', PEOPLE)).toEqual({ profileId: null, unique: false });
  });

  it('STORY-011 AC-4 a part of a name is not a match: first name only, surname only, a longer name that contains one', () => {
    for (const n of ['Fixture', 'Parent', 'Fixture Parent Senior Junior', 'Parent Fixture Extra']) expect(matchPerson(n, PEOPLE).profileId, n).toBeNull();
  });

  it('STORY-011 AC-4 two people of one family with one shared word are told apart: "Fixture Child" is the child and not the parent', () => {
    expect(matchPerson('Fixture Child', PEOPLE).profileId).toBe('p-child');
    expect(matchPerson('Mrs. Fixture Parent', PEOPLE).profileId).toBe('p-parent');
  });

  it('STORY-011 AC-4 an empty name, whitespace, a title alone, or no people give no person', () => {
    for (const n of ['', '   ', 'Mr.', 'Dr']) expect(matchPerson(n, PEOPLE), JSON.stringify(n)).toEqual({ profileId: null, unique: false });
    expect(matchPerson('Fixture Parent', [])).toEqual({ profileId: null, unique: false });
  });

  it('STORY-011 AC-4 input that is not text, or a list that is not a list, gives no person and does not throw', () => {
    for (const bad of [null, undefined, 5, {}] as unknown[]) expect(() => matchPerson(bad as never, PEOPLE)).not.toThrow();
    expect(matchPerson(null as never, PEOPLE)).toEqual({ profileId: null, unique: false });
    expect(() => matchPerson('Fixture Parent', null as never)).not.toThrow();
    expect(matchPerson('Fixture Parent', null as never)).toEqual({ profileId: null, unique: false });
  });
});

describe('STORY-011 AC-4 (OPEN-8) two allowed people could match: no suggestion, not the first', () => {
  it('STORY-011 AC-4 a parent and a child with the same name: no person, not unique (the banner is then not shown)', () => {
    const twins = [P('p-1', 'Asha Fixture'), P('p-2', 'asha  FIXTURE')];
    expect(matchPerson('Asha Fixture', twins)).toEqual({ profileId: null, unique: false });
    expect(matchPerson('Asha Fixture', [...twins].reverse())).toEqual({ profileId: null, unique: false });
  });
  it('STORY-011 AC-4 the same person listed once matches; a third, different person does not make the match ambiguous', () => {
    expect(matchPerson('Asha Fixture', [P('p-1', 'Asha Fixture'), P('p-3', 'Ravi Fixture')])).toEqual({ profileId: 'p-1', unique: true });
  });
});

describe('STORY-011 AC-4 only the people the user may add for are compared (security 2.6: the pool is filtered before matching)', () => {
  it('STORY-011 AC-4 a name that matches a person outside the allowed ids (a child still waiting for the owner) is not suggested', () => {
    const people = [P('p-me', 'Olive Owner'), P('p-kid', 'Kiran Kid')];
    expect(matchPerson('Kiran Kid', people, ['p-me'])).toEqual({ profileId: null, unique: false });
    expect(matchPerson('Olive Owner', people, ['p-me'])).toEqual({ profileId: 'p-me', unique: true });
  });

  it('STORY-011 AC-4 a member is compared with their own profile only: the report naming another person gives no suggestion', () => {
    const people = [P('p-me', 'Bhanu Brother'), ...PEOPLE];
    expect(matchPerson('Fixture Parent', people, ['p-me'])).toEqual({ profileId: null, unique: false });
    expect(matchPerson('Bhanu Brother', people, ['p-me'])).toEqual({ profileId: 'p-me', unique: true });
  });

  it('STORY-011 AC-4 the filter runs first: a hidden person who shares the name with an allowed one does not make the match ambiguous, and one who would have won is not returned', () => {
    expect(matchPerson('Kiran Kid', [P('p-kid-w', 'Kiran Kid'), P('p-kid', 'Kiran Kid')], ['p-kid'])).toEqual({ profileId: 'p-kid', unique: true });
    expect(matchPerson('Kiran Kid', [P('p-a', 'Kiran Kid'), P('p-b', 'Kiran Kid')], ['p-b'])).toEqual({ profileId: 'p-b', unique: true });
    expect(matchPerson('Kiran Kid', [P('p-a', 'Kiran Kid'), P('p-b', 'Kiran Kid')], ['p-b']).profileId).not.toBe('p-a');
  });

  it('STORY-011 AC-4 the unfiltered list with the allowed ids gives the same answer as the filtered list, for every name in it', () => {
    const all = [P('p-me', 'Bhanu Brother'), P('p-x', 'Fixture Parent'), P('p-w', 'Kiran Kid'), P('p-y', 'Ravi Fixture')];
    const filtered = all.filter((x) => x.id === 'p-me');
    for (const name of ['Bhanu Brother', 'Fixture Parent', 'Kiran Kid', 'Ravi Fixture']) expect(matchPerson(name, all, ['p-me']), name).toEqual(matchPerson(name, filtered));
  });

  it('STORY-011 AC-4 an empty list of allowed ids means nobody is allowed: no suggestion; leaving the argument out compares everyone given', () => {
    expect(matchPerson('Fixture Parent', PEOPLE, [])).toEqual({ profileId: null, unique: false });
    expect(matchPerson('Fixture Parent', PEOPLE).profileId).toBe('p-parent');
  });

  it('STORY-011 AC-4 an allowed id that is not among the profiles changes nothing', () => {
    expect(matchPerson('Fixture Parent', PEOPLE, ['p-parent', 'p-unknown'])).toEqual({ profileId: 'p-parent', unique: true });
  });
});

describe('STORY-011 AC-4 the answer holds an id and a flag, no name (security 2.1)', () => {
  it('STORY-011 AC-4 the answer\'s keys are profileId and unique only, for a match, a miss and an ambiguity', () => {
    for (const r of [matchPerson('Fixture Parent', PEOPLE), matchPerson('Nobody', PEOPLE), matchPerson('Asha Fixture', [P('1', 'Asha Fixture'), P('2', 'Asha Fixture')])]) {
      expect(Object.keys(r).sort()).toEqual(['profileId', 'unique']);
      expect(JSON.stringify(r)).not.toMatch(/Fixture|Parent|Asha/);
    }
  });
});
