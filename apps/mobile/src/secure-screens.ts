// Which screens draw records or the lock, and so need FLAG_SECURE (STORY-078 AC5, OD-020, SR-16). The window flag is reference counted in
// secure-window.ts; this keeps one entry per secure screen and leaves when the last secure screen goes. Screens before an account exists
// (sign-in, invite, consent) and the public policy are not secure.
import type { SecureWindow } from './secure-window.ts';

export type ScreenName =
  | 'boot' | 'signin' | 'inviteOnly' | 'useInvite' | 'policy' | 'invite' | 'problem' | 'consent' | 'joining'
  | 'home' | 'settings' | 'settingsPrivacy' | 'lock' | 'gate' | 'aboutYou' | 'more' | 'family' | 'activity' | 'removed';

export const SECURE_SCREENS: ReadonlySet<ScreenName> = new Set<ScreenName>(['home', 'settings', 'settingsPrivacy', 'lock', 'gate', 'aboutYou', 'more', 'family', 'activity']);

/** Call show() on every screen change. Returns false when a secure screen could not get a secure window: it must then not draw records. */
export function createScreenSecurity(win: SecureWindow) {
  let inside = false;
  return {
    async show(screen: ScreenName): Promise<boolean> {
      const wants = SECURE_SCREENS.has(screen);
      if (wants && !inside) {
        if (!(await win.enter())) return false;
        inside = true;
      } else if (!wants && inside) {
        inside = false;
        await win.leave();
      }
      return true;
    },
  };
}
