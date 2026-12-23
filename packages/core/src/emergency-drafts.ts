// What is being typed on an emergency card, per signed-in account and person (docs/design/*/emergency-card.md EC-3: leaving keeps the draft in memory for the session, no "are you
// sure?"). Web and Android. Memory only: nothing is written to the browser or the phone. Every entry belongs to one person, so nothing typed for one can reach another's form or card.
import type { EmergencyCardErrors, EmergencyCardInput, Typed } from './insights/emergency-card.ts';

export interface EmergencyEditState {
  /** The form is on screen. Leaving it closes it; what was typed stays until Cancel, a save, or sign-out. */
  on: boolean;
  draft?: EmergencyCardInput;
  /** The card this opening of the form started from (null: there was none). The form shows it, not a later read that may have failed. */
  from?: EmergencyCardInput | null;
  /** Text in a list box that has not been added yet. */
  typing?: Typed;
  status: 'idle' | 'saving' | 'failed' | 'unsure';
  errors?: EmergencyCardErrors;
  /** The version (`updated_at`; null: there was no card) and content of the card the draft began from. */
  since?: string | null;
  base?: EmergencyCardInput | null;
  /** The card was changed since the draft began: the card as it is now. While set, nothing is saved until the person has chosen. */
  newer?: { card: EmergencyCardInput | null; since: string | null };
  /** Which opening of the form this is: a late save answer of an earlier one changes nothing. */
  opened: number;
}

const entries = new Map<string, EmergencyEditState>();
const saves = new Map<string, number>();
const pending = new Map<string, number>();
/** What the server holds for a card since its last accepted save, until the screen's own copy of it (the phone's saved card) is replaced. `at` orders it against reads. Never a draft. */
const unreadSaves = new Map<string, { card: EmergencyCardInput; at: number }>();
/** The account of the forms opened since the last sign-out: for a screen that mounts offline and has no token at hand. */
let lastAccount: string | null = null;
let clearedAt = 0;
const listeners = new Set<() => void>();
let seq = 0;
let changes = 0;
/** What a card shows of these values: the "I have told them" tick is not on it. */
const onCard = (c: EmergencyCardInput): string => JSON.stringify([c.bloodGroup ?? '', c.allergies, c.conditions, c.medicines, c.contact.name ?? '', c.contact.relationship ?? '', c.contact.phone ?? '']);
/** Whether two cards read the same on screen. */
export const sameOnCard = (a: EmergencyCardInput, b: EmergencyCardInput): boolean => onCard(a) === onCard(b);
const changed = (): void => { changes++; for (const l of [...listeners]) l(); };

export const emergencyDrafts = {
  subscribe(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; },
  /** Changes with every write, for `useSyncExternalStore`. */
  version: (): number => changes,
  get: (key: string): EmergencyEditState | undefined => entries.get(key),
  /** How many saves of this card have been answered, or given up on: the card is read again when it moves. */
  saved: (key: string): number => saves.get(key) ?? 0,
  /** A save of this card is under way: what is on the server is not known yet, so no form is opened on it. */
  pending: (key: string): boolean => (pending.get(key) ?? 0) > 0,
  /** A save was sent; `answered` must follow, whatever the answer. */
  sent(key: string): void { pending.set(key, (pending.get(key) ?? 0) + 1); changed(); },
  answered(key: string): void {
    const n = pending.get(key);
    if (n === undefined) return; // signed out in the meantime
    if (n > 1) pending.set(key, n - 1); else pending.delete(key);
    saves.set(key, (saves.get(key) ?? 0) + 1);
    changed();
  },
  /** "Edit": the form opens on the card `from`, with what was typed before if there is anything. */
  open(key: string, from: EmergencyCardInput | null = null, since?: string | null): void {
    lastAccount = key.slice(0, key.indexOf(':'));
    const e = entries.get(key);
    const fresh = (): EmergencyEditState => ({ on: true, status: 'idle', opened: ++seq, from, base: from, since });
    if (!e) entries.set(key, fresh());
    else {
      const unadded = Object.values(e.typing ?? {}).some((x) => x.trim() !== '');
      const typed = !!e.draft || unadded;
      const begun = { ...e, on: true, from, base: from, since, newer: undefined };
      const same = (a: EmergencyCardInput | null | undefined, b: EmergencyCardInput | null) => (a && b ? sameOnCard(a, b) : !a && !b);
      // nothing typed, so the draft now begins at this card
      if (!typed) entries.set(key, begun);
      else if (since === undefined || e.since === undefined || since === e.since) entries.set(key, { ...e, on: true, from });
      // the card already says what was typed: the draft goes
      else if (!unadded && from && same(e.draft, from)) entries.set(key, fresh());
      // a new version with the same content is no change
      else if (same(e.base, from)) entries.set(key, begun);
      else entries.set(key, { ...e, on: true, from, newer: { card: from, since } });
    }
    changed();
  },
  /** Only an entry that is still there is written: nothing comes back after Cancel or sign-out. `opened` limits it to that opening. */
  update(key: string, patch: Partial<EmergencyEditState>, opened?: number): void {
    const e = entries.get(key);
    if (!e || (opened !== undefined && e.opened !== opened)) return;
    entries.set(key, { ...e, ...patch });
    changed();
  },
  drop(key: string): void { if (entries.delete(key)) changed(); },
  account: (): string | null => lastAccount,
  /** The card's values since its last accepted save, while the screen's copy may not hold them. */
  unread: (key: string): EmergencyCardInput | undefined => unreadSaves.get(key)?.card,
  /** Take this before reading from the server, and give it to `copied` or `saw`: a read that began before a save says nothing about that save. */
  mark: (): number => ++seq,
  /** The saved copies were replaced by what was read at `mark`: they are as new as the saves answered before it. (These three say nothing to subscribers.) */
  copied(mark: number): void { for (const [k, v] of unreadSaves) if (v.at < mark) unreadSaves.delete(k); },
  /** The card was read at `mark` and the copy was not replaced: the values to hold against the copy are now these; null when there is no copy to hold them against. */
  saw(key: string, card: EmergencyCardInput | null, mark: number): void {
    const v = unreadSaves.get(key);
    if (!v || v.at > mark) return;
    if (card) unreadSaves.set(key, { card, at: v.at }); else unreadSaves.delete(key);
  },
  /** A save that got no answer turns out to be on the server's card: nothing is left to say or to keep. */
  confirmed(key: string, card: EmergencyCardInput | null): void {
    const e = entries.get(key);
    if (e?.status === 'unsure' && e.draft && card && sameOnCard(e.draft, card) && entries.delete(key)) changed();
  },
  /** The card was saved: that opening's draft goes. */
  done(key: string, opened: number, card?: EmergencyCardInput): void {
    if (card && opened > clearedAt) unreadSaves.set(key, { card, at: ++seq });
    if (entries.get(key)?.opened === opened && entries.delete(key)) changed();
  },
};

/** Sign-out: everything typed goes. */
export function clearEmergencyDrafts(): void {
  entries.clear();
  saves.clear();
  pending.clear();
  unreadSaves.clear();
  lastAccount = null;
  clearedAt = seq;
  changed();
}
