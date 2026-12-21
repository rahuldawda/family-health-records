// S5-B3, STORY-051 AC3 (design EC-1, "Offline cold start"): with no connection the sign-in gate (deletion status, About you) cannot be read. A saved emergency copy on this phone lets the person reach Home and the card anyway, because
// it is their own saved data on their own phone and nothing of the family is drawn from the server. Online, a status that cannot be read still never opens the family (STORY-088 AC12).
export function mayEnterOffline(i: { phoneOnline: boolean; savedCopy: 'ready' | 'empty' | 'unavailable' | null }): boolean {
  return !i.phoneOnline && i.savedCopy === 'ready';
}
