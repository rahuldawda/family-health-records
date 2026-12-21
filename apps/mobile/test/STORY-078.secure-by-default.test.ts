// STORY-078 AC5 (security review L-86-2): "secure" is decided by the closed list of screens that are not, so a name added to the type and to no other list is still secure.
import { describe, expect, it, vi } from 'vitest';
import { createScreenSecurity, isSecureScreen, type ScreenName } from '../src/secure-screens.ts';

describe('STORY-078 AC5 secure by default', () => {
  it('STORY-078 AC5 a name that is on no list is secure, and takes the secure window', async () => {
    const fresh = 'aNewScreenOfTheFuture' as ScreenName;
    expect(isSecureScreen(fresh)).toBe(true);
    const win = { enter: vi.fn(async () => true), leave: vi.fn(async () => {}) };
    expect(await createScreenSecurity(win as never).show(fresh)).toBe(true);
    expect(win.enter).toHaveBeenCalledTimes(1);
  });
  it('STORY-078 AC5 the nine screens before an account exists and the public policy are the only ones that are not', () => {
    for (const n of ['boot', 'signin', 'inviteOnly', 'useInvite', 'policy', 'invite', 'problem', 'consent', 'joining'] as const) expect(isSecureScreen(n), n).toBe(false);
    expect(isSecureScreen('home')).toBe(true);
  });
});
