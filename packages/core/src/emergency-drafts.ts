// What is being typed on an emergency card, per signed-in account and person (docs/design/*/emergency-card.md EC-3: leaving keeps the draft in memory for the session, no "are you
// sure?"). Web and Android. Memory only: nothing is written to the browser or the phone. Every entry belongs to one person, so nothing typed for one can reach another's form or card.
import { emptyCard, type EmergencyCardErrors, type EmergencyCardInput, type ListKey, type Typed } from './insights/emergency-card.ts';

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
  /** The card was changed since the draft began: the card as it is now, and the fields that both changed. While set, nothing is saved until the person has chosen. */
  newer?: { card: EmergencyCardInput | null; since: string | null; conflicts: CardField[] };
  /** Which opening of the form this is: a late save answer of an earlier one changes nothing. */
  opened: number;
}

const entries = new Map<string, EmergencyEditState>();
const saves = new Map<string, number>();
const pending = new Map<string, number>();
/** What the server holds for a card since its last accepted save, until the screen's own copy of it (the phone's saved card) is replaced. `at` orders it against reads. Never a draft. */
const unreadSaves = new Map<string, { card: EmergencyCardInput; at: number }>();
/** What Cancel or "Delete what I typed" dropped, while "Undo" can still give it back. One at a time, memory only. */
let dropped: { key: string; was: 'cancel' | 'discard'; entry: EmergencyEditState } | null = null;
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

/** The parts of a card a change is counted by. The contact is one: a phone number belongs to the person named with it. */
export type CardField = 'bloodGroup' | 'allergies' | 'conditions' | 'medicines' | 'contact';
export const CARD_FIELDS: readonly CardField[] = ['bloodGroup', 'allergies', 'conditions', 'medicines', 'contact'];
const part = (c: EmergencyCardInput, f: CardField): string => (f === 'contact' ? JSON.stringify([c.contact.name ?? '', c.contact.relationship ?? '', c.contact.phone ?? '']) : JSON.stringify(c[f] ?? ''));

/** A form begun on `base` and holding `mine`, carried over to the card as it is now: the fields the person changed stay theirs, all others are the newer ones. `conflicts`: changed by both, differently. */
export function mergeCard(base: EmergencyCardInput, mine: EmergencyCardInput, newer: EmergencyCardInput): { card: EmergencyCardInput; conflicts: CardField[] } {
  const card: EmergencyCardInput = { ...newer };
  const conflicts: CardField[] = [];
  for (const f of CARD_FIELDS) {
    if (part(mine, f) === part(base, f)) continue;
    if (part(newer, f) !== part(base, f) && part(newer, f) !== part(mine, f)) conflicts.push(f);
    Object.assign(card, { [f]: mine[f] });
  }
  return { card, conflicts };
}

const all = (c: EmergencyCardInput): string => `${onCard(c)}${c.contact.told ?? false}`;
const unaddedText = (e: EmergencyEditState): boolean => Object.values(e.typing ?? {}).some((x) => x.trim() !== '');
/** Whether the form holds anything the person typed: a draft that differs from the card it began from, or text in a list box. */
const typedIn = (e: EmergencyEditState): boolean => unaddedText(e) || (!!e.draft && all(e.draft) !== all(e.base ?? emptyCard()));
/** Kept for "Undo" only when something was typed, and never while a save may still land (or may have). */
const keepForUndo = (key: string, was: 'cancel' | 'discard', e: EmergencyEditState): void => {
  dropped = typedIn(e) && e.status !== 'saving' && e.status !== 'unsure' && !pending.has(key) ? { key, was, entry: e } : null;
};
/** The entry after the card was found changed: it begins at the newer card, so what the form shows is what a save would write. */
function carriedOver(e: EmergencyEditState, card: EmergencyCardInput | null, since: string | null): EmergencyEditState {
  const now = card ?? emptyCard();
  const m = e.draft ? mergeCard(e.base ?? emptyCard(), e.draft, now) : null;
  // a field named before and still different from the newer card stays named
  const before = (e.newer?.conflicts ?? []).filter((f) => m && part(m.card, f) !== part(now, f));
  const conflicts = CARD_FIELDS.filter((f) => before.includes(f) || !!m?.conflicts.includes(f));
  return { ...e, draft: m?.card, from: card, base: card, since, newer: { card, since, conflicts }, status: 'idle', errors: undefined };
}
/** A screen still holding an older card says nothing new. */
const isOlder = (since: string | null, than: string | null): boolean => than !== null && (since === null || Date.parse(since) < Date.parse(than));
const changed = (): void => { changes++; for (const l of [...listeners]) l(); };

export const emergencyDrafts = {
  subscribe(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; },
  /** Changes with every write, for `useSyncExternalStore`. */
  version: (): number => changes,
  get: (key: string): EmergencyEditState | undefined => entries.get(key),
  /** Whether any card's form holds something typed and not saved, on screen or left (the web's leave-page prompt). */
  unsaved: (): boolean => [...entries.values()].some(typedIn),
  /** How many saves of this card have been answered, or given up on: the card is read again when it moves. */
  saved: (key: string): number => saves.get(key) ?? 0,
  /** A save of this card is under way: what is on the server is not known yet, so no form is opened on it. */
  pending: (key: string): boolean => (pending.get(key) ?? 0) > 0,
  /** A save was sent; `answered` must follow, whatever the answer. */
  sent(key: string): void { dropped = null; pending.set(key, (pending.get(key) ?? 0) + 1); changed(); },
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
    if (dropped && dropped.key !== key) dropped = null;
    const e = entries.get(key);
    const fresh = (): EmergencyEditState => ({ on: true, status: 'idle', opened: ++seq, from, base: from, since });
    if (!e) entries.set(key, fresh());
    else {
      const unadded = unaddedText(e);
      const typed = !!e.draft || unadded;
      const begun = { ...e, on: true, from, base: from, since, newer: undefined };
      const same = (a: EmergencyCardInput | null | undefined, b: EmergencyCardInput | null) => (a && b ? sameOnCard(a, b) : !a && !b);
      // nothing typed, so the draft now begins at this card
      if (!typed) entries.set(key, begun);
      else if (since === undefined || e.since === undefined || since === e.since) entries.set(key, { ...e, on: true, from: e.newer ? e.newer.card : from });
      else if (isOlder(since, e.since)) entries.set(key, { ...e, on: true });
      // a new version with the same content is no change
      else if (same(e.base, from)) entries.set(key, { ...e, on: true, from, since, ...(e.newer ? { newer: { ...e.newer, since } } : {}) });
      // the card already says all that was typed: the draft goes
      else if (!unadded && from && e.draft && same(mergeCard(e.base ?? emptyCard(), e.draft, from).card, from)) entries.set(key, fresh());
      else entries.set(key, { ...carriedOver(e, from, since), on: true });
    }
    changed();
  },
  /** A save found the card changed: nothing was written. */
  moved(key: string, newer: { card: EmergencyCardInput | null; since: string | null }, opened: number): void {
    const e = entries.get(key);
    if (!e || e.opened !== opened) return;
    entries.set(key, carriedOver(e, newer.card, newer.since));
    changed();
  },
  /** Only an entry that is still there is written: nothing comes back after Cancel or sign-out. `opened` limits it to that opening. */
  update(key: string, patch: Partial<EmergencyEditState>, opened?: number): void {
    // typing again: "Undo" would now write over newer typing
    if (dropped?.key === key && ('draft' in patch || 'typing' in patch)) dropped = null;
    const e = entries.get(key);
    if (!e || (opened !== undefined && e.opened !== opened)) return;
    entries.set(key, { ...e, ...patch });
    changed();
  },
  drop(key: string): void { if (entries.delete(key)) changed(); },
  /** Cancel: the draft goes at once; `undo` can bring it back. */
  cancel(key: string): void {
    const e = entries.get(key);
    if (!e) return;
    entries.delete(key);
    keepForUndo(key, 'cancel', e);
    changed();
  },
  /** "Delete what I typed" under the notice: the form begins again on the newer card; `undo` puts the draft and the notice back. */
  discardTyped(key: string): void {
    const e = entries.get(key);
    if (!e?.newer) return;
    entries.delete(key);
    this.open(key, e.newer.card, e.newer.since);
    keepForUndo(key, 'discard', e);
    changed();
  },
  undoable: (key: string): 'cancel' | 'discard' | undefined => (dropped?.key === key ? dropped.was : undefined),
  /** The form as it was. `now` is the card as last read from the server: when it is another version, the draft is carried over to it and the notice shows. A save checks again in any case. */
  undo(key: string, now?: { card: EmergencyCardInput | null; since: string | null }): void {
    if (dropped?.key !== key) return;
    const { entry } = dropped;
    dropped = null;
    entries.set(key, { ...entry, on: true, opened: ++seq });
    if (now && now.since !== entry.since) this.open(key, now.card, now.since);
    else changed();
  },
  /** The snackbar ended, or the person moved to another screen or person. */
  forget(): void { if (dropped) { dropped = null; changed(); } },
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

/** Why the last Save did not save: the first problem in form order, or the failure message. `stuck` is the list box whose text did not fit. Null: nothing to show (yet). */
export type SaveStop = 'bloodGroup' | ListKey | 'phone' | 'contact' | 'failed' | 'unsure';
export function whySaveStopped(stuck: ListKey | null, errors: EmergencyCardErrors | undefined, status: EmergencyEditState['status']): SaveStop | null {
  if (status === 'saving') return null;
  if (errors?.bloodGroup) return 'bloodGroup';
  if (stuck) return stuck;
  if (errors?.phone) return 'phone';
  if (errors?.contact) return 'contact';
  return status === 'idle' ? null : status;
}

/** Sign-out: everything typed goes. */
export function clearEmergencyDrafts(): void {
  entries.clear();
  saves.clear();
  pending.clear();
  unreadSaves.clear();
  dropped = null;
  lastAccount = null;
  clearedAt = seq;
  changed();
}
