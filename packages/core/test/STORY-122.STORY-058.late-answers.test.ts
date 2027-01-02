// STORY-122 AC13 (STORY-058, STORY-014): an answer that comes late never changes whose results are on screen, nor puts one person's values under another person. Fake server, no network, made-up people.
import { describe, expect, it } from 'vitest';
import { createPersonChoice, type PersonChoicePort, type SaveResult, type Stored } from '../src/person-choice.ts';
import { createReview, type ReviewApi, type ReviewDoc, type ReviewValue, type ServerAnswer } from '../src/review/index.ts';

const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
function later<T>() { let done!: (v: T) => void; const answer = new Promise<T>((r) => { done = r; }); return { answer, done }; }

const people = [{ id: 'p-own', name: 'Olive Owner', age: 51, isYou: true }, { id: 'p-a', name: 'Anil Test', age: 41 }, { id: 'p-b', name: 'Bina Test', age: 76 }];
/** Every save waits until the test answers it; the server keeps what it accepted last. */
function slowChoice() {
  const server = { stored: { person: null, reports: null, reportsEveryone: false } as Stored };
  const saves: { to: string; done: (r: SaveResult) => void }[] = [];
  const save = (to: string, next: Stored) => { const l = later<SaveResult>(); saves.push({ to, done: (r) => { if (r === 'saved') server.stored = next; l.done(r); } }); return l.answer; };
  const port: PersonChoicePort = {
    readPeople: async () => people.map((p) => ({ ...p })),
    readChoice: async () => ({ ...server.stored }),
    setPerson: (id) => save(String(id), { person: id, reports: id, reportsEveryone: false }),
    setEveryone: (on) => save('everyone', { ...server.stored, reports: null, reportsEveryone: on }),
    clearUnavailable: async () => true,
  };
  return { port, server, saves };
}

describe('STORY-122 AC13 a late answer to an earlier choice of person', () => {
  it.each(['not_found', 'failed', 'unread'] as const)('STORY-122 AC13 the first save ends "%s" after a second person was chosen: the second one stays, and nothing is said about the first', async (late) => {
    const { port, saves } = slowChoice();
    const c = createPersonChoice(port);
    await c.load();
    void c.pick('p-a');
    void c.pick('p-b');
    expect(c.resolve('home').personId).toBe('p-b');
    saves[0]!.done(late);
    await settle();
    expect(c.resolve('home').personId).toBe('p-b');
    expect(c.resolve('reports').personId).toBe('p-b');
    expect(c.state()).toMatchObject({ goneNotice: false, notSaved: false, unsure: false });
  });
  it('STORY-122 AC13 the same when "Everyone" was chosen after the person', async () => {
    const { port, saves } = slowChoice();
    const c = createPersonChoice(port);
    await c.load();
    void c.pick('p-a');
    void c.pickEveryone();
    saves[0]!.done('not_found');
    await settle();
    expect(c.resolve('reports').everyone).toBe(true);
  });
  it('STORY-122 AC13 the account keeps the last choice: a save starts only when the one before it has ended, and one that is out of date is not sent', async () => {
    const { port, server, saves } = slowChoice();
    const c = createPersonChoice(port);
    await c.load();
    void c.pick('p-a');
    void c.pick('p-own');
    void c.pick('p-b');
    expect(saves.map((s) => s.to)).toEqual(['p-a']);
    saves[0]!.done('saved');
    await settle();
    expect(saves.map((s) => s.to)).toEqual(['p-a', 'p-b']);
    saves[1]!.done('saved');
    await settle();
    expect(server.stored.person).toBe('p-b');
    expect(c.resolve('home').personId).toBe('p-b');
  });
  it('STORY-122 AC13 a refusal of the last choice goes back to the last one the server took, not to one that it refused', async () => {
    const { port, saves } = slowChoice();
    const c = createPersonChoice(port);
    await c.load();
    void c.pick('p-a');
    void c.pick('p-b');
    saves[0]!.done('not_found');
    await settle();
    saves[1]!.done('not_found');
    await settle();
    expect(c.resolve('home').personId).toBe('p-own');
    expect(c.state().goneNotice).toBe(true);
  });
});

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = `${b64({ alg: 'none' })}.${b64({ sub: 'acct-1' })}.sig`;
const doc = (who: string): ReviewDoc => ({ id: `doc-${who}`, status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' });
const val = (who: string, n: number): ReviewValue => ({
  id: `${who}-${n}`, documentId: `doc-${who}`, profileId: who, pageNo: 1, bbox: [0.1, 0.1 + n / 100, 0.8, 0.03], rawText: 'Synthetic row', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL',
  valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: '150 - 199', refLow: 150, refHigh: 199, flag: null, origin: 'parser', status: 'pending',
});
function review() {
  const answer = later<ServerAnswer>();
  const loads: string[] = [];
  const api = {
    load: async (_t: string, who: string) => { loads.push(who); return { ok: true as const, values: [val(who, 1), val(who, 2)], docs: [doc(who)] }; },
    stillWaiting: async () => ({ ok: true as const, waiting: false }),
    answer: () => answer.answer,
    sign: async () => ({ ok: false as const }),
  };
  const store = createReview({ api: api as unknown as ReviewApi, token: async () => token, durationMs: () => 8000, startTimer: () => 0, clearTimer: () => undefined });
  return { store, answer, loads };
}

describe('STORY-122 AC13 "Values to check" when the person changes while an answer is being saved', () => {
  it('STORY-122 AC13 the earlier person\'s values are gone at once, not when the save ends', async () => {
    const { store, answer } = review();
    await store.load('p-a');
    store.start();
    store.answer('matches'); // held: load() sends it first, and the server is slow
    void store.load('p-b');
    expect(store.state()).toMatchObject({ status: 'loading', personId: 'p-b', visit: [], view: 'list', currentId: null });
    answer.done({ ok: true });
    await settle();
    expect(store.state()).toMatchObject({ status: 'ready', personId: 'p-b' });
    expect(store.state().visit.map((v) => v.profileId)).toEqual(['p-b', 'p-b']);
  });
  it('STORY-122 AC13 a load that waited does not take the place of a newer one', async () => {
    const { store, answer } = review();
    await store.load('p-a');
    store.start();
    store.answer('matches');
    void store.load('p-a'); // waits for the save
    void store.load('p-b'); // nothing is held now: it does not wait
    await settle();
    answer.done({ ok: true });
    await settle();
    expect(store.state()).toMatchObject({ status: 'ready', personId: 'p-b' });
  });
  it('STORY-122 AC13 an answer for the earlier person that could not be saved is not said to be the new person\'s', async () => {
    const { store, answer } = review();
    await store.load('p-a');
    store.start();
    store.answer('matches');
    void store.load('p-b');
    answer.done({ ok: false, kind: 'server' });
    await settle();
    expect(store.state()).toMatchObject({ status: 'ready', personId: 'p-b', lastFailed: false, problem: null });
    expect(store.state().visit).toHaveLength(2);
  });
});
