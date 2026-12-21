// STORY-051 AC1, AC3, AC4, AC5 (S5-B3): which screen the "Emergency card" button opens, and the call link. Pure: the platform, the connection and the people are given.
// The single-card rule counts the cards that can be opened: exactly one opens at once (EC-2, Back returns to Home), every other case is the list "Whose card?", own person first.
// On Android offline only the own card and the cards of managed profiles can be opened (OD-007): the others stay in the list as unavailable ("Available when online"). The web has no offline copy.

export interface EntryPerson { id: string; name: string; age: number | null }
export interface EntryRow { profileId: string; name: string; age: number | null; isYou: boolean; available: boolean }
export type EmergencyEntryPlan =
  | { kind: 'offline_web' }
  | { kind: 'direct'; profileId: string }
  | { kind: 'list'; rows: EntryRow[] };

export function planEmergencyEntry(i: { platform: 'android' | 'web'; online: boolean; ownProfileId: string | null; managedIds: string[]; people: EntryPerson[] }): EmergencyEntryPlan {
  if (i.platform === 'web' && !i.online) return { kind: 'offline_web' };
  const managed = new Set(i.managedIds);
  const everyone = i.online || i.platform === 'web';
  const mine = i.ownProfileId === null ? [] : i.people.filter((p) => p.id === i.ownProfileId);
  const others = i.people.filter((p) => p.id !== i.ownProfileId);
  const rows: EntryRow[] = [...mine, ...others].map((p) => ({
    profileId: p.id, name: p.name, age: p.age, isYou: p.id === i.ownProfileId,
    available: everyone || p.id === i.ownProfileId || managed.has(p.id),
  }));
  const open = rows.filter((r) => r.available);
  if (open.length === 1) return { kind: 'direct', profileId: open[0]!.profileId };
  return { kind: 'list', rows };
}

/** "tel:" and the characters 0-9 and + of the phone, nothing else (security R7.3); null when there is no digit or the value is not a text. The app never asks for CALL_PHONE: the dialler opens, the person presses call. */
export function callUrl(phone: string): string | null {
  if (typeof phone !== 'string') return null;
  const kept = phone.replace(/[^0-9+]/g, '');
  return /[0-9]/.test(kept) ? `tel:${kept}` : null;
}
