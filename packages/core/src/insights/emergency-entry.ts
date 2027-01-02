// STORY-051 AC1, AC3, AC4, AC5 (S5-B3): which screen the "Emergency card" button opens, and the call link. Pure: the platform, the connection and the people are given.
// The single-card rule counts the cards that can be opened: exactly one opens at once (EC-2, Back returns to Home), every other case is the list "Whose card?", own person first.
// On Android offline only the own card and the cards of managed profiles can be opened (OD-007): the others stay in the list as unavailable ("Available when online"). The web has no offline copy.

export interface EntryPerson { id: string; name: string; age: number | null; /** 'YYYY-MM-DD', for the card itself (STORY-133). */ born?: string | null }
export interface EntryRow { profileId: string; name: string; age: number | null; isYou: boolean; available: boolean }
export type EmergencyEntryPlan =
  | { kind: 'offline_web' }
  | { kind: 'direct'; profileId: string }
  | { kind: 'list'; rows: EntryRow[]; othersOnline?: boolean };

export function planEmergencyEntry(i: { platform: 'android' | 'web'; online: boolean; ownProfileId: string | null; managedIds: string[]; people: EntryPerson[];
  /** false on an offline cold start: the family list is not in memory and `people` holds only the people whose saved card gives a name; the list then adds one unnamed "other cards" row (default true). */
  familyKnown?: boolean }): EmergencyEntryPlan {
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
  const othersOnline = i.platform === 'android' && !i.online && i.familyKnown === false;
  return othersOnline ? { kind: 'list', rows, othersOnline: true } : { kind: 'list', rows };
}

/** "tel:" and the characters 0-9 and + of the phone, nothing else (security R7.3); null when there is no digit or the value is not a text. The app never asks for CALL_PHONE: the dialler opens, the person presses call. */
export function callUrl(phone: string): string | null {
  if (typeof phone !== 'string') return null;
  const kept = phone.replace(/[^0-9+]/g, '');
  return /[0-9]/.test(kept) ? `tel:${kept}` : null;
}

/** STORY-080 AC (R4.3): the saved cards this phone may no longer keep. A card stays only for the person's own profile and the profiles they manage; handed over, no longer managed, consent withdrawn or the profile deleted
 *  all show up as "not in the family rows as mine", so that card is stale. Pure: the rows are those the server just answered. */
export function staleOfflineIds(stored: string[], rows: { profiles: { id: string; managed_by: string | null }[]; memberships: { account_id: string; own_profile_id: string | null }[] }, me: string, withdrawn: string[] = []): string[] {
  const keep = new Set<string>();
  const own = rows.memberships.find((m) => m.account_id === me)?.own_profile_id;
  if (own) keep.add(own);
  for (const x of rows.profiles) if (x.managed_by === me) keep.add(x.id);
  for (const id of withdrawn) keep.delete(id);
  return stored.filter((id) => !keep.has(id));
}

type RoleName = 'owner' | 'caregiver' | 'member' | 'viewer';
/** Who may edit a card, as the server enforces it (S5-B2 `app.can_write_profile`, PRD role matrix): the Owner and a Caregiver on any person, a Member on their own person, a Viewer on nobody. */
export function canEditCard(role: RoleName | null | undefined, profileId: string, ownProfileId: string | null): boolean {
  if (role === 'owner' || role === 'caregiver') return true;
  return role === 'member' && ownProfileId !== null && ownProfileId === profileId;
}

/** The name of the person to ask when a card is missing (Calm cannot add one): the caregiver who manages that person, else the owner of the family; null when it is the person asking or no name is known. */
export function whoToAsk(rows: { profiles: { id: string; full_name: string; account_id: string | null; managed_by: string | null }[]; memberships: { account_id: string; role: string }[] }, profileId: string, me: string): string | null {
  const nameOf = (account: string | null) => (account && account !== me ? rows.profiles.find((x) => x.account_id === account)?.full_name ?? null : null);
  const target = rows.profiles.find((x) => x.id === profileId);
  return nameOf(target?.managed_by ?? null) ?? nameOf(rows.memberships.find((m) => m.role === 'owner')?.account_id ?? null);
}
