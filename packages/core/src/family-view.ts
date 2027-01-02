// Turns what the server returned (memberships, profiles, activity rows) into what the family screens show (STORY-058, STORY-062, STORY-066, STORY-071).
// Pure: no network, no clock (the caller passes today). It never filters: RLS decided what the reader may see, this only reshapes it. Names and dates
// are data and are never logged.
import { isEighteenOrOver } from './age.ts';

export type RoleWord = 'owner' | 'caregiver' | 'member' | 'viewer';
export interface MembershipRow { account_id: string; group_id: string; role: RoleWord; own_profile_id: string | null }
export interface ProfileRow { id: string; full_name: string; date_of_birth: string | null; account_id: string | null; managed_by: string | null; approved_at: string | null; relationship?: string | null }
export interface ActivityRowRaw {
  id: string; at: string; action: string; actor_account_id: string | null; target_account_id: string | null; new_role: string | null;
  /** The person and the report an entry is about (S5-B9); null or absent on membership entries. */
  profile_id?: string | null; document_id?: string | null;
}

export interface FamilyPersonView {
  id: string; name: string; age: number; isYou?: boolean; hasSignIn: boolean; waiting?: boolean;
  /** 'YYYY-MM-DD', and the role of a person with a sign-in (STORY-133, the Family page on a laptop). */
  born?: string;
  role?: RoleWord;
  /** The relationship word the server holds (parent, spouse_or_partner, child, sibling, grandparent, other), for the person page. */
  relationship?: string;
  /** This account added the profile (managed_by): with the owner, the only people who see a withdrawn profile and may undo it. */
  createdByYou?: boolean;
  /** Consent was withdrawn and the profile is waiting to be deleted (only the owner and the creator see it then). Set by the app from the server's list. */
  withdrawn?: boolean;
}
export interface RoleMemberView { id: string; name: string; role: RoleWord; isYou?: boolean }
export interface FamilyView {
  groupId: string;
  accountId: string;
  role: RoleWord;
  ownProfileId: string | null;
  people: FamilyPersonView[];
  /** People with a sign-in, by account id (for roles and transfer). */
  members: RoleMemberView[];
  /** People with no account (handover candidates and the invite picker). */
  managed: { id: string; name: string; age: number }[];
  /** The own profile of an account the reader can see, or null. */
  ownProfileOf: (accountId: string) => string | null;
  /** The name of an account the reader can see, or null. */
  nameOfAccount: (accountId: string) => string | null;
  /** Name of the account that added a profile, for the approval dialog. */
  addedByName: (profileId: string) => string;
}

/** Whole years on `today` (both 'YYYY-MM-DD'). A missing date gives 0. */
export function ageInYears(dob: string | null, today: string): number {
  if (!dob) return 0;
  const y = Number(today.slice(0, 4)) - Number(dob.slice(0, 4));
  const before = today.slice(5) < dob.slice(5);
  return Math.max(0, before ? y - 1 : y);
}

/** The caller's own membership decides the role and the group. Returns null when the caller has no membership row (the age gate is closed or they left). */
export function buildFamily(rows: { memberships: MembershipRow[]; profiles: ProfileRow[] }, accountId: string, today: string): FamilyView | null {
  const mine = rows.memberships.find((m) => m.account_id === accountId);
  if (!mine) return null;
  const byId = new Map(rows.profiles.map((p) => [p.id, p]));
  const nameOfAccount = new Map<string, string>();
  for (const m of rows.memberships) {
    const p = m.own_profile_id ? byId.get(m.own_profile_id) : undefined;
    if (p) nameOfAccount.set(m.account_id, p.full_name);
  }
  const roleOf = new Map(rows.memberships.flatMap((m) => (m.own_profile_id ? [[m.own_profile_id, m.role] as const] : [])));
  const people: FamilyPersonView[] = rows.profiles.map((p) => ({
    id: p.id, name: p.full_name, age: ageInYears(p.date_of_birth, today), ...(p.date_of_birth ? { born: p.date_of_birth } : {}), ...(roleOf.get(p.id) ? { role: roleOf.get(p.id)! } : {}), isYou: p.id === mine.own_profile_id || undefined, hasSignIn: p.account_id !== null, relationship: p.relationship ?? undefined, createdByYou: p.managed_by === accountId || undefined,
    // A managed profile with no approval stamp is a child waiting for the owner (RLS shows it only to its creator and the owner).
    waiting: p.account_id === null && p.approved_at === null && p.date_of_birth !== null && !isEighteenOrOver(p.date_of_birth, today) || undefined,
  }));
  const members: RoleMemberView[] = rows.memberships.map((m) => ({
    id: m.account_id, name: nameOfAccount.get(m.account_id) ?? '', role: m.role, isYou: m.account_id === accountId || undefined,
  }));
  const managed = rows.profiles.filter((p) => p.account_id === null).map((p) => ({ id: p.id, name: p.full_name, age: ageInYears(p.date_of_birth, today) }));
  return {
    groupId: mine.group_id, accountId, role: mine.role, ownProfileId: mine.own_profile_id, people, members, managed,
    ownProfileOf: (id) => rows.memberships.find((m) => m.account_id === id)?.own_profile_id ?? null,
    nameOfAccount: (id) => nameOfAccount.get(id) ?? null,
    addedByName: (profileId) => nameOfAccount.get(byId.get(profileId)?.managed_by ?? '') ?? '',
  };
}

export type ActivityActorView = { kind: 'member'; name: string } | { kind: 'former' } | { kind: 'system' };
export interface ActivityEntryView {
  id: string; at: string; action: string; actor: ActivityActorView; subject?: { name: string } | { hidden: true } | null; role?: RoleWord;
  /** Set only on an entry that names a report (`document_id`): the report as the reader can read it now (S5-B9). Absent on membership entries. */
  document?: ActivityDocumentView;
  /** Set on a saved emergency card (`emergency_edit`) that is the actor's own: told by the person's id, never by the name. */
  own?: true;
}
/** `present`: readable and not in Trash (its type is given). `deleted`: in Trash, purged, or not readable by this reader: the type is then null ("a report"). */
export interface ActivityDocumentView { id: string; type: string | null; state: 'present' | 'deleted' }
/** What the reads say about the reports and people entries name: the visible people by profile id, and the reports the reader could read. */
export interface ActivityReportContext {
  personName: (profileId: string) => string | null;
  reports: ReadonlyMap<string, { typeKey: string; trashed: boolean }>;
  /** The own profile of an account the reader can see. */
  ownProfileOf?: (accountId: string) => string | null;
}
const ROLES: RoleWord[] = ['owner', 'caregiver', 'member', 'viewer'];

/** Names come from the accounts the reader can see now (STORY-071 AC5): an actor the reader cannot see is a former member (or System for a purge); a target they cannot see is never named. */
export function buildActivity(rows: ActivityRowRaw[], nameOfAccount: (accountId: string) => string | null, reports?: ActivityReportContext): ActivityEntryView[] {
  return rows.map((r) => {
    const actorName = r.actor_account_id ? nameOfAccount(r.actor_account_id) : null;
    const actor: ActivityActorView = actorName ? { kind: 'member', name: actorName } : r.actor_account_id === null && r.action === 'purge' ? { kind: 'system' } : { kind: 'former' };
    const targetName = r.target_account_id ? nameOfAccount(r.target_account_id) : null;
    const doc = r.document_id && reports ? documentView(r.document_id, r.profile_id ?? null, reports) : undefined;
    // An entry about a report names the person the report is for (hidden when the reader cannot see them), not an account.
    const card = r.action === 'emergency_edit' && r.profile_id ? { person: reports?.personName(r.profile_id) ?? null, own: actor.kind === 'member' && reports?.ownProfileOf?.(r.actor_account_id ?? '') === r.profile_id } : null;
    const subject = card ? (card.person ? { name: card.person } : { hidden: true as const }) : doc ? (doc.person ? { name: doc.person } : { hidden: true as const }) : r.target_account_id ? (targetName ? { name: targetName } : { hidden: true as const }) : null;
    const role = ROLES.find((x) => x === r.new_role);
    return { id: r.id, at: r.at, action: r.action, actor, subject, ...(role ? { role } : {}), ...(doc ? { document: doc.document } : {}), ...(card?.own ? { own: true as const } : {}) };
  });
}

/** A report entry (S5-B9, STORY-071 AC3, AC5): the person is named only when the reader can see them; a report the reader could read is present or in Trash; one with no row is purged. */
function documentView(documentId: string, profileId: string | null, c: ActivityReportContext): { person: string | null; document: ActivityDocumentView } {
  const person = profileId ? c.personName(profileId) : null;
  const found = person ? c.reports.get(documentId) : undefined;
  return { person, document: found && !found.trashed ? { id: documentId, type: found.typeKey, state: 'present' } : { id: documentId, type: null, state: 'deleted' } };
}
