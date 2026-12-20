// Where the app goes when the local sign-in ends (STORY-100 AC9). A sign-out normally sends a secure screen back to sign-in. The one exception is the
// under-18 refusal: the server has already deleted the account and the app clears its local sign-in BEFORE it draws the refusal, so that sign-out must
// not carry the person away from the refusal. Only its OK button goes to sign-in.
import { SECURE_SCREENS, type ScreenName } from './secure-screens.ts';

export function screenAfterSignedOut(current: ScreenName, refusalShown: boolean): ScreenName {
  if (refusalShown && current === 'aboutYou') return current;
  return SECURE_SCREENS.has(current) ? 'signin' : current;
}
