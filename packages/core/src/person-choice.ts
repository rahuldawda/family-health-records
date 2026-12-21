// "Whose reports?" (S5-B4, STORY-058): which person Home, Trends and Show Doctor show, and what Reports shows (a person or "Everyone"). Pure rules plus one
// controller over an injected port, so the web and Android apps share them. The server decides who is listed (RLS); the stored choice is only a hint: an id
// that is not in the list falls back to the signed-in person's own person, whatever the cause (hidden, withdrawn, left, removed), and no name is kept for it.
// Nothing here logs, and nothing about a person is written to the device.
import { accountIdFromToken } from './account-id.ts';
import { buildFamily } from './family-view.ts';
import { todayInIndia } from './age.ts';
import type { FamilyApi } from './family-api.ts';

export interface ChoicePerson { id: string; name: string; age: number; isYou?: boolean; waiting?: boolean; withdrawn?: boolean }
export type ChoiceTab = 'home' | 'reports' | 'trends' | 'doctor';
/** What the account stores: the person for Home, Trends and Show Doctor; the Reports person; and whether Reports shows Everyone. */
export interface StoredChoice { home: string | null; reports: string | null; everyone: boolean }
export const NO_CHOICE: StoredChoice = { home: null, reports: null, everyone: false };

export interface ResolvedChoice {
  /** The person shown. On Reports with Everyone this is the last single person (the one Trends shows). Null only when the list is empty. */
  personId: string | null;
  everyone: boolean;
  /** A stored id is not in the list any more (any cause). */
  gone: boolean;
  /** At least two people can be chosen. */
  showButton: boolean;
}

/** The people who can be chosen: not a child waiting for approval, not a managed adult whose consent is withdrawn. Own person first; nothing else is added or removed. */
export function choosablePeople(people: readonly ChoicePerson[]): ChoicePerson[] {
  const ok = people.filter((p) => !p.waiting && !p.withdrawn);
  return [...ok.filter((p) => p.isYou), ...ok.filter((p) => !p.isYou)];
}

export function resolveChoice(i: { people: readonly ChoicePerson[]; stored: StoredChoice; tab: ChoiceTab }): ResolvedChoice {
  const ok = choosablePeople(i.people);
  const showButton = ok.length >= 2;
  const own = ok.find((p) => p.isYou)?.id ?? ok[0]?.id ?? null;
  const has = (id: string | null): id is string => id !== null && ok.some((p) => p.id === id);
  const homeGone = i.stored.home !== null && !has(i.stored.home);
  const reportsGone = i.stored.reports !== null && !has(i.stored.reports);
  const home = has(i.stored.home) ? i.stored.home : own;
  const gone = homeGone || reportsGone;
  // A stored Everyone is not "gone"; it is dropped silently when the family shrinks to one choosable person.
  const everyone = i.tab === 'reports' && i.stored.everyone && showButton;
  if (i.tab === 'reports') {
    // Falling back goes to the own person on every tab, so the one message is true everywhere.
    const reports = reportsGone || homeGone ? own : has(i.stored.reports) ? i.stored.reports : home;
    return { personId: everyone ? home : reports, everyone, gone, showButton };
  }
  return { personId: homeGone || reportsGone ? own : home, everyone: false, gone, showButton };
}

export interface PersonChoicePort {
  /** The people the server lists for the caller (own first is not assumed). Null when they could not be read. */
  readPeople(): Promise<ChoicePerson[] | null>;
  readChoice(): Promise<StoredChoice | null>;
  /** A single-person pick sets both stored choices and turns Everyone off; null clears both. False when it was not saved. */
  setPerson(id: string | null): Promise<boolean>;
  /** Reports only. */
  setEveryone(on: boolean): Promise<boolean>;
}

export interface PersonChoiceState {
  status: 'loading' | 'ready' | 'error';
  people: ChoicePerson[];
  stored: StoredChoice;
  /** The one "person gone" message is due (until dismissed). */
  goneNotice: boolean;
  /** The last pick could not be saved: it holds for this session only. */
  notSaved: boolean;
  /** A refresh of the people (the sheet opened) is running or failed. */
  refresh: 'idle' | 'loading' | 'failed';
}

export function createPersonChoice(port: PersonChoicePort) {
  let state: PersonChoiceState = { status: 'loading', people: [], stored: NO_CHOICE, goneNotice: false, notSaved: false, refresh: 'idle' };
  const listeners = new Set<() => void>();
  let seq = 0;
  const set = (next: Partial<PersonChoiceState>) => { state = { ...state, ...next }; for (const l of [...listeners]) l(); };
  const safe = async <T,>(fn: () => Promise<T>, otherwise: T): Promise<T> => { try { return await fn(); } catch { return otherwise; } };

  async function load(): Promise<void> {
    const mine = ++seq;
    set({ status: 'loading' });
    const [people, stored] = await Promise.all([safe(() => port.readPeople(), null), safe(() => port.readChoice(), null)]);
    if (mine !== seq) return;
    if (!people || !stored) { set({ status: 'error' }); return; }
    const home = resolveChoice({ people, stored, tab: 'home' });
    const everyoneKept = stored.everyone && home.showButton;
    set({ status: 'ready', people, stored: { ...stored, everyone: everyoneKept }, goneNotice: home.gone, notSaved: false });
    // A stale id is dropped from the account once, so the message is shown once and not on every load (best effort; a failure is tried again next load).
    if (home.gone) {
      void (async () => {
        if (await safe(() => port.setPerson(null), false) && everyoneKept) await safe(() => port.setEveryone(true), false);
      })();
      set({ stored: { home: null, reports: null, everyone: everyoneKept } });
    }
  }

  return {
    state: (): PersonChoiceState => state,
    subscribe(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; },
    load,
    /** Reads the people again (the sheet opened). Known people stay on screen; a failure leaves them as they were. */
    async refreshPeople(): Promise<void> {
      if (state.status !== 'ready') return;
      set({ refresh: 'loading' });
      const people = await safe(() => port.readPeople(), null);
      if (!people) { set({ refresh: 'failed' }); return; }
      set({ people, refresh: 'idle' });
    },
    /** A single person, from any tab: both stored choices become that person. The tab switches at once; a failed save only says so. */
    async pick(id: string): Promise<void> {
      if (state.status !== 'ready') return;
      set({ stored: { home: id, reports: id, everyone: false }, notSaved: false, goneNotice: false });
      const ok = await safe(() => port.setPerson(id), false);
      if (!ok) set({ notSaved: true });
    },
    /** "Everyone", Reports only: the other stored choice stays as it was. */
    async pickEveryone(): Promise<void> {
      if (state.status !== 'ready') return;
      set({ stored: { ...state.stored, reports: null, everyone: true }, notSaved: false, goneNotice: false });
      const ok = await safe(() => port.setEveryone(true), false);
      if (!ok) set({ notSaved: true });
    },
    dismissGone(): void { if (state.goneNotice) set({ goneNotice: false }); },
    resolve(tab: ChoiceTab): ResolvedChoice { return resolveChoice({ people: state.people, stored: state.stored, tab }); },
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
      const withdrawn = new Set(gone && gone.ok ? gone.withdrawn.map((w) => w.profileId) : []);
      return fam.people.map((p) => ({ id: p.id, name: p.name, age: p.age, isYou: p.isYou, waiting: p.waiting, withdrawn: p.withdrawn || withdrawn.has(p.id) || undefined }));
    },
    async readChoice() {
      const token = await getToken();
      const me = token ? accountIdFromToken(token) : null;
      return token && me ? api.readPersonChoice(token, me) : null;
    },
    async setPerson(id) { const token = await getToken(); return token ? api.setPersonChoice(token, id) : false; },
    async setEveryone(on) { const token = await getToken(); return token ? api.setReportsEveryone(token, on) : false; },
  };
}
