// S5-B8 (STORY-028 AC7, contract section 4): who may check a person's waiting values, and whom to name when the signed-in person may not. The rule is the PRD matrix as the server
// enforces it (canEditCard): the Owner and a Caregiver for anyone, a Member for their own person, a Viewer for nobody. Pure; the rows are what the server just answered.
import { canEditCard, whoToAsk } from './emergency-entry.ts';

type Role = 'owner' | 'caregiver' | 'member' | 'viewer';
export interface WaitingRows {
  profiles: { id: string; full_name: string; account_id: string | null; managed_by: string | null }[];
  memberships: { account_id: string; role: string; own_profile_id: string | null }[];
}

/** `canConfirm`: the signed-in person may check this person's values. `by`: the name to wait for (the caregiver who manages that person, else the owner), null when it is not known or it is the person asking. */
export function waitingActors(rows: WaitingRows, me: string, personId: string): { canConfirm: boolean; by: string | null } {
  const m = rows.memberships.find((x) => x.account_id === me);
  const role = m && ['owner', 'caregiver', 'member', 'viewer'].includes(m.role) ? (m.role as Role) : null;
  const canConfirm = canEditCard(role, personId, m?.own_profile_id ?? null);
  return { canConfirm, by: canConfirm ? null : whoToAsk(rows, personId, me) };
}
