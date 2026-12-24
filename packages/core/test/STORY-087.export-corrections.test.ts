// STORY-087 AC10 (v1; OD-037, OD-039): corrections can be looked up in "Download my data" and in the owner's family export. Synthetic people and values only.
// Contract these tests fix (the story names no file or port): the archive file is `corrections.json`, a list, newest first; `runExport` reads the rows through an optional port
// `source.changeHistory()`; a row is a `change_history` row (ADR-012 b3298526 section 1) whose `before`/`after` use the column names of lab_values (value_original, unit_original,
// marker_code, flag) and documents (doc_type, doc_date). The wording and key names inside an entry are not fixed: the tests read each entry as text.
import { describe, expect, it } from 'vitest';
import { markerName } from '../src/index.ts';
import { runExport } from '../src/export/index.ts';
import { createExportSource } from '../src/export/sources.ts';
import { A, buildWorld, G1, ID, jsonAt, makePorts, P, paths } from './helpers/export-world.ts';

const MARKER = '13457-7';
const at = (d: number) => `2026-12-${String(d).padStart(2, '0')}T10:00:00+00:00`;
const content = (value: string, flag: string | null = null) => ({ value_original: value, unit_original: 'mg/dL', value_normalised: Number(value), unit_normalised: 'mg/dL', marker_code: MARKER, flag, verification_status: 'confirmed', doc_type: 'lab_report', doc_date: '2025-11-30' });
const row = (n: number, day: number, profile: string, actor: string | null, over: Record<string, unknown> = {}) => ({
  id: ID('c9', n), at: at(day), profile_id: profile, document_id: ID('d0', 99), lab_value_id: ID('f0', n), action: 'correct_reading', actor_account_id: actor,
  before: content('1820'), after: content('182'), reason_code: 'read_wrong', reason: null, erased_at: null, ...over,
});
// document d0..99 is in no list: the report was removed, so type and date can only come from the entry (STORY-113 AC12). Given out of order.
const history = () => [
  row(1, 11, P.member, A.member, { before: content('1111'), after: content('111'), reason_code: 'typed_wrong' }),
  row(2, 15, P.member, A.caregiver, { before: content('1820', 'H'), after: content('182') }),
  row(3, 13, P.member, A.member, { reason_code: 'other', reason: 'Synthetic typed words', before: content('1333'), after: content('133') }),
  row(4, 12, P.member, null, { before: content('1444'), after: content('144') }),
  row(5, 14, P.member, ID('a7', 7), { before: content('1555'), after: content('155'), reason_code: null }),
  row(6, 16, P.member, A.owner, { before: null, after: null, reason_code: null, reason: null, erased_at: at(17) }),
  row(7, 18, P.managed, A.member, { before: content('1777'), after: content('177') }), // M changed another person's value
];
const foreign = row(50, 19, P.other, A.other, { before: content('1999'), after: content('199') });

async function download(scope: 'mine' | 'family', account: string, rows: unknown[] = [...history(), foreign]) {
  const w = buildWorld();
  const made = makePorts(w, account);
  (made.ports.source as Record<string, unknown>).changeHistory = async () => rows;
  await runExport(scope, made.ports as never);
  return made.trace;
}
/** the entries of corrections.json, each as one string */
const entries = (t: Awaited<ReturnType<typeof download>>): string[] => (jsonAt(t, 'corrections.json') as unknown[]).map((e) => JSON.stringify(e));
const one = (list: string[], marker: string) => { const hit = list.filter((e) => e.includes(marker)); expect(hit, marker).toHaveLength(1); return hit[0]!; };

describe('STORY-087 AC10 corrections in the download', () => {
  it('STORY-087 AC10 "my data" holds the entries about the own profile, whoever made them, and nobody else\'s', async () => {
    const list = entries(await download('mine', A.member));
    expect(list).toHaveLength(6);
    expect(list.join()).toContain('Carol Caregiver');
    expect(list.join()).not.toMatch(/1777|1999/);
  });
  it('STORY-087 AC10 the owner\'s family export holds those of everyone in the family and no other family', async () => {
    const list = entries(await download('family', A.owner));
    expect(list).toHaveLength(7);
    one(list, '1777');
    expect(list.join()).not.toContain('1999');
  });
  it('STORY-087 AC10 newest first', async () => {
    const list = entries(await download('mine', A.member));
    const order = ['2026-12-16|16 Dec 2026', '2026-12-15|15 Dec 2026', '2026-12-14|14 Dec 2026', '2026-12-13|13 Dec 2026', '2026-12-12|12 Dec 2026', '2026-12-11|11 Dec 2026'];
    list.forEach((e, i) => expect(e, `entry ${i + 1}`).toMatch(new RegExp(order[i]!)));
  });
  it('STORY-087 AC10 an entry says the test, the report\'s type and date, old and new value with units, who, when and the reason in words', async () => {
    const e = one(entries(await download('mine', A.member)), '1820');
    expect(e).toContain(markerName(MARKER));
    expect(e).toMatch(/lab_report|Lab report/);
    expect(e).toMatch(/2025-11-30|30 Nov 2025/);
    expect(e).toMatch(/\b182\b/);
    expect(e).toContain('mg/dL');
    expect(e).toContain('Carol Caregiver');
    expect(e).toMatch(/2026-12-15|15 Dec 2026/);
    expect(e).toContain('The app read it wrong');
    expect(e).not.toContain('read_wrong');
  });
  it('STORY-087 AC10 the typed words of "Something else", and the words of another fixed choice', async () => {
    const list = entries(await download('mine', A.member));
    expect(one(list, '1333')).toContain('Synthetic typed words');
    expect(one(list, '1111')).toContain('It was typed wrong before');
  });
  it('STORY-087 AC10 a High or Low mark that was dropped is shown, and only where one was', async () => {
    const list = entries(await download('mine', A.member));
    expect(one(list, '1820')).toMatch(/High|"H"/);
    expect(one(list, '1111')).not.toMatch(/High|"H"/);
  });
  it('STORY-087 AC10 a change that needed no reason says so; who left or was deleted is "a former member"', async () => {
    const list = entries(await download('mine', A.member));
    expect(one(list, '1555')).toMatch(/no reason/i);
    expect(one(list, '1555')).toMatch(/a former member/i);
    expect(one(list, '1444')).toMatch(/a former member/i);
  });
  it('STORY-087 AC10 an entry the administrator erased says so and shows who and when', async () => {
    const e = one(entries(await download('mine', A.member)), '2026-12-16');
    expect(e).toMatch(/removed by the app administrator|erased/i);
    expect(e).toContain('Olive Owner');
    expect(e).not.toMatch(/1820|no reason/i);
  });
  it('STORY-087 AC10 README.txt explains the file', async () => {
    const t = await download('mine', A.member);
    expect(t.written.find((f) => f.path === 'README.txt')!.text).toMatch(/corrections\.json: .{10,}/);
  });
  it('STORY-087 AC10 no corrections: the file is there and empty', async () => {
    const t = await download('mine', A.member, []);
    expect(paths(t)).toContain('corrections.json');
    expect(jsonAt(t, 'corrections.json')).toEqual([]);
  });
  it.each([['offline', new TypeError('Failed to fetch')], ['failed', new Error('read_failed')]])('STORY-087 AC10 the corrections cannot be read (%s): the download fails and writes no file that says there were none', async (code, error) => {
    const made = makePorts(buildWorld(), A.member);
    (made.ports.source as Record<string, unknown>).changeHistory = async () => { throw error; };
    await expect(runExport('mine', made.ports as never)).rejects.toMatchObject({ code });
    expect(made.trace.closed).toBe(false);
    expect(paths(made.trace)).not.toContain('corrections.json');
  });
});

describe('STORY-087 AC10 the real source (both apps pass it to runExport unchanged)', () => {
  const claims = btoa(JSON.stringify({ sub: A.member, email: 'm@example.test' })).replace(/=/g, '');
  const source = (answer: (url: string) => Response) => createExportSource(
    { url: 'https://api.example.test', publishableKey: 'synthetic-key', fetchFn: (async (u: string) => answer(String(u))) as typeof fetch }, async () => `h.${claims}.s`).source as unknown as { changeHistory?: () => Promise<unknown[]> };
  const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { 'content-type': 'application/json' } });

  it('STORY-087 AC10 reads change_history as the signed-in account', async () => {
    const asked: string[] = [];
    const s = source((u) => { asked.push(u); return json([{ ...row(1, 11, P.member, A.member), group: G1 }]); });
    expect(s.changeHistory, 'source.changeHistory').toBeTypeOf('function');
    expect(await s.changeHistory!()).toHaveLength(1);
    expect(asked[0]).toContain('https://api.example.test/rest/v1/change_history?');
  });
  it('STORY-087 AC10 a refused read is an error, not an empty list', async () => {
    const s = source(() => new Response('{}', { status: 500 }));
    expect(s.changeHistory, 'source.changeHistory').toBeTypeOf('function');
    await expect(s.changeHistory!()).rejects.toThrow();
  });
});
