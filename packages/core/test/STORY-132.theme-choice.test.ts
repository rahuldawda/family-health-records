// STORY-132 AC4: the choice of colour. Synthetic values only.
import { describe, expect, it } from 'vitest';
import { PALETTE_CHOICES, parseAppearance, storedAppearance } from '../src/index.ts';

describe('STORY-132 AC4 the stored colour', () => {
  it.each(PALETTE_CHOICES)('STORY-132 AC4 %s is saved and read back', (palette) => expect(parseAppearance(storedAppearance({ palette, mode: 'dark' }))).toEqual({ palette, mode: 'dark' }));
  it.each(['cool', 'warm'])('STORY-132 AC4 someone who had %s gets green and keeps light or dark', (old) => expect(parseAppearance(JSON.stringify({ palette: old, mode: 'light' }))).toEqual({ palette: 'green', mode: 'light' }));
  it('STORY-132 AC4 nothing stored is green', () => expect(parseAppearance(null)).toEqual({ palette: 'green', mode: 'system' }));
});
