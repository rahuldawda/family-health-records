import { describe, expect, it } from 'vitest';
import { keyboardOverlap } from '../src/keyboard-overlap.ts';

describe('STORY-014 AC-2 what the keyboard covers, as the native measure reports it', () => {
  it('STORY-014 AC-2 takes a positive number of dp', () => { expect(keyboardOverlap({ height: 291.5 })).toBe(291.5); });
  it.each([[{ height: 0 }], [{ height: -4 }], [{ height: Number.NaN }], [{ height: Infinity }], [{ height: '300' }], [{}], [null], [undefined]])('STORY-014 AC-2 %j is nothing covered', (e) => { expect(keyboardOverlap(e)).toBe(0); });
});
