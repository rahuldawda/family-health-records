// STORY-058 (S5-B4): the controller behind the person button: the "gone" message is shown once (the stale ids are dropped from the account when it is dismissed),
// and a pick the server refuses puts the earlier choice back. Fake port, no network.
import { describe, expect, it } from 'vitest';
import { createPersonChoice, type PersonChoicePort, type SaveResult, type Stored } from '../src/person-choice.ts';

const people = [{ id: 'p-m', name: 'Mina Member', age: 41, isYou: true }, { id: 'p-o', name: 'Olive Owner', age: 51 }, { id: 'p-x', name: 'Xavier Xtra', age: 76 }];
function fake(stored: Stored, o: { set?: SaveResult } = {}) {
  const server = { stored: { ...stored }, cleared: 0 };
  const port: PersonChoicePort = {
    readPeople: async () => people.map((p) => ({ ...p })),
    readChoice: async () => ({ ...server.stored }),
    setPerson: async (id) => { if (o.set && o.set !== 'saved') return o.set; server.stored = { person: id, reports: id, reportsEveryone: false }; return 'saved'; },
    setEveryone: async () => 'saved',
    // The server nulls only ids that cannot be chosen; the fake knows only p-gone is one.
    clearUnavailable: async () => { server.cleared++; const k = (v: string | null) => (v === 'p-gone' ? null : v); server.stored = { ...server.stored, person: k(server.stored.person), reports: k(server.stored.reports) }; return true; },
  };
  return { port, server };
}

describe('STORY-058 the "gone" message is shown once', () => {
  it('STORY-058 a stored person who is gone shows the message; after Dismiss the stale id is cleared on the server and a reload shows no message', async () => {
    const { port, server } = fake({ person: 'p-gone', reports: 'p-gone', reportsEveryone: false });
    const first = createPersonChoice(port);
    await first.load();
    expect(first.state().goneNotice).toBe(true);
    expect(first.resolve('home').personId).toBe('p-m');
    first.dismissGone();
    await Promise.resolve();
    expect(server.cleared).toBe(1);
    expect(first.state().goneNotice).toBe(false);
    const second = createPersonChoice(port);
    await second.load();
    expect(second.state().goneNotice).toBe(false);
    expect(second.resolve('home')).toEqual({ personId: 'p-m', everyone: false, gone: false });
  });
  it('STORY-058 dismissing with nothing gone writes nothing', async () => {
    const { port, server } = fake({ person: 'p-x', reports: 'p-x', reportsEveryone: false });
    const c = createPersonChoice(port);
    await c.load();
    c.dismissGone();
    expect(server.cleared).toBe(0);
  });
  it('STORY-058 Everyone stays after the stale ids are cleared', async () => {
    const { port } = fake({ person: 'p-gone', reports: null, reportsEveryone: true });
    const c = createPersonChoice(port);
    await c.load();
    c.dismissGone();
    expect(c.state().stored.reportsEveryone).toBe(true);
  });
});

describe('STORY-058 a pick the server refuses', () => {
  it('STORY-058 not_found puts the earlier choice back and shows "gone"; no "not saved"', async () => {
    const { port } = fake({ person: 'p-o', reports: 'p-o', reportsEveryone: false }, { set: 'not_found' });
    const c = createPersonChoice(port);
    await c.load();
    await c.pick('p-x');
    expect(c.state().stored).toEqual({ person: 'p-o', reports: 'p-o', reportsEveryone: false });
    expect(c.state().goneNotice).toBe(true);
    expect(c.state().notSaved).toBe(false);
  });
  it('STORY-058 an offline or failed save keeps the switch for this session and shows "not saved"', async () => {
    const { port } = fake({ person: 'p-o', reports: 'p-o', reportsEveryone: false }, { set: 'failed' });
    const c = createPersonChoice(port);
    await c.load();
    await c.pick('p-x');
    expect(c.resolve('home').personId).toBe('p-x');
    expect(c.state().notSaved).toBe(true);
    expect(c.state().goneNotice).toBe(false);
  });
});
