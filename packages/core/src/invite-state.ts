// What the app knows about the invite link it was opened with (STORY-067). Every link that is opened, and every retry, gets a new `seq`,
// and a preview answer is accepted only for the `seq` it was asked for. So a preview is never reused for a later link, even when the token is
// the same (a used invite must show "can't be used" the second time), and signing out or leaving clears everything.
export interface PreviewData { familyName: string; inviterFirstName: string; memberCount: number }
export type PreviewValue = { kind: 'ok'; preview: PreviewData } | { kind: 'failed' } | { kind: 'unusable' };
export interface InviteState { seq: number; token: string | null; value: PreviewValue | null }
export type InviteView = 'none' | 'loading' | 'ok' | 'failed' | 'problem';

export const noInvite: InviteState = { seq: 0, token: null, value: null };
export const openInvite = (s: InviteState, token: string): InviteState => ({ seq: s.seq + 1, token, value: null });
export const retryInvite = (s: InviteState): InviteState => ({ seq: s.seq + 1, token: s.token, value: null });
export const clearInvite = (s: InviteState): InviteState => ({ seq: s.seq + 1, token: null, value: null });
/** An answer for an older `seq` is ignored. */
export const withPreview = (s: InviteState, seq: number, value: PreviewValue): InviteState => (seq === s.seq ? { ...s, value } : s);
export const inviteView = (s: InviteState): InviteView =>
  !s.token ? 'none' : s.value === null ? 'loading' : s.value.kind === 'ok' ? 'ok' : s.value.kind === 'failed' ? 'failed' : 'problem';

/** An invite link that was opened and not yet acted on (STORY-067). Memory only. `bound`: an account was signed in while it waited, so it ends with that sign-in. */
export interface HeldInvite { token: string; bound: boolean }
export interface HeldInviteAt {
  signedIn: boolean;
  /** The screen the app is on (its state, not what a lock or a disclaimer step draws over it). */
  screen: string;
  signingIn: boolean;
  joining: boolean;
  /** Home drawn from the saved copy with no connection: the checks before Home have not run. */
  savedCopy: boolean;
  /** A screen holds work or an answer the person has not finished with: a report being added, a value being typed, a download running, a family form. */
  unsavedWork: boolean;
  /** The "your account is deleted" screen is up. */
  accountDeleted: boolean;
  /** The held link is the invite already on screen. */
  sameInvite: boolean;
}
export type HeldInviteStep = 'wait' | 'drop' | 'member' | 'invite';
// signed in: a step before Home, a screen that leads back to one (the emergency card), or a sign-in still being set up
const BEFORE_HOME: readonly string[] = ['boot', 'gate', 'aboutYou', 'emergencyWho', 'signin', 'consent', 'removed'];
/** What to do with a held invite link now. Every step before Home (sign-in, consent, age, agree again, look) is finished first; a member is then told so, anyone else sees the invite. */
export function heldInviteStep(s: HeldInviteAt): HeldInviteStep {
  if (s.screen === 'boot' || s.accountDeleted) return 'wait';
  if (s.signedIn) return s.savedCopy || s.unsavedWork || BEFORE_HOME.includes(s.screen) ? 'wait' : 'member';
  if (s.screen === 'consent') return s.sameInvite ? 'drop' : 'wait';
  // 'aboutYou' signed out is the under-18 refusal, 'removed' the removed-member screen: each is read first
  return s.signingIn || s.joining || s.screen === 'gate' || s.screen === 'aboutYou' || s.screen === 'removed' ? 'wait' : 'invite';
}
