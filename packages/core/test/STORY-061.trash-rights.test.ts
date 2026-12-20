// STORY-060 and STORY-061 as the apps use them (slice 4, PR S4-8): who sees "Move to Trash" and "Restore", which of the two ways the move happens (undo or one confirm; OD-011), and
// "Deleted permanently in N days". The database is the authority (STORY-060_rls_trash, STORY-061_rls_restore); this module only decides what to show, and its table is the same table.
// Specs: docs/design/mobile/documents-filters-search.md (DF-3 "Move to Trash", D11, OD-011), docs/design/mobile/secondary-screens.md (SC-1, placement), docs/design/NAVIGATION.md (matrix).
// Not tested here, because no screen has a spec yet: the Trash screen (SC-1) and the buttons on the document screen. See docs/testing/s4/S4-8.md "What waits".
// Module under test: packages/core/src/trash.ts.
import { describe, expect, it } from 'vitest';
import { canMoveToTrash, canRestore, daysLeftInTrash, trashAction, type TrashRole } from '../src/trash.ts';

const ROLES: TrashRole[] = ['owner', 'caregiver', 'member', 'viewer'];

describe('STORY-060 who can move a report to the trash (cells 9-16)', () => {
  it.each([
    ['owner', true, true], ['owner', false, true],
    ['caregiver', true, true], ['caregiver', false, true],
    ['member', true, true], ['member', false, false],
    ['viewer', true, false], ['viewer', false, false],
  ] as [TrashRole, boolean, boolean][])('STORY-060 %s, on the own profile = %s -> %s', (role, own, want) => {
    expect(canMoveToTrash(role, own)).toBe(want);
  });
});

describe('STORY-061 who can restore a report (cells 1-11)', () => {
  it.each([
    ['owner', true, true], ['owner', false, true],
    ['caregiver', true, true], ['caregiver', false, false],
    ['member', true, true], ['member', false, false],
    ['viewer', true, false], ['viewer', false, false],
  ] as [TrashRole, boolean, boolean][])('STORY-061 %s, uploaded it = %s -> %s', (role, uploaded, want) => {
    expect(canRestore(role, uploaded)).toBe(want);
  });

  it('STORY-061 cell 11 a viewer who once uploaded the report (demoted caregiver) cannot restore it', () => {
    expect(canRestore('viewer', true)).toBe(false);
  });
});

describe('STORY-060 / OD-011 undo, or one confirm when the person cannot undo it themselves', () => {
  it.each([
    ['owner', false, false, 'undo'], ['owner', true, true, 'undo'], ['owner', false, true, 'undo'],
    ['caregiver', false, true, 'undo'],
    ['caregiver', false, false, 'confirm'],
    ['member', true, true, 'undo'],
    ['member', true, false, 'confirm'],
    ['member', false, true, 'none'], ['member', false, false, 'none'],
    ['viewer', true, true, 'none'], ['viewer', false, false, 'none'],
  ] as [TrashRole, boolean, boolean, string][])('STORY-060 %s, own profile %s, uploaded it %s -> %s', (role, own, uploaded, want) => {
    expect(trashAction(role, own, uploaded)).toBe(want);
  });

  it('STORY-060 the answer follows the two rights: "none" exactly when the move is not allowed, "confirm" exactly when the move is allowed and the restore is not', () => {
    for (const role of ROLES) for (const own of [true, false]) for (const up of [true, false]) {
      const move = canMoveToTrash(role, own);
      const back = canRestore(role, up);
      expect(trashAction(role, own, up), `${role} own=${own} uploaded=${up}`).toBe(!move ? 'none' : back ? 'undo' : 'confirm');
    }
  });
});

describe('STORY-081 / SC-1 "Deleted permanently in N days" is 30 minus the whole days in the trash', () => {
  const at = '2026-12-01T10:00:00.000Z';
  const later = (ms: number) => new Date(Date.parse(at) + ms);
  const H = 3_600_000;
  it.each([
    [0, 30], [23 * H, 30], [24 * H, 29], [8 * 24 * H + 5 * H, 22], [29 * 24 * H, 1], [29 * 24 * H + 23.9 * H, 1], [30 * 24 * H, 0], [31 * 24 * H, 0], [400 * 24 * H, 0],
  ])('STORY-081 %i ms in the trash -> %i days left', (ms, want) => {
    expect(daysLeftInTrash(at, later(ms))).toBe(want);
  });

  it('STORY-081 a clock a little behind the server (deleted "in the future") shows 30, never more', () => {
    expect(daysLeftInTrash(at, later(-5 * H))).toBe(30);
    expect(daysLeftInTrash(at, later(-40 * 24 * H))).toBe(30);
  });

  it('STORY-081 the day count agrees with the purge: 0 days left is exactly when the database purges (30 days)', () => {
    expect(daysLeftInTrash(at, later(30 * 24 * H - 60_000))).toBe(1);
    expect(daysLeftInTrash(at, later(30 * 24 * H))).toBe(0);
  });

  it('STORY-081 time zones and daylight saving do not move the count: it counts elapsed 24-hour days, from an ISO instant', () => {
    expect(daysLeftInTrash('2026-12-01T23:30:00+05:30', new Date('2026-12-10T18:00:00Z'))).toBe(daysLeftInTrash('2026-12-01T18:00:00Z', new Date('2026-12-10T18:00:00Z')));
    expect(daysLeftInTrash('2026-03-28T12:00:00Z', new Date('2026-03-30T12:00:00Z'))).toBe(28);
  });

  it('STORY-081 a deleted_at that is not a date is refused loudly, not shown as a number', () => {
    expect(() => daysLeftInTrash('not a date', new Date())).toThrow();
    expect(() => daysLeftInTrash('', new Date())).toThrow();
  });
});
