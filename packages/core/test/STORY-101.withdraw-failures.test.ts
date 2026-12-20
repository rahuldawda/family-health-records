// STORY-101 (core), design review B2 and M2: who may undo, and why a withdraw or undo was refused, in the words the screens show.
import { describe, expect, it } from 'vitest';
import { isDenied, personPage, undoFailureReason, type FamilyPersonView, type FamilyView } from '../src/index.ts';

describe('STORY-101 M2 refusals', () => {
  it('STORY-101 M2 403, 404, forbidden and not_found are "not allowed"', () => {
    for (const r of [{ status: 403, code: 'x' }, { status: 404, code: 'x' }, { status: 400, code: 'forbidden' }, { status: 400, code: 'not_found' }]) expect(isDenied(r)).toBe(true);
    expect(isDenied({ status: 500, code: 'server' })).toBe(false);
    expect(isDenied({ status: 0, code: 'offline' })).toBe(false);
  });
  it('STORY-101 M2 undo_expired, forbidden and not_withdrawn each have a state; anything else is the generic failure', () => {
    expect(undoFailureReason({ status: 409, code: 'undo_expired' })).toBe('expired');
    expect(undoFailureReason({ status: 403, code: 'forbidden' })).toBe('not_allowed');
    expect(undoFailureReason({ status: 409, code: 'not_withdrawn' })).toBe('already');
    expect(undoFailureReason({ status: 500, code: 'server' })).toBeNull();
    expect(undoFailureReason({ status: 0, code: 'offline' })).toBeNull();
  });
});

describe('STORY-101 B2 mayUndo', () => {
  const person = (createdByYou: boolean) => ({ id: 'p', hasSignIn: false, waiting: false, createdByYou }) as unknown as FamilyPersonView;
  const fam = (role: string) => ({ role }) as unknown as FamilyView;
  it('STORY-101 B2 only the owner and the creator may undo', () => {
    expect(personPage(fam('owner'), person(false), new Set(), undefined).mayUndo).toBe(true);
    expect(personPage(fam('caregiver'), person(true), new Set(), undefined).mayUndo).toBe(true);
    expect(personPage(fam('caregiver'), person(false), new Set(), undefined).mayUndo).toBe(false);
  });
});
