// STORY-078 AC6, AC7 (design-manager B2): the reason shown when turning the lock off did not work. Written by react-developer; the
// protected STORY-078.lock-settings.test.ts pins decideLockToggle itself and is untouched.
import { describe, expect, it } from 'vitest';
import { decideLockToggleWithReason } from '../src/lock-settings.ts';

const run = (r: 'success' | 'cancelled' | 'failed' | 'unavailable') =>
  decideLockToggleWithReason({ current: true, wantOn: false, deviceHasScreenLock: true, authenticate: async () => r });

describe('STORY-078 why turning the lock off did not happen', () => {
  it('STORY-078 AC7 success turns it off with no explanation', async () => { expect(await run('success')).toEqual({ enabled: false, explain: null }); });
  it('STORY-078 AC7 a cancel is silent and the lock stays on', async () => { expect(await run('cancelled')).toEqual({ enabled: true, explain: null }); });
  it('STORY-078 AC6 an unavailable check says the phone needs a screen lock', async () => { expect(await run('unavailable')).toEqual({ enabled: true, explain: 'needs_screen_lock' }); });
  it('STORY-078 AC7 a failed check says it could not be confirmed', async () => { expect(await run('failed')).toEqual({ enabled: true, explain: 'not_confirmed' }); });
  it('STORY-078 AC6 turning on with no screen lock still explains and never asks', async () => {
    expect(await decideLockToggleWithReason({ current: false, wantOn: true, deviceHasScreenLock: false, authenticate: async () => 'success' })).toEqual({ enabled: false, explain: 'needs_screen_lock' });
  });
});
