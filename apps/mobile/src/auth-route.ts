// Where the app goes when the local sign-in ends (STORY-100 AC9). A sign-out normally sends a secure screen back to sign-in. There are two exceptions. The
// under-18 refusal: the server has already deleted the account and the app clears its local sign-in BEFORE it draws the refusal, so that sign-out must
// not carry the person away from the refusal. And SI-6 (STORY-069 AC2): the app signs a removed member out itself, and the screen that says why stays.
// Only the OK button of either goes to sign-in.
import { isSecureScreen, type ScreenName } from './secure-screens.ts';

export function screenAfterSignedOut(current: ScreenName, refusalShown: boolean, removalShown = false): ScreenName {
  if (refusalShown && current === 'aboutYou') return current;
  if (removalShown && current === 'removed') return current;
  return isSecureScreen(current) ? 'signin' : current;
}

/** STORY-067: where the emergency card leads back to. A step before Home it was opened from is returned to, never stepped over; anywhere else, Home. */
export function screenAfterCard(from: ScreenName, agreeAgainOpen: boolean): ScreenName {
  if (agreeAgainOpen || from === 'gate') return 'gate';
  return from === 'aboutYou' ? from : 'home';
}

/** STORY-100: who ended the session. Every sign-out the app makes itself is a call of `auth.signOut` (each has its own screen or words); the library ends a refused session without calling it,
 *  so a sign-out event outside such a call is the server's, and the sign-in screen says so. Counted on the client itself: a new way out needs nothing here. */
export function markOwnSignOuts<A extends unknown[], R>(auth: { signOut: (...a: A) => Promise<R> }): { endedByServer(): boolean } {
  let leaving = 0;
  const own = auth.signOut.bind(auth);
  auth.signOut = async (...a: A) => { leaving += 1; try { return await own(...a); } finally { leaving -= 1; } };
  return { endedByServer: () => leaving === 0 };
}
