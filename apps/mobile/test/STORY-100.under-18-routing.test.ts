// STORY-100 AC9 regression: the under-18 refusal must stay on screen after the local sign-in is cleared; only OK goes to sign-in.
// (Android run 50607817402: the sign-out event sent "aboutYou", now a secure screen, to sign-in before the refusal was drawn.)
import { describe, expect, it } from 'vitest';
import { screenAfterSignedOut } from '../src/auth-route.ts';
import { SECURE_SCREENS, type ScreenName } from '../src/secure-screens.ts';

describe('STORY-100 AC9 where a sign-out leads', () => {
  it('STORY-100 AC9 while the refusal is shown, signing out leaves the About you screen in place', () => {
    expect(screenAfterSignedOut('aboutYou', true)).toBe('aboutYou');
  });
  it('STORY-100 AC9 without a refusal, every secure screen goes to sign-in (the slice 2 rule is unchanged)', () => {
    for (const s of SECURE_SCREENS) expect(screenAfterSignedOut(s, false), s).toBe('signin');
  });
  it('STORY-100 AC9 the refusal flag protects only the About you screen, and public screens stay where they are', () => {
    expect(screenAfterSignedOut('family', true)).toBe('signin');
    for (const s of ['signin', 'invite', 'consent', 'inviteOnly'] as ScreenName[]) expect(screenAfterSignedOut(s, true), s).toBe(s);
  });
});
