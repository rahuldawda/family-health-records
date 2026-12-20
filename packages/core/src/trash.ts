// Who may move a report to the Trash and restore it, as the apps show it (STORY-060 cells 9-16, STORY-061 cells 1-11, OD-011, STORY-081 "Deleted permanently in N days").
// The database decides (the trash guard trigger of migration 20261221120000); this module only chooses what to offer, and follows the same table. Pure: no clock of its own, no platform.

export type TrashRole = 'owner' | 'caregiver' | 'member' | 'viewer';
/** `undo`: the move can be undone by the person who made it (a snackbar with Undo); `confirm`: they could not restore it themselves, so one confirm step comes first; `none`: not offered. */
export type TrashAction = 'undo' | 'confirm' | 'none';

/** Owner and caregiver: any profile. Member: the own profile only. Viewer: never. */
export const canMoveToTrash = (role: TrashRole, onOwnProfile: boolean): boolean => role === 'owner' || role === 'caregiver' || (role === 'member' && onOwnProfile);

/** Owner: anything. Caregiver and member: only what they uploaded. Viewer: never, even a report they uploaded before they were demoted. */
export const canRestore = (role: TrashRole, uploadedByMe: boolean): boolean => role === 'owner' || ((role === 'caregiver' || role === 'member') && uploadedByMe);

export function trashAction(role: TrashRole, onOwnProfile: boolean, uploadedByMe: boolean): TrashAction {
  if (!canMoveToTrash(role, onOwnProfile)) return 'none';
  return canRestore(role, uploadedByMe) ? 'undo' : 'confirm';
}

const DAY_MS = 86_400_000;
export const TRASH_DAYS = 30;

/** 30 minus the whole 24-hour days since the move, never below 0 or above 30 (a clock a little behind the server shows 30). A deleted_at that is not a date throws. */
export function daysLeftInTrash(deletedAt: string, now: Date): number {
  const t = Date.parse(deletedAt);
  if (deletedAt === '' || Number.isNaN(t)) throw new Error('deletedAt must be an ISO date');
  const elapsedDays = Math.floor((now.getTime() - t) / DAY_MS);
  return Math.min(TRASH_DAYS, Math.max(0, TRASH_DAYS - elapsedDays));
}
