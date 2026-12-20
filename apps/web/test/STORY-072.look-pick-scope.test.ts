// STORY-072 (web): an unsaved pick on CM-1 never outlives its sign-in or its visit to Settings (design review B1, B2).
import { describe, expect, it } from 'vitest';
import { reconcilePick, type LookPick } from '../src/useLookPick.ts';

describe('STORY-072 the unsaved look pick', () => {
  const a = {};
  const b = {};
  const picked: LookPick = { owner: a, visit: false, mode: 'calm' };

  it('STORY-072 AC1 the same sign-in keeps its pick', () => {
    expect(reconcilePick(picked, a, false)).toBe(picked);
  });

  it('STORY-072 AC1 B1 a new controller (sign-out, then the next person) starts with nothing picked', () => {
    expect(reconcilePick(picked, b, false).mode).toBeNull();
  });

  it('STORY-072 AC5 B2 leaving the Settings look page drops the pick, and coming back does not bring it back', () => {
    const inside: LookPick = { owner: a, visit: true, mode: 'standard' };
    const left = reconcilePick(inside, a, false);
    expect(left.mode).toBeNull();
    expect(reconcilePick(left, a, true).mode).toBeNull();
  });

  it('STORY-072 AC5 B2 entering the Settings look page starts with nothing picked', () => {
    expect(reconcilePick(picked, a, true).mode).toBeNull();
  });
});
