// What the leave screens show (STORY-068 AC10, STORY-069): what goes with a person and what stays, as plain numbers. Pure: it only reshapes rows RLS already
// allowed the reader to see; it never filters for permission. Counts are reports (documents that are not in the trash); nothing here holds a name apart from
// the one the family view gives, and nothing is logged.
import type { FamilyView } from './family-view.ts';

export type LeaveStatus = 'pending' | 'approved' | 'declined';
export interface LeaveRequestRow { id: string; account_id: string; group_id: string; status: LeaveStatus; requested_at: string; decided_at: string | null }
export interface DocumentLite { profile_id: string; uploaded_by: string | null }
export interface LeaveCounts { goes: number; stays: number }

/** What goes with `accountId`: reports on their own page. What stays: reports they uploaded for any other page. */
export function countLeave(docs: DocumentLite[], accountId: string, ownProfileId: string | null): LeaveCounts {
  let goes = 0;
  let stays = 0;
  for (const d of docs) {
    if (ownProfileId !== null && d.profile_id === ownProfileId) goes++;
    else if (d.uploaded_by === accountId) stays++;
  }
  return { goes, stays };
}

export interface LeaveRequestView { id: string; accountId: string; name: string; requestedAt: string; goes: number; stays: number }
export interface LeaveView {
  /** The reader's own newest request: `none` (also after an approved one, they are in a new family now), `pending` or `declined`. */
  mine: { status: 'none' | 'pending' | 'declined'; counts: LeaveCounts };
  /** The owner's list: pending requests of people still in this family, oldest first. Empty for anyone else (RLS shows them nothing). */
  forOwner: LeaveRequestView[];
}

export function buildLeave(rows: { requests: LeaveRequestRow[]; documents: DocumentLite[] }, family: FamilyView): LeaveView {
  const byNewest = [...rows.requests].sort((a, b) => Date.parse(b.requested_at) - Date.parse(a.requested_at));
  const latest = byNewest.find((r) => r.account_id === family.accountId);
  const status = latest?.status === 'pending' || latest?.status === 'declined' ? latest.status : 'none';
  const mine = { status, counts: countLeave(rows.documents, family.accountId, family.ownProfileId) } as const;
  const forOwner = family.role !== 'owner' ? [] : byNewest
    .filter((r) => r.status === 'pending' && r.group_id === family.groupId && r.account_id !== family.accountId && family.members.some((m) => m.id === r.account_id))
    .reverse()
    .map((r) => {
      const c = countLeave(rows.documents, r.account_id, family.ownProfileOf(r.account_id));
      return { id: r.id, accountId: r.account_id, name: family.nameOfAccount(r.account_id) ?? '', requestedAt: r.requested_at, goes: c.goes, stays: c.stays };
    });
  return { mine, forOwner };
}
