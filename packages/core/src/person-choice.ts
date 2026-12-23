// "Whose reports?" (S5-B4, STORY-058): which person Home, Trends and Show Doctor show, and what Reports shows (a person or "Everyone"). Pure rules plus one
// controller over an injected port, so the web and Android apps share them. The server decides who is listed (RLS); the stored choice is only a hint: an id
// that is not in the list falls back to the signed-in person's own person, whatever the cause (hidden, withdrawn, left, removed), and no name is kept for it.
// Nothing here logs, and nothing about a person is written to the device.
import { accountIdFromToken } from './account-id.ts';
import { buildFamily } from './family-view.ts';
import { todayInIndia } from './age.ts';
import type { FamilyApi } from './family-api.ts';

export interface ChoicePerson { id: string; name: string; age: number; isYou?: boolean; waiting?: boolean; withdrawn?: boolean; /** No sign-in, and the list of withdrawn people could not be read: a stored choice of them is not shown. */ unconfirmed?: boolean }
export type ChoiceTab = 'home' | 'reports' | 'trends' | 'doctor';
/** What the account stores: the person for Home, Trends and Show Doctor; the Reports person; and whether Reports shows Everyone. */
export interface Stored { person: string | null; reports: string | null; reportsEveryone: boolean }
export const NO_CHOICE: Stored = { person: null, reports: null, reportsEveryone: false };
export type Pick = { kind: 'person'; id: string } | { kind: 'everyone' };

export interface ResolvedChoice {
  /** The person shown. Null only when "Everyone" is chosen on Reports. */
  personId: string | null;
  everyone: boolean;
  /** The stored id for this tab is not in the list (or is listed but cannot be chosen), whatever the cause. */
  gone: boolean;
}

/** The people who can be chosen: not a child waiting for approval, not a managed adult whose consent is withdrawn. Own person first, the rest in the order given. Pure. */
export function choosablePeople<T extends ChoicePerson>(people: readonly T[]): T[] {
  const ok = people.filter((p) => !p.waiting && !p.withdrawn);
  return [...ok.filter((p) => p.isYou), ...ok.filter((p) => !p.isYou)];
}

/** At least two people can be chosen (a family of one, or one adult plus a waiting child, has nobody to switch to). */
export const showPersonButton = (people: readonly ChoicePerson[]): boolean => choosablePeople(people).length >= 2;

/** What a stored choice means on a tab. An id that is not choosable falls back to the own person on every tab, with no hint why. A stored Everyone is not "gone"; it is dropped silently when the family shrinks to one. */
export function resolveChoice(i: { people: readonly ChoicePerson[]; stored: Stored; tab: ChoiceTab; ownId: string | null }): ResolvedChoice {
  const ok = choosablePeople(i.people);
  const has = (id: string | null): id is string => id !== null && ok.some((p) => p.id === id);
  const own = i.ownId ?? ok[0]?.id ?? null;
  // held back, not gone: nothing is said and the stored choice stays
  const held = (id: string): boolean => ok.some((p) => p.id === id && p.unconfirmed === true);
  const single = (id: string | null): { personId: string | null; gone: boolean } => (id === null ? { personId: own, gone: false } : has(id) ? { personId: held(id) ? own : id, gone: false } : { personId: own, gone: true });
  if (i.tab === 'reports') {
    if (i.stored.reportsEveryone && ok.length >= 2) return { personId: null, everyone: true, gone: false };
    // Reports follows the Reports person, else the shared person.
    return { ...single(i.stored.reports ?? i.stored.person), everyone: false };
  }
  return { ...single(i.stored.person), everyone: false };
}

/** The one pick rule: a single person, from any tab, sets both stored choices and turns Everyone off; Everyone sets the Reports choice only. */
export function applyPick(stored: Stored, pick: Pick): Stored {
  return pick.kind === 'person' ? { person: pick.id, reports: pick.id, reportsEveryone: false } : { person: stored.person, reports: null, reportsEveryone: true };
}

/** How long the "person gone" message stays: 8 seconds, 15 with a screen reader on. */
export const goneDismissMs = (screenReaderOn: boolean): number => (screenReaderOn ? 15_000 : 8_000);

/** `not_found`: the server says that person cannot be chosen (any cause); `failed`: offline or a server error. */
export type SaveResult = 'saved' | 'not_found' | 'failed';

export interface PersonChoicePort {
  /** The people the server lists for the caller (own first is not assumed). Null when they could not be read. */
  readPeople(): Promise<ChoicePerson[] | null>;
  readChoice(): Promise<Stored | null>;
  /** A single-person pick sets both stored choices and turns Everyone off; null clears both. False when it was not saved. */
  setPerson(id: string | null): Promise<SaveResult>;
  /** Reports only. */
  setEveryone(on: boolean): Promise<SaveResult>;
  /** Drops the stored ids the caller can no longer choose (never Everyone). Best effort. */
  clearUnavailable(): Promise<boolean>;
}

export interface PersonChoiceState {
  status: 'loading' | 'ready' | 'error';
  /** What the server listed, own person first. */
  people: ChoicePerson[];
  ownId: string | null;
  stored: Stored;
  /** The one "person gone" message is due (until dismissed). */
  goneNotice: boolean;
  /** The last pick could not be saved: it holds for this session only. */
  notSaved: boolean;
  /** A refresh of the people (the sheet opened) is running or failed. */
  refresh: 'idle' | 'loading' | 'failed';
}

const ownFirst = (people: ChoicePerson[]): ChoicePerson[] => [...people.filter((p) => p.isYou), ...people.filter((p) => !p.isYou)];

export function createPersonChoice(port: PersonChoicePort) {
  let state: PersonChoiceState = { status: 'loading', people: [], ownId: null, stored: NO_CHOICE, goneNotice: false, notSaved: false, refresh: 'idle' };
  const listeners = new Set<() => void>();
  let seq = 0;
  let pickedWhileReading: string | null = null;
  const set = (next: Partial<PersonChoiceState>) => { state = { ...state, ...next }; for (const l of [...listeners]) l(); };
  const safe = async <T,>(fn: () => Promise<T>, otherwise: T): Promise<T> => { try { return await fn(); } catch { return otherwise; } };
  const resolve = (tab: ChoiceTab): ResolvedChoice => resolveChoice({ people: state.people, stored: state.stored, tab, ownId: state.ownId });

  /** The people and the stored choice load together; either failing is one error with one retry. */
  async function load(): Promise<void> {
    const mine = ++seq;
    set({ status: 'loading', refresh: 'idle' });
    const [list, stored] = await Promise.all([safe(() => port.readPeople(), null), safe(() => port.readChoice(), null)]);
    if (mine !== seq) return;
    if (!list || !stored) { set({ status: 'error' }); return; }
    const people = ownFirst(list);
    const ownId = people.find((p) => p.isYou)?.id ?? null;
    const gone = (['home', 'reports'] as const).some((tab) => resolveChoice({ people, stored, tab, ownId }).gone);
    set({ status: 'ready', people, ownId, stored, goneNotice: gone, notSaved: false });
    if (people.some((p) => p.unconfirmed)) void askAgain(mine);
  }

  /** The withdrawn list could not be read: ask once more, in the background. Only a complete answer, to the latest read, is used. */
  async function askAgain(mine: number): Promise<void> {
    const list = await safe(() => port.readPeople(), null);
    if (mine !== seq || !list || list.some((p) => p.unconfirmed)) return;
    const people = ownFirst(list);
    const gone = (['home', 'reports'] as const).some((tab) => resolveChoice({ people, stored: state.stored, tab, ownId: state.ownId }).gone);
    set({ people, goneNotice: state.goneNotice || gone });
  }

  /** Reads the people again (the sheet opened). Known people stay on screen; a failure leaves them as they were. */
  async function refreshPeople(): Promise<void> {
    if (state.status !== 'ready') return;
    const mine = ++seq;
    pickedWhileReading = null;
    set({ refresh: 'loading' });
    const list = await safe(() => port.readPeople(), null);
    if (mine !== seq) return;
    if (!list) { set({ refresh: 'failed' }); return; }
    // a failed withdrawn list never un-withdraws anyone already known; a pick made after this read began is newer than it
    const known = new Set(state.people.filter((p) => p.withdrawn).map((p) => p.id));
    const people = ownFirst(list).map((p) => (!p.unconfirmed ? p : known.has(p.id) ? { ...p, withdrawn: true } : p.id === pickedWhileReading ? { ...p, unconfirmed: undefined } : p));
    set({ people, refresh: 'idle' });
    if (people.some((p) => p.unconfirmed)) void askAgain(mine);
  }

  return {
    state: (): PersonChoiceState => state,
    subscribe(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; },
    load,
    refreshPeople,
    /** A single person, from any tab: both stored choices become that person. The tab switches at once. If the server says the person cannot be chosen, the earlier choice is put back and "gone" is shown; if it was only offline or failed, the switch holds for this session and "not saved" shows. */
    async pick(id: string): Promise<void> {
      if (state.status !== 'ready') return;
      const before = state.stored;
      const wasHeld = state.people.some((p) => p.id === id && p.unconfirmed);
      const holding = (on: boolean) => state.people.map((p) => (p.id === id ? { ...p, unconfirmed: on || undefined } : p));
      pickedWhileReading = id;
      // the person's own pick is shown at once, whatever a failed withdrawn list held back
      set({ stored: applyPick(before, { kind: 'person', id }), notSaved: false, goneNotice: false, ...(wasHeld ? { people: holding(false) } : {}) });
      const r = await safe<SaveResult>(() => port.setPerson(id), 'failed');
      if (r === 'not_found') {
        pickedWhileReading = null;
        set({ stored: before, goneNotice: true, ...(wasHeld ? { people: holding(true) } : {}) });
        void refreshPeople();
      } else if (r === 'failed') set({ notSaved: true });
    },
    /** "Everyone", Reports only: the other stored choice stays as it was. */
    async pickEveryone(): Promise<void> {
      if (state.status !== 'ready') return;
      const before = state.stored;
      set({ stored: applyPick(before, { kind: 'everyone' }), notSaved: false, goneNotice: false });
      const r = await safe<SaveResult>(() => port.setEveryone(true), 'failed');
      if (r === 'not_found') set({ stored: before });
      if (r !== 'saved') set({ notSaved: true });
    },
    /** The "gone" message was dismissed or timed out: the stale ids are dropped from the account (Everyone untouched) and the fallback is the own person, so it is shown once. */
    dismissGone(): void {
      if (!state.goneNotice) return;
      const ok = (id: string | null) => (id !== null && state.people.some((p) => p.id === id && !p.waiting && !p.withdrawn) ? id : null);
      set({ goneNotice: false, stored: { person: ok(state.stored.person), reports: ok(state.stored.reports), reportsEveryone: state.stored.reportsEveryone } });
      void safe(() => port.clearUnavailable(), false);
    },
    resolve,
  };
}
export type PersonChoiceController = ReturnType<typeof createPersonChoice>;

/** The port over the app's API and the signed-in person's token. `withdrawn` profiles come from the server's own list. */
export function personChoicePort(api: FamilyApi, getToken: () => Promise<string | null>): PersonChoicePort {
  return {
    async readPeople() {
      const token = await getToken();
      const me = token ? accountIdFromToken(token) : null;
      const r = token && me ? await api.loadFamilyRows(token) : null;
      const fam = r && r.ok && me ? buildFamily(r, me, todayInIndia(new Date())) : null;
      if (!token || !fam) return null;
      const gone = fam.people.some((p) => !p.hasSignIn) ? await api.listWithdrawn(token) : null;
      const listFailed = gone !== null && !gone.ok;
      const withdrawn = new Set(gone && gone.ok ? gone.withdrawn.map((w) => w.profileId) : []);
      return fam.people.map((p) => ({ id: p.id, name: p.name, age: p.age, isYou: p.isYou, waiting: p.waiting, withdrawn: p.withdrawn || withdrawn.has(p.id) || undefined, ...(listFailed && !p.hasSignIn ? { unconfirmed: true } : {}) }));
    },
    async readChoice() {
      const token = await getToken();
      const me = token ? accountIdFromToken(token) : null;
      return token && me ? api.readPersonChoice(token, me) : null;
    },
    async setPerson(id) { const token = await getToken(); return token ? api.setPersonChoice(token, id) : 'failed'; },
    async setEveryone(on) { const token = await getToken(); return token ? api.setReportsEveryone(token, on) : 'failed'; },
    async clearUnavailable() { const token = await getToken(); return token ? api.clearUnavailableChoices(token) : false; },
  };
}
