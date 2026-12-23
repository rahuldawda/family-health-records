// STORY-058 (developer tests; security L1): a stored person without a sign-in is shown only once the withdrawn list has been read. Until then nobody is shown (never somebody else's results in
// between): the list is asked once more, then the load fails as it does when the people cannot be read. Everybody else is shown without delay.
import { describe, expect, it } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';
import { createPersonChoice, personChoicePort, type ChoicePerson, type PersonChoicePort, type SaveResult, type Stored } from '../src/person-choice.ts';

const ME = '00000000-0000-4000-8000-000000000001';
const TOKEN = `x.${btoa(JSON.stringify({ sub: ME }))}.x`;

/** The server as the app sees it: `m` is a person without a sign-in, `a` one with; `list` says how list-withdrawn-profiles answers, one entry per call (the last repeats). */
function server(list: Array<'fails' | 'none' | 'm'>, stored: Partial<{ person: string; reports: string }> = {}) {
  let calls = 0;
  const profile = (id: string, account: string | null) => ({ id, full_name: `${id} Synthetic`, date_of_birth: '1960-01-01', account_id: account, managed_by: account ? null : ME, approved_at: '2026-01-01', relationship: null });
  const fetchFn = (async (url: string) => {
    if (url.includes('list-withdrawn')) {
      const answer = list[Math.min(calls++, list.length - 1)]!;
      return answer === 'fails' ? new Response('{}', { status: 500 }) : new Response(JSON.stringify({ profiles: answer === 'm' ? [{ profile_id: 'm' }] : [] }), { status: 200 });
    }
    const body = url.includes('/memberships') ? [{ account_id: ME, group_id: 'g', role: 'owner', own_profile_id: 'me' }]
      : url.includes('/profiles') ? [profile('me', ME), profile('a', 'other-account'), profile('m', null)]
        : [{ person_choice_profile_id: stored.person ?? 'm', reports_choice_profile_id: stored.reports ?? stored.person ?? 'm', reports_choice_everyone: false }];
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  const port = personChoicePort(createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn }), async () => TOKEN);
  return { port: { ...port, setPerson: async (): Promise<SaveResult> => 'saved' }, calls: () => calls };
}
const settle = () => new Promise((r) => setTimeout(r, 20));
type Choice = ReturnType<typeof createPersonChoice>;
const shown = (c: Choice) => (['home', 'trends', 'reports', 'doctor'] as const).map((t) => c.resolve(t).personId);
/** Every state a screen could have drawn: who Home and Reports would show (null while not ready) and whether anything of `m` was in it. */
function record(c: Choice) {
  const seen: Array<{ status: string; home: string | null; reports: string | null; m: boolean }> = [];
  c.subscribe(() => { const s = c.state(); const ready = s.status === 'ready'; seen.push({ status: s.status, home: ready ? c.resolve('home').personId : null, reports: ready ? c.resolve('reports').personId : null, m: JSON.stringify(s.people).includes('m Synthetic') }); });
  return seen;
}

describe('STORY-058 the stored person needs the withdrawn list and it cannot be read', () => {
  it('STORY-058 at no point does the resolved person change from own to the stored one without a loading state', async () => {
    for (const answers of [['fails', 'none'], ['fails', 'fails']] as const) {
      const c = createPersonChoice(server([...answers]).port);
      const seen = record(c);
      await c.load();
      await settle();
      expect(seen.map((x) => x.home).filter((x) => x !== null && x !== 'm'), answers.join()).toEqual([]);
      expect(seen.map((x) => x.reports).filter((x) => x !== null && x !== 'm'), answers.join()).toEqual([]);
    }
  });
  it('STORY-058 it stays loading, asks once more by itself, and then shows that person', async () => {
    const s = server(['fails', 'none']);
    const c = createPersonChoice(s.port);
    const seen = record(c);
    await c.load();
    expect(s.calls()).toBe(2);
    expect(seen.map((x) => x.status)).toEqual(['loading', 'ready']);
    expect(shown(c)).toEqual(['m', 'm', 'm', 'm']);
  });
  it('STORY-058 withdrawn on the second ask: "gone", with nothing of another person before it', async () => {
    const c = createPersonChoice(server(['fails', 'm']).port);
    const seen = record(c);
    await c.load();
    expect(seen.map((x) => x.status)).toEqual(['loading', 'ready']);
    expect(shown(c)[0]).toBe('me');
    expect(c.state().goneNotice).toBe(true);
  });
  it('STORY-058 failing twice is the same error as when the people cannot be read, with nothing of the held person, and "Try again" brings them', async () => {
    const s = server(['fails', 'fails', 'none']);
    const c = createPersonChoice(s.port);
    const seen = record(c);
    await c.load();
    await settle();
    expect(s.calls()).toBe(2);
    expect(c.state().status).toBe('error');
    expect(c.state().people).toEqual([]);
    expect(seen.some((x) => x.m)).toBe(false);
    await c.load();
    expect(shown(c)[0]).toBe('m');
  });
  it('STORY-058 the Reports person alone is held in the same way', async () => {
    const c = createPersonChoice(server(['fails'], { person: 'me', reports: 'm' }).port);
    await c.load();
    expect(c.state().status).toBe('error');
  });
});

describe('STORY-058 the stored person does not need the withdrawn list', () => {
  it.each(['me', 'a'])('STORY-058 %s is shown without delay; the list is asked again in the background and then marks the sheet', async (id) => {
    const s = server(['fails', 'm'], { person: id });
    const c = createPersonChoice(s.port);
    const seen = record(c);
    await c.load();
    expect(seen.map((x) => x.status).slice(0, 2)).toEqual(['loading', 'ready']);
    expect(shown(c)[0]).toBe(id);
    await settle();
    expect(s.calls()).toBe(2);
    expect(shown(c)[0]).toBe(id);
    expect(c.state().people.find((p) => p.id === 'm')?.withdrawn).toBe(true);
    expect(c.state().goneNotice).toBe(false);
  });
});

describe('STORY-058 reading the people again, with a person on screen', () => {
  it('STORY-058 a failed withdrawn list keeps them there', async () => {
    const c = createPersonChoice(server(['none', 'fails']).port);
    await c.load();
    const seen = record(c);
    await c.refreshPeople();
    await settle();
    expect(seen.every((x) => x.home === 'm' && x.status === 'ready')).toBe(true);
  });
  it('STORY-058 a failed list never un-withdraws a person already known as withdrawn', async () => {
    const c = createPersonChoice(server(['m', 'fails']).port);
    await c.load();
    await c.refreshPeople();
    await settle();
    expect(c.state().people.find((p) => p.id === 'm')?.withdrawn).toBe(true);
    expect(shown(c)[0]).toBe('me');
  });
  it('STORY-058 a pick made by the person is shown at once, list or no list', async () => {
    const c = createPersonChoice(server(['fails'], { person: 'me' }).port);
    await c.load();
    await c.pick('m');
    expect(shown(c)[0]).toBe('m');
  });
});

describe('STORY-058 an answer that is older than a newer read', () => {
  const me: ChoicePerson = { id: 'me', name: 'Me', age: 40, isYou: true };
  const m = (unconfirmed: boolean): ChoicePerson => ({ id: 'm', name: 'M', age: 70, ...(unconfirmed ? { unconfirmed: true } : {}) });
  it('STORY-058 a late second ask does not replace a newer read', async () => {
    const waits: Array<(p: ChoicePerson[]) => void> = [];
    const stored: Stored = { person: null, reports: null, reportsEveryone: false };
    const port: PersonChoicePort = { readPeople: () => new Promise((r) => { waits.push(r); }), readChoice: async () => stored, setPerson: async () => 'saved', setEveryone: async () => 'saved', clearUnavailable: async () => true };
    const c = createPersonChoice(port);
    const done = c.load(); waits[0]!([me, m(false)]); await done;
    const first = c.refreshPeople(); waits[1]!([me, m(true)]); await first;
    const newer = c.refreshPeople(); waits[3]!([me]); await newer;
    waits[2]!([me, m(false)]); await settle();
    expect(c.state().people.map((p) => p.id)).toEqual(['me']);
  });
});

describe('STORY-058 the shown person is found withdrawn when the people are read again (the sheet opens)', () => {
  for (const [name, stored] of [['the shared person', { person: 'm' }], ['the Reports person', { person: 'a', reports: 'm' }]] as const) {
    it(`STORY-058 ${name}: the change to the own results comes with "gone", never silently`, async () => {
      const c = createPersonChoice(server(['none', 'm'], stored).port);
      await c.load();
      expect(c.state().goneNotice).toBe(false);
      const tab = stored.person === 'm' ? 'home' : 'reports';
      expect(c.resolve(tab).personId).toBe('m');
      let switchedSilently = false;
      c.subscribe(() => { if (c.resolve(tab).personId !== 'm' && !c.state().goneNotice) switchedSilently = true; });
      await c.refreshPeople();
      expect(c.resolve(tab).personId).toBe('me');
      expect(c.state().goneNotice).toBe(true);
      expect(switchedSilently).toBe(false);
    });
  }
  it('STORY-058 somebody who was not shown is withdrawn: no "gone"', async () => {
    const c = createPersonChoice(server(['none', 'm'], { person: 'a' }).port);
    await c.load();
    await c.refreshPeople();
    expect(c.state().goneNotice).toBe(false);
  });
});
