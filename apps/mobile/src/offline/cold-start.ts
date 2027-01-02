import { afterSignIn } from '@fhr/core';
// S5-B3, STORY-051 AC3 (design EC-1, "Offline cold start"): with no connection the sign-in gate (deletion status, About you) cannot be read. A saved emergency copy on this phone lets the person reach Home and the card anyway, because
// it is their own saved data on their own phone and nothing of the family is drawn from the server. Online, a status that cannot be read still never opens the family (STORY-088 AC12).
export function mayEnterOffline(i: { phoneOnline: boolean; savedCopy: 'ready' | 'empty' | 'unavailable' | null }): boolean {
  // with no saved copy (nothing saved yet, or a damaged store that was wiped) Home still opens: the emergency entry then says "Not available offline yet" and draws no data (R5.4, security condition b)
  void i.savedCopy;
  return !i.phoneOnline;
}

/** What the app draws while it runs only from the saved copy (security conditions a and b): the lock screen first, whatever the screen; then only the emergency card and Home with its entry. Nothing else has data or opens a page with data: the tabs of that Home (OfflineStart) lead to empty pages that say what they need. Null: not in this mode. */
export function offlineBody(i: { offlineOnly: boolean; locked: boolean; screen: string }): 'lock' | 'emergency' | 'home' | null {
  if (!i.offlineOnly) return null;
  if (i.locked) return 'lock';
  return i.screen === 'emergencyWho' ? 'emergency' : 'home';
}

/** The answer of the checks made again on reconnect (security condition c): 'negative' only for a definite no (a deletion requested or done, About you not done): the copy is wiped and the person signed out; 'unknown' for an error or no answer:
 *  the app stays on the saved copy and asks again; 'pass' when both checks say the account is fine. Membership is checked by the group sync that follows a pass, which signs out on its own definite answer. */
export function recheckVerdict(i: { status: Parameters<typeof afterSignIn>[0]; about: { confirmed: boolean } | null }): 'pass' | 'negative' | 'unknown' {
  if (!i.status) return 'unknown';
  const after = afterSignIn(i.status);
  if (after === 'retry') return 'unknown';
  if (after !== 'family') return 'negative';
  if (i.about === null) return 'unknown';
  return i.about.confirmed ? 'pass' : 'negative';
}

/** STORY-058: the people and the stored choice are read once per sign-in, on a Home drawn from the server. Never in the saved copy: nothing of the family is read there, and a read begun with no
 *  network, or on one that is only half up, could not be trusted to end. The Home that follows the checks made on reconnect reads them. */
export function choiceDue(i: { screen: string; savedCopy: boolean; started: boolean }): boolean {
  return i.screen === 'home' && !i.savedCopy && !i.started;
}
