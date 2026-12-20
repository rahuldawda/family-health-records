// STORY-072 (Android): CM-1 is shown on the gate screen only while the About-you check has not failed (design review B3; STORY-100 FS-1 is never skipped).
import { describe, expect, it } from 'vitest';
import { showLookSetup } from '../src/lookFlow.ts';

describe('STORY-072 CM-1 and the About-you gate', () => {
  it('STORY-072 AC1 CM-1 shows on the gate screen when the look is still to be chosen', () => {
    expect(showLookSetup('gate', true, false)).toBe(true);
  });
  it('STORY-072 AC1 B3 a failed About-you check wins over CM-1', () => {
    expect(showLookSetup('gate', true, true)).toBe(false);
  });
  it('STORY-072 AC1 B3 CM-1 never shows off the gate screen or once the setup flag is cleared', () => {
    expect(showLookSetup('home', true, false)).toBe(false);
    expect(showLookSetup('gate', false, false)).toBe(false);
  });
});
