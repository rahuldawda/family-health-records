// Where the disclaimer step sits (S5-B5 contract section 1): after the lock screen, after sign-in and the gate (deletion, About you, the look), before Home and everything behind it.
// The emergency card is never behind it (Decision 2). A closed list of the screens that are NOT behind the step; any screen added later is behind it unless it is added here.
import type { ScreenName } from '../secure-screens.ts';

const NOT_BEHIND_THE_STEP: ReadonlySet<ScreenName> = new Set<ScreenName>([
  // before an account is signed in, or part of getting in
  'boot', 'signin', 'inviteOnly', 'policy', 'useInvite', 'consent', 'joining', 'removed', 'lock', 'gate', 'aboutYou',
  // 'invite' and 'problem' are not listed: signed in, they come from a link ("you are already a member") and wait behind the step, as a share does
  // the card: reachable from the step and from the check
  'emergencyWho',
]);

export const stepApplies = (screen: ScreenName, signedIn: boolean): boolean => signedIn && !NOT_BEHIND_THE_STEP.has(screen);
