// What is being typed on an emergency card, per signed-in account and person (docs/design/web/emergency-card.md EC-3: leaving keeps the draft in memory for the session, no "are you
// sure?"). Memory only: nothing is written to the browser. Every entry belongs to one person, so nothing typed for one can reach another's form or card.
import type { EmergencyCardErrors, EmergencyCardInput, Typed } from '@fhr/core';

export interface EditState {
  /** The form is on screen. Leaving it closes it; what was typed stays until Cancel, a save, or sign-out. */
  on: boolean;
  draft?: EmergencyCardInput;
  /** Text in a list box that has not been added yet. */
  typing?: Typed;
  status: 'idle' | 'saving' | 'failed' | 'unsure';
  errors?: EmergencyCardErrors;
  /** Which opening of the form this is: a late save answer of an earlier one changes nothing. */
  opened: number;
}

const entries = new Map<string, EditState>();
const saves = new Map<string, number>();
const listeners = new Set<() => void>();
let seq = 0;
let changes = 0;
const changed = (): void => { changes++; for (const l of [...listeners]) l(); };

export const drafts = {
  subscribe(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; },
  /** Changes with every write, for `useSyncExternalStore`. */
  version: (): number => changes,
  get: (key: string): EditState | undefined => entries.get(key),
  /** How many saves of this card have succeeded: the card is read again when it moves. */
  saved: (key: string): number => saves.get(key) ?? 0,
  /** "Edit": the form opens, with what was typed before if there is anything. */
  open(key: string): void {
    const e = entries.get(key);
    entries.set(key, e ? { ...e, on: true } : { on: true, status: 'idle', opened: ++seq });
    changed();
  },
  /** Only an entry that is still there is written: nothing comes back after Cancel or sign-out. `opened` limits it to that opening. */
  update(key: string, patch: Partial<EditState>, opened?: number): void {
    const e = entries.get(key);
    if (!e || (opened !== undefined && e.opened !== opened)) return;
    entries.set(key, { ...e, ...patch });
    changed();
  },
  drop(key: string): void { if (entries.delete(key)) changed(); },
  /** The card was saved: that opening's draft goes, and the card is read again. */
  done(key: string, opened: number): void {
    if (entries.get(key)?.opened === opened) entries.delete(key);
    saves.set(key, (saves.get(key) ?? 0) + 1);
    changed();
  },
};

/** Sign-out: everything typed goes. */
export function clearEmergencyDrafts(): void {
  entries.clear();
  saves.clear();
  changed();
}
