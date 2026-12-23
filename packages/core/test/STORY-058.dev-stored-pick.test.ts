// STORY-058 (developer tests; security L1): when the withdrawn list cannot be read, a stored choice of a person without a sign-in is not shown: the own person is, and the list is asked once more.
import { describe, expect, it } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';
import { createPersonChoice, personChoicePort, type ChoicePerson, type PersonChoicePort, type SaveResult, type Stored } from '../src/person-choice.ts';

const ME = '00000000-0000-4000-8000-000000000001';
const TOKEN = `x.${btoa(JSON.stringify({ sub: ME }))}.x`;

/** The server as the app sees it: `m` is a person without a sign-in, `a` one with; `list` says how list-withdrawn-profiles answers, one entry per call (the last repeats). */
function server(list: Array<'fails' | 'none' | 'm'>) {
  let calls = 0;
  const profile = (id: string, account: string | null) => ({ id, full_name: `${id} Synthetic`, date_of_birth: '1960-01-01', account_id: account, managed_by: account ? null : ME, approved_at: '2026-01-01', relationship: null });
  const fetchFn = (async (url: string) => {
    if (url.includes('list-withdrawn')) {
      const answer = list[Math.min(calls++, list.length - 1)]!;
      return answer === 'fails' ? new Response('{}', { status: 500 }) : new Response(JSON.stringify({ profiles: answer === 'm' ? [{ profile_id: 'm' }] : [] }), { status: 200 });
    }
    const body = url.includes('/memberships') ? [{ account_id: ME, group_id: 'g', role: 'owner', own_profile_id: 'me' }]
      : url.includes('/profiles') ? [profile('me', ME), profile('a', 'other-account'), profile('m', null)]
        : [{ person_choice_profile_id: 'm', reports_choice_profile_id: 'm', reports_choice_everyone: false }];
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  const port = personChoicePort(createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn }), async () => TOKEN);
  return { port: { ...port, setPerson: async (): Promise<SaveResult> => 'saved' }, calls: () => calls };
}
const settle = () => new Promise((r) => setTimeout(r, 20));
const shown = (c: ReturnType<typeof createPersonChoice>) => (['home', 'trends', 'reports', 'doctor'] as const).map((t) => c.resolve(t).personId);

describe('STORY-058 a stored person while the withdrawn list cannot be read', () => {
  it('STORY-058 the own person is shown, with no "gone" message, and the list is asked once more only', async () => {
    const s = server(['fails']);
    const c = createPersonChoice(s.port);
    await c.load();
    expect(shown(c)).toEqual(['me', 'me', 'me', 'me']);
    expect(c.state().goneNotice).toBe(false);
    await settle();
    expect(s.calls()).toBe(2);
    expect(shown(c)[0]).toBe('me');
    expect(c.state().stored.person).toBe('m'); // nothing is written over: the choice comes back with the list
    c.dismissGone();
    expect(c.state().stored.person).toBe('m');
  });
  it('STORY-058 the second ask answers "not withdrawn": the stored person is shown again', async () => {
    const c = createPersonChoice(server(['fails', 'none']).port);
    await c.load();
    await settle();
    expect(shown(c)).toEqual(['m', 'm', 'm', 'm']);
  });
  it('STORY-058 the second ask answers "withdrawn": the own person, and the one "gone" message', async () => {
    const c = createPersonChoice(server(['fails', 'm']).port);
    await c.load();
    await settle();
    expect(shown(c)[0]).toBe('me');
    expect(c.state().goneNotice).toBe(true);
    expect(c.state().people.find((p) => p.id === 'm')?.withdrawn).toBe(true);
  });
  it('STORY-058 a pick made by the person is shown at once', async () => {
    const c = createPersonChoice(server(['fails']).port);
    await c.load();
    await settle();
    await c.pick('m');
    expect(shown(c)[0]).toBe('m');
  });
  it('STORY-058 reading the people again (the sheet opened) has the same rule, and asks once more', async () => {
    const s = server(['none', 'fails', 'none']);
    const c = createPersonChoice(s.port);
    await c.load();
    expect(shown(c)[0]).toBe('m');
    await c.refreshPeople();
    expect(shown(c)[0]).toBe('me');
    await settle();
    expect(s.calls()).toBe(3);
    expect(shown(c)[0]).toBe('m');
  });
  it('STORY-058 a failed list never un-withdraws a person already known as withdrawn', async () => {
    const c = createPersonChoice(server(['m', 'fails']).port);
    await c.load();
    await c.refreshPeople();
    await settle();
    expect(c.state().people.find((p) => p.id === 'm')?.withdrawn).toBe(true);
    expect(shown(c)[0]).toBe('me');
  });
});

describe('STORY-058 an answer that is older than what the person did since', () => {
  const people = (unconfirmed: boolean): ChoicePerson[] => [{ id: 'me', name: 'Me', age: 40, isYou: true }, { id: 'm', name: 'M', age: 70, ...(unconfirmed ? { unconfirmed: true } : {}) }];
  function held(setResult: SaveResult = 'saved') {
    const waits: Array<(p: ChoicePerson[]) => void> = [];
    const stored: Stored = { person: null, reports: null, reportsEveryone: false };
    const port: PersonChoicePort = { readPeople: () => new Promise((r) => { waits.push(r); }), readChoice: async () => stored, setPerson: async () => setResult, setEveryone: async () => 'saved', clearUnavailable: async () => true };
    return { port, waits };
  }
  async function loaded(setResult?: SaveResult) {
    const h = held(setResult);
    const c = createPersonChoice(h.port);
    const done = c.load(); h.waits[0]!(people(false)); await done;
    return { c, h };
  }
  it('STORY-058 a pick made while the people were being read again is not taken back by that read', async () => {
    const { c, h } = await loaded();
    const again = c.refreshPeople();
    await c.pick('m');
    h.waits[1]!(people(true)); await again;
    expect(c.resolve('home').personId).toBe('m');
  });
  it('STORY-058 a late second ask does not replace a newer read', async () => {
    const { c, h } = await loaded();
    const first = c.refreshPeople(); h.waits[1]!(people(true)); await first;
    const newer = c.refreshPeople(); h.waits[3]!([people(false)[0]!]); await newer;
    h.waits[2]!(people(false)); await settle();
    expect(c.state().people.map((p) => p.id)).toEqual(['me']);
  });
  it('STORY-058 a pick the server refuses leaves the held person held', async () => {
    const h = held('not_found');
    const c = createPersonChoice({ ...h.port, readChoice: async () => ({ person: 'm', reports: 'm', reportsEveryone: false }) });
    const done = c.load(); h.waits[0]!(people(true)); await done;
    await c.pick('m');
    expect(c.resolve('home').personId).toBe('me');
  });
});
