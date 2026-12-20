// What the minimal person page (FS-5) offers a person, from what the server returned (STORY-101 AC9, AC10; CONSENT.md 4.1). Pure; no dates are worked out here:
// the three dates and "may still undo" come from the server, and this only decides which controls to show.
import type { FamilyPersonView, FamilyView } from './family-view.ts';

export interface PersonPage {
  /** "Withdraw consent": the owner, any caregiver or the recorder, on a managed adult or an approved child only, and not when already withdrawn. */
  canWithdraw: boolean;
  /** The withdrawn banner with "Undo withdrawal": only the owner and the creator, and only while the server says there is time. */
  canUndo: boolean;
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
    late: isWithdrawn && !(mayUndo && withdrawn?.canUndo === true),
    withdrawn: isWithdrawn,
    ownLogin: person.hasSignIn,
  };
}
