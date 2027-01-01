// STORY-087 AC13 (owner decision OD-049, 1 Jan 2027): a person whose consent is withdrawn is in no new copy of the family's records. Modules: packages/core/src/export/index.ts (the rule, for both apps)
// and sources.ts (the server's list). Synthetic people and values only. Fakes: helpers/export-world.ts.
import { describe, expect, it } from 'vitest';
import { runExport } from '../src/export/index.ts';
import { createExportSource, createSignExport } from '../src/export/sources.ts';
import { A, buildWorld, G1, ID, jsonAt, makePorts, NAMES, P, paths } from './helpers/export-world.ts';

type List = () => Promise<string[]>;
const content = (value: string) => ({ value_original: value, unit_original: 'mg/dL', marker_code: '13457-7', flag: null, verification_status: 'confirmed', doc_type: 'lab_report', doc_date: '2025-11-30' });
const change = (n: number, profile: string, value: string) => ({ id: ID('c9', n), at: '2026-12-15T10:00:00+00:00', profile_id: profile, actor_account_id: A.owner, action: 'correct_reading', before: content(value), after: content('1'), reason_code: 'read_wrong', reason: null, erased_at: null });
const card = (profile: string, contact: string) => ({ profile_id: profile, blood_group: 'O+', allergies: [], conditions: [], medicines: [], contact_name: contact, contact_relationship: 'Sister', contact_phone: '+91 90000 00000', contact_told_at: null, updated_at: '2026-12-21T09:00:00Z' });

/** P.managed (Xavier Xtra) has reports, values, a correction, a card and activity of every kind. `list` is the server's list of withdrawn people, asked each time. */
function world(list: List, o: Parameters<typeof makePorts>[2] = {}) {
  const w = buildWorld();
  const entry = (n: number, over: object) => ({ id: ID('a9', n), group_id: G1, actor_account_id: A.owner, action: 'consent_withdraw', at: '2026-12-18T10:00:00Z', profile_id: null, document_id: null, target_account_id: null, ...over });
  w.activity.push(entry(80, { profile_id: P.managed, consent_record_id: ID('c8', 1) }), entry(81, { action: 'view', document_id: ID('d0', 3) }));
  const made = makePorts(w, A.owner, o);
  let asked = 0;
  const source = Object.assign(made.ports.source, {
    emergencyCards: async () => [card(P.managed, 'Contact of Xavier'), card(P.owner, 'Contact of Olive')],
    changeHistory: async () => [change(1, P.managed, '98765'), change(2, P.member, '4321')],
    withdrawnProfiles: async () => { asked += 1; return list(); },
  });
  return { ...made, w, ports: { ...made.ports, source }, asked: () => asked };
}
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
const text = (t: Parameters<typeof paths>[0]) => t.written.map((x) => `${x.path}\n${x.text ?? ''}`).join('\n');

describe('STORY-087 AC13 a person whose consent is withdrawn is not in the family copy', () => {
  it('STORY-087 AC13 nothing of them is in it: no name, id, report, file, value, correction, card, contact or activity; everybody else is complete', async () => {
    const x = world(async () => [P.managed]);
    await runExport('family', x.ports as never);
    const all = text(x.trace);
    for (const gone of [P.managed, NAMES[P.managed]!, 'Xavier', ID('d0', 3), ID('d0', 4), ID('f0', 4), '98765', ID('a9', 2), ID('a9', 80), ID('a9', 81), ID('c8', 1)]) expect(all, gone).not.toContain(gone);
    expect(ids(jsonAt(x.trace, 'profiles.json')).sort()).toEqual([P.owner, P.caregiver, P.member, P.viewer].sort());
    expect(ids(jsonAt(x.trace, 'documents.json')).sort()).toEqual([ID('d0', 1), ID('d0', 2), ID('d0', 5), ID('d0', 7)]);
    expect(ids(jsonAt(x.trace, 'lab_values.json')).sort()).toEqual(ids(x.w.values.filter((v) => v.profile_id !== P.managed)).sort());
    expect(jsonAt(x.trace, 'emergency_cards.json').map((c: { profile_id: string }) => c.profile_id)).toEqual([P.owner]);
    expect(jsonAt(x.trace, 'corrections.json').map((c: { person: string }) => c.person)).toEqual([NAMES[P.member]]);
    const docsOfX = [ID('d0', 3), ID('d0', 4)];
    expect(ids(jsonAt(x.trace, 'activity.json')).sort()).toEqual(ids(x.w.activity.filter((a) => a.profile_id !== P.managed && !docsOfX.includes(a.document_id ?? ''))).sort());
    expect(x.trace.closed).toBe(true);
  });
  it('STORY-087 AC13 OD-050 README.txt says so in the words the owner approved, whether or not somebody is left out; a person\'s own file does not', async () => {
    for (const gone of [[], [P.managed]]) {
      const x = world(async () => gone);
      await runExport('family', x.ports as never);
      expect(x.trace.written.find((w) => w.path === 'README.txt')!.text!.split('\n')).toContain('People whose consent was withdrawn are not in this copy.');
    }
    const mine = world(async () => []);
    await runExport('mine', mine.ports as never);
    expect(mine.trace.written.find((w) => w.path === 'README.txt')!.text).not.toContain('withdrawn');
  });
  it('STORY-087 AC13 their files are not asked for, not counted and not listed as missing', async () => {
    const x = world(async () => [P.managed]);
    const result = await runExport('family', x.ports as never);
    expect(x.trace.events.filter((e) => e === `link:${ID('d0', 3).slice(-3)}` || e === `link:${ID('d0', 4).slice(-3)}`)).toEqual([]);
    expect(result).toEqual({ files: 4, missing: [] });
    expect(x.trace.progress.at(-1)).toEqual({ done: 4, total: 4 });
    expect(jsonAt(x.trace, 'missing.json')).toEqual([]);
  });
  it('STORY-087 AC13 after the withdrawal is undone, the next copy has them again, with everything', async () => {
    let list = [P.managed];
    const before = world(async () => list); await runExport('family', before.ports as never);
    expect(text(before.trace)).not.toContain(P.managed);
    list = [];
    const after = world(async () => list); await runExport('family', after.ports as never);
    expect(ids(jsonAt(after.trace, 'profiles.json'))).toContain(P.managed);
    expect(paths(after.trace)).toEqual(expect.arrayContaining([`documents/${P.managed}/${ID('d0', 3)}.pdf`, `documents/${P.managed}/${ID('d0', 4)}.pdf`]));
    expect(ids(jsonAt(after.trace, 'activity.json')).sort()).toEqual(ids(after.w.activity).sort());
    expect(jsonAt(after.trace, 'corrections.json')).toHaveLength(2);
    expect(jsonAt(after.trace, 'emergency_cards.json')).toHaveLength(2);
  });
});

describe('STORY-087 AC13 somebody with a sign-in who asked for deletion', () => {
  /** Such a person is on no list: the row rules hide their profile, reports and values from the reader, but not the ids of them in the activity log. */
  const hide = (w: ReturnType<typeof buildWorld>) => {
    for (const rows of [w.profiles, w.docs, w.values] as { profile_id?: string; id: string }[][]) rows.splice(0, rows.length, ...rows.filter((r) => (r.profile_id ?? r.id) !== P.member));
  };
  it('STORY-087 AC13 no activity entry about them or their reports is in the copy; the other entries stay', async () => {
    const x = world(async () => []); hide(x.w);
    await runExport('family', x.ports as never);
    expect(text(x.trace)).not.toContain(P.member);
    const kept = ids(jsonAt(x.trace, 'activity.json'));
    expect(kept.sort()).toEqual([ID('a9', 2), ID('a9', 80), ID('a9', 81)]); // not 1, 3 and 5 (their profile), not 4 (the change of their role)
  });
  it('STORY-087 AC13 who asks for deletion while the file is being made: no file is finished', async () => {
    const x = world(async () => []);
    const read = x.ports.source.profiles; let n = 0;
    x.ports.source.profiles = async () => { if (n++ > 0) hide(x.w); return read(); };
    await expect(runExport('family', x.ports as never)).rejects.toMatchObject({ code: 'failed' });
    expect(n).toBe(2); expect(x.trace.closed).toBe(false); expect(x.trace.aborted).toBe(true);
  });
  it('STORY-087 AC13 "Download my data" keeps every entry of the person, and does not look again', async () => {
    const x = world(async () => []); const read = x.ports.source.profiles; let n = 0;
    x.ports.source.profiles = async () => { n++; return read(); };
    await runExport('mine', x.ports as never);
    expect(n).toBe(1); expect(ids(jsonAt(x.trace, 'activity.json'))).toContain(ID('a9', 4));
  });
});

describe('STORY-087 AC13 when it is not known who withdrew, there is no copy', () => {
  it.each([['the server fails', () => new Error('read_failed'), 'failed'], ['the connection is gone', () => new TypeError('Failed to fetch'), 'offline']])('STORY-087 AC13 %s: the export fails before anything is recorded, fetched or written', async (_n, error, code) => {
    const x = world(async () => { throw error(); });
    await expect(runExport('family', x.ports as never)).rejects.toMatchObject({ code });
    expect(x.trace.recorded).toEqual([]); expect(x.trace.written).toEqual([]); expect(x.trace.closed).toBe(false); expect(x.trace.aborted).toBe(true);
    expect(x.trace.events.some((e) => e.startsWith('link:'))).toBe(false);
  });
  it('STORY-087 AC13 a consent withdrawn while the file is being made: no file is finished', async () => {
    const answers = [[], [P.managed]];
    const x = world(async () => answers.shift() ?? []);
    await expect(runExport('family', x.ports as never)).rejects.toMatchObject({ code: 'failed' });
    expect(x.trace.closed).toBe(false); expect(x.trace.aborted).toBe(true);
    expect(x.trace.logs.filter((l) => l.event === 'export.failed')).toHaveLength(1);
  });
  it('STORY-087 AC13 a second look that fails gives no file either', async () => {
    let n = 0;
    const x = world(async () => { if (n++ > 0) throw new TypeError('Failed to fetch'); return []; });
    await expect(runExport('family', x.ports as never)).rejects.toMatchObject({ code: 'offline' });
    expect(x.trace.closed).toBe(false); expect(x.trace.aborted).toBe(true);
  });
  it('STORY-087 AC13 a withdrawal that was undone meanwhile does not stop the copy, which was made without the person', async () => {
    const answers = [[P.managed], []];
    const x = world(async () => answers.shift() ?? []);
    await runExport('family', x.ports as never);
    expect(x.trace.closed).toBe(true); expect(text(x.trace)).not.toContain(P.managed);
  });
});

describe('STORY-087 AC13 "Download my data" is unchanged', () => {
  it('STORY-087 AC13 the list is not asked for, and a list that could not be read does not stop it', async () => {
    const x = world(async () => { throw new Error('read_failed'); });
    await runExport('mine', x.ports as never);
    expect(x.asked()).toBe(0);
    expect(x.trace.closed).toBe(true);
    expect(ids(jsonAt(x.trace, 'activity.json')).sort()).toEqual(ids(x.w.activity.filter((a) => a.actor_account_id === A.owner)).sort());
  });
});

describe('STORY-087 AC13 the server\'s list of withdrawn people', () => {
  const jwt = `h.${btoa(JSON.stringify({ sub: A.owner })).replace(/=/g, '')}.s`;
  const server = (answer: () => Response, docs: unknown[] = []) => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (u: string, init: RequestInit) => {
      calls.push({ url: String(u), init });
      if (String(u).includes('/list-withdrawn-profiles')) return answer();
      if (String(u).includes('/rest/v1/documents')) return Response.json(docs);
      return Response.json({ links: (JSON.parse(String(init.body)) as { document_ids: string[] }).document_ids.map((d) => ({ document_id: d, url: `https://files.example.test/${d}` })) });
    }) as unknown as typeof fetch;
    return { calls, src: createExportSource({ url: 'https://api.example.test', publishableKey: 'synthetic-key', fetchFn }, async () => jwt, createSignExport()) };
  };
  it('STORY-087 AC13 is read as the signed-in account', async () => {
    const s = server(() => Response.json({ profiles: [{ profile_id: P.managed, can_undo: false }] }));
    expect(await s.src.source.withdrawnProfiles()).toEqual([P.managed]);
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0]).toMatchObject({ url: 'https://api.example.test/functions/v1/list-withdrawn-profiles', init: { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { authorization: `Bearer ${jwt}` } } });
  });
  it.each<[string, () => Response]>([
    ['an error', () => new Response('{}', { status: 500 })], ['a refusal', () => new Response('{}', { status: 403 })], ['no list', () => Response.json({})], ['not JSON', () => new Response('<html>', { status: 200 })],
    ['an entry without an id', () => Response.json({ profiles: [{ profile_id: P.managed }, {}] })],
  ])('STORY-087 AC13 %s is never read as "nobody"', async (_n, answer) => {
    await expect(server(answer).src.source.withdrawnProfiles()).rejects.toThrow();
  });
  it('STORY-087 AC13 no download link is asked for their files, not even in a batch with others', async () => {
    const row = (n: number, profile: string) => ({ id: ID('d0', n), profile_id: profile, deleted_at: null, status: 'ready' });
    const s = server(() => Response.json({ profiles: [{ profile_id: P.managed }] }), [row(1, P.member), row(3, P.managed), row(5, P.owner)]);
    await s.src.source.documents(); await s.src.source.withdrawnProfiles();
    await s.src.source.fileLink(ID('d0', 1));
    expect(JSON.parse(String(s.calls.at(-1)!.init.body))).toEqual({ document_ids: [ID('d0', 1), ID('d0', 5)] });
  });
});
