// What the minimal person page (FS-5) offers a person, from what the server returned (STORY-101 AC9, AC10; CONSENT.md 4.1). Pure; no dates are worked out here:
// the three dates and "may still undo" come from the server, and this only decides which controls to show.
import type { FamilyPersonView, FamilyView } from './family-view.ts';

export interface PersonPage {
  /** "Withdraw consent": the owner, any caregiver or the recorder, on a managed adult or an approved child only, and not when already withdrawn. */
  canWithdraw: boolean;
  /** The withdrawn banner with "Undo withdrawal": only the owner and the creator, and only while the server says there is time. */
  canUndo: boolean;
  /** The caller is the owner or the person who added this profile: only they can undo, so the confirm step must not promise an undo to anyone else. */
  mayUndo: boolean;
  /** Withdrawn, and there is no time left to undo: the late line. */
  late: boolean;
  withdrawn: boolean;
  /** The profile has its own login: the person's own account consent governs (Settings), so no withdraw here. */
  ownLogin: boolean;
}

export function personPage(fam: FamilyView, person: FamilyPersonView, recorded: ReadonlySet<string>, withdrawn: { canUndo: boolean } | undefined): PersonPage {
  const managed = !person.hasSignIn && !person.waiting;
  const mayWithdraw = fam.role === 'owner' || fam.role === 'caregiver' || recorded.has(person.id);
  const isWithdrawn = withdrawn !== undefined || person.withdrawn === true;
  const mayUndo = fam.role === 'owner' || person.createdByYou === true;
  return {
    canWithdraw: managed && mayWithdraw && !isWithdrawn,
    canUndo: isWithdrawn && mayUndo && withdrawn?.canUndo === true,
    mayUndo,
    late: isWithdrawn && !(mayUndo && withdrawn?.canUndo === true),
    withdrawn: isWithdrawn,
    ownLogin: person.hasSignIn,
  };
}

/** The server refused: not allowed (403) or the profile is not there for this person (404). Pure. */
export function isDenied(r: { status: number; code: string }): boolean {
  return r.status === 403 || r.status === 404 || r.code === 'forbidden' || r.code === 'not_found';
}

/** Why an undo failed, in the words the screen shows: too late, not allowed, already undone, or this app's text is not the current one (`old_text`). Anything else is null (the generic "Nothing was saved. Try again."). */
export function undoFailureReason(r: { status: number; code: string }): 'expired' | 'not_allowed' | 'already' | 'old_text' | null {
  if (r.code === 'undo_expired') return 'expired';
  if (r.code === 'consent_outdated') return 'old_text';
  if (r.code === 'not_withdrawn') return 'already';
  return isDenied(r) ? 'not_allowed' : null;
}
