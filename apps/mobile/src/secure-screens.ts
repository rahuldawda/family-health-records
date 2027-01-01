// Which screens draw records or the lock, and so need FLAG_SECURE (STORY-078 AC5, OD-020, SR-16). The window flag is reference counted in
// secure-window.ts; this keeps one entry per secure screen and leaves when the last secure screen goes. Screens before an account exists
// (sign-in, invite, consent) and the public policy are not secure.
import type { SecureWindow } from './secure-window.ts';

export type ScreenName =
  // before an account exists, and the public policy: the only screens that are not secure (a closed list, and a new screen is secure unless the qa-lead and security say otherwise)
  | 'boot' | 'signin' | 'inviteOnly' | 'useInvite' | 'policy' | 'invite' | 'problem' | 'consent' | 'joining'
  // slices 2 to 4
  | 'home' | 'settings' | 'settingsPrivacy' | 'settingsAbout' | 'disclaimer' | 'lock' | 'gate' | 'aboutYou' | 'more' | 'family' | 'activity' | 'removed'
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

// 'boot' has to stay in this list: a change of display size or language makes a new activity without the flag, and the flag is set again because the app goes from a screen of this list to a secure one.
const NOT_SECURE: ReadonlySet<ScreenName> = new Set<ScreenName>(['boot', 'signin', 'inviteOnly', 'useInvite', 'policy', 'invite', 'problem', 'consent', 'joining']);
/** Every name of the type, once: `satisfies Record<ScreenName, true>` fails the type check when a name is added to the type and not here (and when a name here is not in the type). */
const EVERY_SCREEN = {
  boot: true, signin: true, inviteOnly: true, useInvite: true, policy: true, invite: true, problem: true, consent: true, joining: true,
  home: true, settings: true, settingsPrivacy: true, settingsAbout: true, disclaimer: true, lock: true, gate: true, aboutYou: true, more: true, family: true, activity: true, removed: true,
  addReport: true, whoIsThisFor: true, cameraAccess: true, yourPages: true, gettingReady: true, checkBeforeSaving: true, importMany: true, saved: true, sharedToApp: true, notOptimised: true,
  valuesToCheck: true, checkValue: true, unreadableRow: true, reportChecked: true,
  reports: true, report: true, reportPage: true, editDetails: true, trends: true, trend: true, addTest: true,
  doctorMode: true, doctorTrend: true, doctorPage: true,
  emergencyWho: true, emergencyCard: true, emergencyEdit: true, emergencyAbout: true, visitSummary: true, trash: true, medicines: true, insurance: true, help: true,
} as const satisfies Record<ScreenName, true>;

/** Every screen draws behind FLAG_SECURE except the closed list above: the decision is "not on the closed list", never "on a list of secure ones". */
export const isSecureScreen = (screen: ScreenName): boolean => !NOT_SECURE.has(screen);

export const SECURE_SCREENS: ReadonlySet<ScreenName> = new Set<ScreenName>((Object.keys(EVERY_SCREEN) as ScreenName[]).filter(isSecureScreen));

/** Call show() on every screen change. Returns false when a secure screen could not get a secure window: it must then not draw records. */
export function createScreenSecurity(win: SecureWindow) {
  let inside = false;
  return {
    async show(screen: ScreenName): Promise<boolean> {
      const wants = isSecureScreen(screen);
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
