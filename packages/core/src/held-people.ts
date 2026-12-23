// STORY-110 AC16 (design contract 3b): the people who hold up the deletion of an owner who looks after people, and those whose consent was withdrawn and can still be undone. Pure.
import type { OpenInviteRow, WithdrawnProfile } from './family-api.ts';
import type { FamilyView } from './family-view.ts';

export interface HeldPerson {
  id: string;
  name: string;
  age: number;
  /** A child the owner has not approved yet: can only be declined. */
  waiting: boolean;
  /** An invite that hands this profile over is open and not used. */
  invited: boolean;
  addedBy: string;
  /** Set while the consent is withdrawn: they stay in the list, but no longer hold the deletion up. */
  withdrawal: { undoUntil: string; canUndo: boolean } | null;
}

export function heldPeople(fam: FamilyView, withdrawn: readonly WithdrawnProfile[], invites: readonly OpenInviteRow[], now: Date): HeldPerson[] {
  const managed = fam.people.filter((x) => !x.hasSignIn && !x.isYou);
  // The server's list of invites names the person, not the profile: a name two people share marks neither of them.
  const invited = (name: string) => managed.filter((x) => x.name === name).length === 1 && invites.some((i) => i.status === 'open' && i.forName === name);
  return managed.flatMap((x) => {
    const w = withdrawn.find((y) => y.profileId === x.id);
    // Past the undo time nothing is left to do here (the server deletes the person).
    if (w && Date.parse(w.undoUntil) <= now.getTime()) return [];
    return [{ id: x.id, name: x.name, age: x.age, waiting: x.waiting === true, invited: invited(x.name), addedBy: fam.addedByName(x.id), withdrawal: w ? { undoUntil: w.undoUntil, canUndo: w.canUndo } : null }];
  });
}
