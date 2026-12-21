// Which screens draw records or the lock, and so need FLAG_SECURE (STORY-078 AC5, OD-020, SR-16). The window flag is reference counted in
// secure-window.ts; this keeps one entry per secure screen and leaves when the last secure screen goes. Screens before an account exists
// (sign-in, invite, consent) and the public policy are not secure.
import type { SecureWindow } from './secure-window.ts';

export type ScreenName =
  // before an account exists, and the public policy: the only screens that are not secure (a closed list, and a new screen is secure unless the qa-lead and security say otherwise)
  | 'boot' | 'signin' | 'inviteOnly' | 'useInvite' | 'policy' | 'invite' | 'problem' | 'consent' | 'joining'
  // slices 2 to 4
  | 'home' | 'settings' | 'settingsPrivacy' | 'lock' | 'gate' | 'aboutYou' | 'more' | 'family' | 'activity' | 'removed'
  // slices 5 and 6 (NAVIGATION.md section 3, sheets are part of their screen): adding a report
  | 'addReport' | 'whoIsThisFor' | 'cameraAccess' | 'yourPages' | 'gettingReady' | 'checkBeforeSaving' | 'importMany' | 'saved' | 'sharedToApp' | 'notOptimised'
  // values to check
  | 'valuesToCheck' | 'checkValue' | 'unreadableRow' | 'reportChecked'
  // reports and trends
  | 'reports' | 'report' | 'reportPage' | 'editDetails' | 'trends' | 'trend' | 'addTest'
  // Doctor Mode
  | 'doctorMode' | 'doctorTrend' | 'doctorPage'
  // emergency card, visit summary and the rest
  | 'emergencyWho' | 'emergencyCard' | 'emergencyEdit' | 'emergencyAbout' | 'visitSummary' | 'trash' | 'medicines' | 'insurance' | 'help';

const NOT_SECURE: ReadonlySet<ScreenName> = new Set<ScreenName>(['boot', 'signin', 'inviteOnly', 'useInvite', 'policy', 'invite', 'problem', 'consent', 'joining']);
const ALL: readonly ScreenName[] = [
  'boot', 'signin', 'inviteOnly', 'useInvite', 'policy', 'invite', 'problem', 'consent', 'joining',
  'home', 'settings', 'settingsPrivacy', 'lock', 'gate', 'aboutYou', 'more', 'family', 'activity', 'removed',
  'addReport', 'whoIsThisFor', 'cameraAccess', 'yourPages', 'gettingReady', 'checkBeforeSaving', 'importMany', 'saved', 'sharedToApp', 'notOptimised',
  'valuesToCheck', 'checkValue', 'unreadableRow', 'reportChecked',
  'reports', 'report', 'reportPage', 'editDetails', 'trends', 'trend', 'addTest',
  'doctorMode', 'doctorTrend', 'doctorPage',
  'emergencyWho', 'emergencyCard', 'emergencyEdit', 'emergencyAbout', 'visitSummary', 'trash', 'medicines', 'insurance', 'help',
];

/** Every screen draws behind FLAG_SECURE except the closed list above. */
export const SECURE_SCREENS: ReadonlySet<ScreenName> = new Set<ScreenName>(ALL.filter((n) => !NOT_SECURE.has(n)));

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
