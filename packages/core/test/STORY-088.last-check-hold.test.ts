// STORY-088 edge, Calm Mode (design review of S4-10): "Yes, delete" sits where "Delete my account" was, so a press within the first second is a shaky double tap, not an answer.
import { describe, expect, it } from 'vitest';
import { LAST_CHECK_HOLD_MS, pressAllowed } from '../src/account-deletion.ts';

describe('STORY-088 the last check ignores a double tap', () => {
  it('STORY-088 a press within 1000 ms of the check appearing does nothing; a later press counts', () => {
    expect(LAST_CHECK_HOLD_MS).toBe(1000);
    expect(pressAllowed(5000, 5000)).toBe(false);
    expect(pressAllowed(5000, 5999)).toBe(false);
    expect(pressAllowed(5000, 6000)).toBe(true);
    expect(pressAllowed(5000, 9000)).toBe(true);
  });
});
