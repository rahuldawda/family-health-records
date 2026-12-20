// STORY-087 AC1, AC2, AC5, AC6 and the edge cases (slice 4, PR S4-9): "Download my data" for one account. The archive is built on the device by `runExport('mine', ports)` from what the
// account can already read, one file at a time. Fakes for every port (helpers/export-world.ts), so what the export does with them can be seen.
// Module under test: packages/core/src/export/index.ts. Contract: docs/testing/s4/S4-9.md (archive layout, ports).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runExport } from '../src/export/index.ts';
import { A, buildWorld, ID, jsonAt, makePorts, NAMES, P, paths, type World } from './helpers/export-world.ts';

let w: World;
const run = async (account = A.member, o: Parameters<typeof makePorts>[2] = {}) => {
  w = buildWorld();
  const made = makePorts(w, account, o);
  const result = await runExport('mine', made.ports as never);
  return { ...made, result };
};
afterEach(() => vi.restoreAllMocks());

describe('STORY-087 AC1 what is in the archive (member M, profile P_M)', () => {
  it('STORY-087 AC1 the account details, the membership with the role, and the own profile', async () => {
    const { trace } = await run();
    expect(jsonAt(trace, 'account.json')).toMatchObject({ id: A.member, display_name: 'Mina Member', email: 'm@example.test' });
    expect(jsonAt(trace, 'membership.json')).toMatchObject({ role: 'member' });
    expect(jsonAt(trace, 'profile.json')).toMatchObject({ id: P.member, full_name: 'Mina Member', date_of_birth: '1985-06-03' });
  });

  it('STORY-087 AC1 every live document on P_M is in the archive as its stored file, under documents/<profile id>/<document id>.<ext>', async () => {
    const { trace } = await run();
    const files = paths(trace).filter((p) => p.startsWith('documents/'));
    expect(files.sort()).toEqual([
      `documents/${P.member}/${ID('d0', 1)}.pdf`, `documents/${P.member}/${ID('d0', 2)}.pdf`, `documents/${P.member}/${ID('d0', 7)}.jpg`,
    ].sort());
    expect(trace.written.find((x) => x.path.endsWith(`${ID('d0', 1)}.pdf`))!.text).toBe(`file:${ID('d0', 1)}:0;file:${ID('d0', 1)}:1;`);
  });

  it('STORY-087 AC1 a document uploaded by someone else onto P_M (D_M_C) is included: it is M’s data', async () => {
    const { trace } = await run();
    expect(paths(trace)).toContain(`documents/${P.member}/${ID('d0', 2)}.pdf`);
    expect(jsonAt(trace, 'documents.json').map((d: { id: string }) => d.id).sort()).toEqual([ID('d0', 1), ID('d0', 2), ID('d0', 7)].sort());
  });

  it('STORY-087 AC1 the documents list holds the details of each document (type, date, lab, doctor), and no storage detail (object key, provider, hash)', async () => {
    const { trace } = await run();
    const d = jsonAt(trace, 'documents.json').find((x: { id: string }) => x.id === ID('d0', 1));
    expect(d).toMatchObject({ doc_type: 'lab_report', doc_date: '2026-11-20', lab_or_hospital: 'Synthetic Lab 1', doctor: 'Dr Synthetic 1' });
    const text = JSON.stringify(jsonAt(trace, 'documents.json'));
    expect(text).not.toContain(ID('e0', 1));
    expect(text).not.toMatch(/object_key|storage_provider|sha256/);
  });

  it('STORY-087 AC1 every lab value of P_M, including a confirmed one whose document was purged (source deleted) and excluding other profiles', async () => {
    const { trace } = await run();
    const ids = jsonAt(trace, 'lab_values.json').map((v: { id: string }) => v.id).sort();
    expect(ids).toEqual([ID('f0', 1), ID('f0', 2), ID('f0', 3), ID('f0', 6), ID('f0', 7)].sort());
    expect(jsonAt(trace, 'lab_values.json').find((v: { id: string }) => v.id === ID('f0', 7))).toMatchObject({ source_deleted: true, document_id: null });
  });

  it('STORY-087 AC1 the activity entries where M is the actor, and no one else’s', async () => {
    const { trace } = await run();
    const a = jsonAt(trace, 'activity.json');
    expect(a.map((e: { id: string }) => e.id).sort()).toEqual([ID('a9', 1), ID('a9', 2)].sort());
    for (const e of a) expect(e.actor_account_id).toBe(A.member);
  });

  it('STORY-087 AC1 a README explains the files and the fields, says what is not included, and carries the date of the export', async () => {
    const { trace } = await run();
    const readme = trace.written.find((x) => x.path === 'README.txt')!.text!;
    for (const name of ['account.json', 'membership.json', 'profile.json', 'documents.json', 'lab_values.json', 'activity.json', 'documents/']) expect(readme, name).toContain(name);
    expect(readme).toMatch(/verification_status/);
    expect(readme).toMatch(/source_deleted/);
    expect(readme).toContain('2026-12-20');
    expect(readme.toLowerCase()).toMatch(/not included|are not in/);
  });

  it('STORY-087 AC1 documents in the Trash are not exported (their files are refused, and the person deleted them); their confirmed values still are', async () => {
    const { trace } = await run();
    expect(paths(trace).some((p) => p.includes(ID('d0', 6)))).toBe(false);
    expect(jsonAt(trace, 'documents.json').some((d: { id: string }) => d.id === ID('d0', 6))).toBe(false);
    expect(jsonAt(trace, 'lab_values.json').some((v: { id: string }) => v.id === ID('f0', 6))).toBe(true);
  });

  it.each([['owner', A.owner], ['caregiver', A.caregiver], ['viewer', A.viewer]] as const)('STORY-087 permissions: the %s can export their own data too', async (_r, account) => {
    const { trace, result } = await run(account);
    expect(jsonAt(trace, 'profile.json').account_id).toBe(account);
    expect(trace.closed).toBe(true);
    expect(result.missing).toEqual([]);
  });
});

describe('STORY-087 AC2 nothing of other profiles', () => {
  it('STORY-087 AC2 no row and no file of P_X, P_C, P_O, P_V, whichever the source returned (the source returns the whole family: M reads it all)', async () => {
    const { trace } = await run();
    // activity.json is left out: M's own `view` entry (a9-2) names D_X_C, an id in M's own log row, which AC1 includes
    const all = trace.written.filter((x) => x.path !== 'activity.json').map((x) => `${x.path} ${x.text ?? ''}`).join('\n');
    for (const doc of [3, 4, 5]) { expect(all).not.toContain(ID('d0', doc)); }
    for (const v of [4, 5]) expect(all).not.toContain(ID('f0', v));
    for (const p of [P.owner, P.caregiver, P.viewer, P.managed]) expect(jsonAt(trace, 'profile.json').id).not.toBe(p);
    expect(trace.events.filter((e) => e.startsWith('open:')).sort()).toEqual([`open:${ID('d0', 1).slice(-3)}`, `open:${ID('d0', 2).slice(-3)}`, `open:${ID('d0', 7).slice(-3)}`].sort());
  });

  it('STORY-087 AC2 only the three details of a document M uploaded for someone else: type, date and the person’s name; no file, no values, no ids, no lab or doctor', async () => {
    const { trace } = await run();
    const others = jsonAt(trace, 'documents-for-others.json');
    expect(others).toEqual([{ doc_type: 'lab_report', doc_date: '2026-11-20', profile_name: NAMES[P.managed] }]);
    expect(trace.written.some((x) => x.path.includes(ID('d0', 3)))).toBe(false);
  });

  it('STORY-087 AC2 another family’s rows are dropped even if a port returns them', async () => {
    const { trace } = await run(A.member, { leakForeign: true });
    const all = trace.written.map((x) => `${x.path} ${x.text ?? ''}`).join('\n');
    expect(all).not.toContain(ID('d0', 50));
    expect(all).not.toContain(ID('f0', 50));
    expect(all).not.toContain(NAMES[P.other]!);
    expect(trace.events).not.toContain(`link:${ID('d0', 50).slice(-3)}`);
  });

  it('STORY-087 AC2 file and folder names are built from ids only: a hostile person name or lab name cannot reach a path', async () => {
    w = buildWorld();
    w.profiles[2]!.full_name = '../../evil';
    w.docs[0]!.lab_or_hospital = '../../x.pdf';
    const { ports, trace } = makePorts(w, A.member);
    await runExport('mine', ports as never);
    for (const p of paths(trace)) expect(p, p).toMatch(/^[A-Za-z0-9][A-Za-z0-9_\-./]*$/);
    for (const p of paths(trace)) expect(p.split('/')).not.toContain('..');
  });
});

describe('STORY-087 AC5 built on the device from data the account can already read', () => {
  it('STORY-087 AC5 the export makes no request of its own: with fetch, XMLHttpRequest and WebSocket broken, it still completes, using only its ports', async () => {
    vi.stubGlobal('fetch', () => { throw new Error('the export must not call fetch itself'); });
    vi.stubGlobal('XMLHttpRequest', function () { throw new Error('xhr'); });
    vi.stubGlobal('WebSocket', function () { throw new Error('ws'); });
    try {
      const { result, trace } = await run();
      expect(trace.closed).toBe(true);
      expect(result.files).toBe(3);
    } finally { vi.unstubAllGlobals(); }
  });

  it('STORY-087 AC5 a link is asked for from the source for each file, one at a time, and only for files in scope', async () => {
    const { trace } = await run();
    expect(trace.events.filter((e) => e.startsWith('link:')).sort()).toEqual([1, 2, 7].map((n) => `link:${ID('d0', n).slice(-3)}`).sort());
  });

  it('STORY-087 AC5 an own export writes no activity entry and records nothing (only the owner’s family export is logged, SR-17)', async () => {
    const { trace } = await run();
    expect(trace.recorded).toEqual([]);
  });
});

describe('STORY-087 AC6 a large export: progress, and one file at a time', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({
    ...buildWorld().docs[0]!, id: ID('d9', i + 1), object_key: ID('e9', i + 1), profile_id: P.member, uploaded_by: A.member, deleted_at: null, mime_type: 'application/pdf' as const,
  }));

  it('STORY-087 AC6 200 documents: all 200 files are added, progress runs from 1 to 200 of 200 in order, and it finishes', async () => {
    const { trace, result } = await run(A.member, { extraDocs: many(200), chunkCount: 3 });
    expect(result.files).toBe(203);
    expect(trace.progress.at(-1)).toEqual({ done: 203, total: 203 });
    expect(trace.progress.map((p) => p.done)).toEqual(Array.from({ length: 203 }, (_, i) => i + 1));
    expect(new Set(trace.progress.map((p) => p.total))).toEqual(new Set([203]));
    expect(trace.closed).toBe(true);
  });

  it('STORY-087 AC6 never more than one file open at a time, and the next file is not requested before the previous one is in the archive', async () => {
    const { trace } = await run(A.member, { extraDocs: many(20), chunkCount: 3 });
    expect(trace.maxOpen).toBe(1);
    const order = trace.events.filter((e) => e.startsWith('link:') || e.startsWith('add:documents/'));
    for (let i = 0; i + 1 < order.length; i += 2) { expect(order[i]!.startsWith('link:'), `at ${i}`).toBe(true); expect(order[i + 1]!.startsWith('add:'), `at ${i + 1}`).toBe(true); }
  });

  it('STORY-087 AC6 files are streamed: the export never holds more than two chunks of a file that the archive has not taken (no whole file in memory)', async () => {
    const made = (() => { w = buildWorld(); return makePorts(w, A.member, { chunkCount: 64, chunkBytes: 1_000_000 }); })();
    await runExport('mine', made.ports as never);
    expect(made.lag()).toBeLessThanOrEqual(2);
  });

  it('STORY-087 AC6 the archive writer is given the file as a stream (an async iterable), not a byte array', async () => {
    w = buildWorld();
    const made = makePorts(w, A.member);
    const kinds: string[] = [];
    const add = made.ports.writer.add;
    made.ports.writer.add = async (p: string, d: Uint8Array | AsyncIterable<Uint8Array>) => { if (p.startsWith('documents/')) kinds.push(d instanceof Uint8Array ? 'bytes' : 'stream'); return add(p, d); };
    await runExport('mine', made.ports as never);
    expect(kinds).toEqual(['stream', 'stream', 'stream']);
  });
});

describe('STORY-087 edge cases', () => {
  it('STORY-087 empty: no documents gives an archive with the account, the membership, the profile, the README and empty lists, and no documents folder', async () => {
    w = buildWorld();
    w.docs = []; w.values = []; w.activity = [];
    const { ports, trace } = makePorts(w, A.member);
    const r = await runExport('mine', ports as never);
    expect(paths(trace)).toEqual(expect.arrayContaining(['README.txt', 'account.json', 'membership.json', 'profile.json']));
    expect(paths(trace).some((p) => p.startsWith('documents/'))).toBe(false);
    expect(jsonAt(trace, 'documents.json')).toEqual([]);
    expect(r.files).toBe(0);
    expect(trace.closed).toBe(true);
  });

  it('STORY-087 error: a file that cannot be fetched is listed as missing in missing.json, in the result and in the README, and the rest of the archive is complete', async () => {
    const { trace, result } = await run(A.member, { failFiles: new Set([ID('d0', 2)]) });
    expect(result.missing).toEqual([{ document_id: ID('d0', 2) }]);
    expect(jsonAt(trace, 'missing.json')).toEqual([{ document_id: ID('d0', 2) }]);
    expect(paths(trace).filter((p) => p.startsWith('documents/'))).toHaveLength(2);
    expect(trace.written.find((x) => x.path === 'README.txt')!.text).toMatch(/missing/i);
    expect(trace.closed).toBe(true);
    expect(result.files).toBe(2);
  });

  it('STORY-087 error: a missing link (the source answers null) is a missing file too, not a crash', async () => {
    const { result } = await run(A.member, { failFiles: new Set([ID('d0', 1), ID('d0', 7)]) });
    expect(result.missing.map((m: { document_id: string }) => m.document_id).sort()).toEqual([ID('d0', 1), ID('d0', 7)].sort());
  });

  it('STORY-087 offline: the export needs a connection: it fails with code "offline", writes nothing and aborts the archive', async () => {
    w = buildWorld();
    const { ports, trace } = makePorts(w, A.member, { offline: true });
    await expect(runExport('mine', ports as never)).rejects.toMatchObject({ code: 'offline' });
    expect(trace.written).toEqual([]);
    expect(trace.closed).toBe(false);
  });
});

describe('STORY-096 no record data in logs from the export', () => {
  it('STORY-096 the export logs only event codes and allowed fields, and prints nothing', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    const { trace } = await run(A.member, { failFiles: new Set([ID('d0', 2)]) });
    expect(spies.flatMap((s) => s.mock.calls)).toEqual([]);
    const text = JSON.stringify(trace.logs);
    for (const secret of ['Mina', 'Synthetic', 'example.test', ID('d0', 1), ID('d0', 2)]) expect(text).not.toContain(secret);
    for (const l of trace.logs) { expect(l.event).toMatch(/^[a-z][a-z0-9_.]{0,63}$/); for (const k of Object.keys(l.fields)) expect(['appVersion', 'count', 'durationMs', 'errorCode']).toContain(k); }
  });
});
