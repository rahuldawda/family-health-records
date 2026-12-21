// S5-B3, STORY-051 AC3 (design EC-1, "Offline cold start"): with no connection the sign-in gate (deletion status, About you) cannot be read. A saved emergency copy on this phone lets the person reach Home and the card anyway, because
// it is their own saved data on their own phone and nothing of the family is drawn from the server. Online, a status that cannot be read still never opens the family (STORY-088 AC12).
export function mayEnterOffline(i: { phoneOnline: boolean; savedCopy: 'ready' | 'empty' | 'unavailable' | null }): boolean {
  return !i.phoneOnline && i.savedCopy === 'ready';
}

/** What the app draws while it runs only from the saved copy (security conditions a and b): the lock screen first, whatever the screen; then only the emergency card and Home with its entry; nothing else is reachable. Null: not in this mode. */
export function offlineBody(i: { offlineOnly: boolean; locked: boolean; screen: string }): 'lock' | 'emergency' | 'home' | null {
  if (!i.offlineOnly) return null;
  if (i.locked) return 'lock';
  return i.screen === 'emergencyWho' ? 'emergency' : 'home';
}
