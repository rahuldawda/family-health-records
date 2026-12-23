// STORY-009 AC-2, AC-3, AC-4, AC-6 and SEC-A9-09 (S5-A9): the same-file check inside the add-a-report job, on its ports (no browser, no network).
// Module under test: packages/core/src/extraction/upload-job.ts
//   ports.api.findDuplicateDocuments(hashes: string[]) -> Promise<{ ok: true; matches: Match[] } | { ok: false }>   (POST rest/v1/rpc/find_duplicate_documents; missing port = no check)
//   prepareUpload(input, ports) -> { ok: true, preview, commit(values?), duplicates: DuplicateCheck, recheck(): Promise<DuplicateCheck> } | { ok: false, code }
//   The check runs inside prepareUpload, after the hashes and before anything is created: the screen UP-7 is drawn from `duplicates`. "Skip" is "never call commit()": no createUpload, no PUT.
//   "Save anyway" is commit(): the same request as "Save report" on a no-match upload.
// Hashes are health data: the tests compute them independently with node:crypto and fail with fixture names, never with a hash in the message. Synthetic bytes only.
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareUpload } from '../src/extraction/upload-job.ts';

const enc = new TextEncoder();
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const picked = enc.encode('%PDF-1.7 /JavaScript (alert) page1 page2 page3 page4 ' + 'x'.repeat(4000));
const cleaned = enc.encode('%PDF-1.7 page1 page2 page3 page4 ' + 'x'.repeat(3000));
const smaller = enc.encode('%PDF-1.7 page1 page3 ' + 'x'.repeat(900));
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, ...Array.from({ length: 200 }, (_, i) => i & 255)]);
const jpegClean = jpeg.slice(0, 150);
const MATCH = { documentId: 'doc-existing-1', profileId: 'profile-parent', docDate: '2026-03-14', savedOn: '2026-03-15', inTrash: false, deletedAt: null };

type Found = { ok: true; matches: typeof MATCH[] } | { ok: false };
function build(o: { kind?: 'pdf' | 'photo' | 'same-bytes'; find?: (hashes: string[]) => Promise<Found>; noPort?: boolean; create?: unknown } = {}) {
  const order: string[] = []; const bodies: Record<string, unknown>[] = []; const put: Uint8Array[] = []; const logs: unknown[][] = [];
  const kind = o.kind ?? 'pdf';
  const data = kind === 'photo' ? jpeg : picked;
  const stored = kind === 'photo' ? jpegClean : kind === 'same-bytes' ? picked : smaller;
  const findDuplicateDocuments = vi.fn(o.find ?? (async () => ({ ok: true as const, matches: [] })));
  const ports = {
    limits: { maxUploadBytes: 1_000_000 },
    engines: {
      strip: vi.fn(async () => { order.push('strip'); return kind === 'same-bytes' ? { ok: true as const, bytes: picked, pageCount: 4 } : { ok: true as const, bytes: cleaned, pageCount: 4 }; }),
      optimise: vi.fn(async () => { order.push('optimise'); return kind === 'same-bytes' ? { ok: false as const } : { ok: true as const, bytes: smaller, pageCount: 2, removedPages: 2 }; }),
      cleanImage: vi.fn(async () => { order.push('cleanImage'); return { ok: true as const, bytes: jpegClean }; }),
      pageTexts: vi.fn(async () => { order.push('pageTexts'); return ['text of page 1']; }),
    },
    hash: vi.fn(async (b: Uint8Array) => { order.push('hash'); return sha(b); }),
    api: {
      createUpload: vi.fn(async (body: Record<string, unknown>) => { order.push('createUpload'); bodies.push(body); return (o.create ?? { ok: true, documentId: 'doc-new', url: 'https://storage.example.test/put', headers: {}, duplicate: false }) as never; }),
      savePages: vi.fn(async () => { order.push('savePages'); return true; }),
      put: vi.fn(async (_u: string, _h: unknown, b: Uint8Array) => { order.push('put'); put.push(b); return true; }),
      complete: vi.fn(async () => { order.push('complete'); return 'ready' as const; }),
      ...(o.noPort ? {} : { findDuplicateDocuments: vi.fn(async (h: string[]) => { order.push('findDuplicateDocuments'); return findDuplicateDocuments(h); }) }),
    },
    log: vi.fn((...a: unknown[]) => { logs.push(a); }),
  };
  const input = { profileId: 'profile-ravi', file: { type: kind === 'photo' ? 'image/jpeg' : 'application/pdf', size: data.length, read: async () => data }, docType: 'lab_report', docDate: '2026-06-14', labOrHospital: 'Synthetic Lab', doctor: 'Dr Synthetic', isHandwritten: false };
  return { ports, input, order, bodies, put, logs, find: findDuplicateDocuments, data, stored };
}
const prep = async (b: ReturnType<typeof build>) => { const p = await prepareUpload(b.input, b.ports as never); if (!p.ok) throw new Error(`prepareUpload refused (${p.code})`); return p; };

describe('STORY-009 AC-2 the check runs after hashing and before anything is created', () => {
  it('STORY-009 AC-2 the order is: read and clean, text, hashes, the check; and prepare creates nothing (no createUpload, savePages, put or complete)', async () => {
    const b = build(); await prep(b);
    expect(b.order.filter((s) => s === 'findDuplicateDocuments')).toHaveLength(1);
    const at = (s: string) => b.order.lastIndexOf(s);
    expect(at('strip')).toBeLessThan(at('hash')); expect(at('pageTexts')).toBeLessThan(at('hash')); expect(at('hash')).toBeLessThan(at('findDuplicateDocuments'));
    for (const s of ['createUpload', 'savePages', 'put', 'complete']) expect(b.order, `${s} must not run before the person chooses`).not.toContain(s);
  });
  it('STORY-009 AC-2 the check gets both hashes: of the copy that will be stored and of the file as picked, each as lower-case hex of 64 characters', async () => {
    const b = build(); await prep(b);
    expect(b.find).toHaveBeenCalledTimes(1);
    const sent = b.find.mock.calls[0]![0];
    expect(sent.slice().sort(), 'the stored copy\'s hash and the picked file\'s hash, in either order').toEqual([sha(smaller), sha(picked)].sort());
    for (const h of sent) expect(h, 'a hash is 64 lower-case hex characters').toMatch(/^[0-9a-f]{64}$/);
  });
  it('STORY-009 AC-2 the answer comes back as duplicates: a match carries the document, the person, the dates and the Trash state', async () => {
    const p = await prep(build({ find: async () => ({ ok: true, matches: [MATCH] }) }));
    expect(p.duplicates).toEqual({ ok: true, matches: [MATCH] });
  });
  it('STORY-009 AC-2 a first upload: the check succeeds with no match, so no warning', async () => {
    const p = await prep(build()); expect(p.duplicates).toEqual({ ok: true, matches: [] });
  });
});

describe('STORY-009 AC-6 the hash is taken on the file as it will be stored and on the original as picked', () => {
  it('STORY-009 AC-6 a PDF made smaller: two different hashes go in one call', async () => {
    const b = build(); await prep(b); expect(b.find).toHaveBeenCalledTimes(1); expect(b.find.mock.calls[0]![0]).toHaveLength(2);
    expect(sha(smaller)).not.toBe(sha(picked));
  });
  it('STORY-009 AC-6 a photo (cleaned of its EXIF): two different hashes in one call', async () => {
    const b = build({ kind: 'photo' }); await prep(b); expect(b.find.mock.calls[0]![0].slice().sort()).toEqual([sha(jpegClean), sha(jpeg)].sort());
  });
  it('STORY-009 AC-6 a file stored as it was picked: the two hashes are equal, and the call has one entry, not two identical ones', async () => {
    const b = build({ kind: 'same-bytes' }); await prep(b); expect(b.find.mock.calls[0]![0]).toEqual([sha(picked)]);
  });
  it('STORY-009 AC-6 a re-shared original of a document that was optimised: it matches through the original\'s hash (the stub answers from rows seeded like the database)', async () => {
    // saved earlier: sha256 = the optimised copy's hash, source_sha256 = the original's hash. The same original is picked again and goes through the same engines.
    const rows = [{ sha256: sha(smaller), source_sha256: sha(picked), ...MATCH }];
    const answer = async (hashes: string[]): Promise<Found> => ({ ok: true, matches: rows.filter((r) => hashes.includes(r.sha256) || hashes.includes(r.source_sha256)).map(({ sha256: _a, source_sha256: _b, ...m }) => m) });
    const p = await prep(build({ find: answer })); expect(p.duplicates).toEqual({ ok: true, matches: [MATCH] });
    // and a different optimiser output (another build of the app) still matches through source_sha256 alone
    const b = build({ find: answer }); b.ports.engines.optimise.mockImplementation(async () => ({ ok: true as const, bytes: enc.encode('%PDF-1.7 another optimiser'), pageCount: 2, removedPages: 2 }));
    const p2 = await prepareUpload(b.input, b.ports as never); expect(p2.ok && p2.duplicates).toEqual({ ok: true, matches: [MATCH] });
  });
  it('STORY-009 AC-6 the hash sent to the check is the hash of the bytes the PUT sends', async () => {
    const b = build(); const p = await prep(b); const out = await p.commit();
    expect(out.ok).toBe(true); expect(b.put).toHaveLength(1);
    expect(b.find.mock.calls[0]![0], 'one of the two hashes is that of the uploaded bytes').toContain(sha(b.put[0]!));
    expect(b.bodies[0]!.sha256).toBe(sha(b.put[0]!)); expect(b.bodies[0]!.source_sha256).toBe(sha(picked));
  });
});

describe('STORY-009 AC-3 AC-4 Skip leaves nothing, Save anyway saves like Save report', () => {
  it('STORY-009 AC-3 Skip is "never call commit": after a match nothing was created, no object was PUT and no other port was used for the file', async () => {
    const b = build({ find: async () => ({ ok: true, matches: [MATCH] }) }); await prep(b);
    expect(b.ports.api.createUpload).not.toHaveBeenCalled(); expect(b.ports.api.put).not.toHaveBeenCalled(); expect(b.ports.api.savePages).not.toHaveBeenCalled(); expect(b.ports.api.complete).not.toHaveBeenCalled();
  });
  it('STORY-009 AC-4 Save anyway is commit(): the createUpload body is exactly the body of a no-match upload (same fields, same values)', async () => {
    const withMatch = build({ find: async () => ({ ok: true, matches: [MATCH] }) }); const none = build();
    const a = await (await prep(withMatch)).commit(); const z = await (await prep(none)).commit();
    expect(a.ok && z.ok).toBe(true); expect(withMatch.bodies).toHaveLength(1); expect(withMatch.bodies[0]).toEqual(none.bodies[0]);
    expect(Object.keys(withMatch.bodies[0]!).sort(), 'no field about the duplicate is sent to create-upload').toEqual(['doc_date', 'doc_type', 'doctor', 'is_handwritten', 'lab_or_hospital', 'labels', 'mime', 'page_count', 'profile_id', 'removed_page_count', 'sha256', 'size', 'source_sha256']);
    expect(withMatch.find).toHaveBeenCalledTimes(1);
  });
  it('STORY-009 AC-4 Save anyway for another person than the file was saved for: the confirmed person is the one saved for', async () => {
    const b = build({ find: async () => ({ ok: true, matches: [MATCH] }) }); const p = await prep(b);
    await p.commit({ personId: 'profile-ravi', docType: 'lab_report', docDate: '2026-03-14', lab: 'Synthetic Lab', doctor: null });
    expect(b.bodies[0]!.profile_id).toBe('profile-ravi'); expect(b.bodies[0]!.profile_id).not.toBe(MATCH.profileId);
  });
  it('STORY-009 AC-4 the backstop: create-upload answers duplicate true after Save anyway, and the save still completes (the app ignores the flag)', async () => {
    const b = build({ find: async () => ({ ok: true, matches: [MATCH] }), create: { ok: true, documentId: 'doc-new', url: 'https://storage.example.test/put', headers: {}, duplicate: true } });
    const out = await (await prep(b)).commit(); expect(out.ok).toBe(true); expect(b.order).toContain('complete');
  });
  it('STORY-009 AC-4 a failed save after Save anyway can be tried again on the same prepared upload, and the check is not asked again', async () => {
    const b = build({ find: async () => ({ ok: true, matches: [MATCH] }) }); b.ports.api.put.mockResolvedValueOnce(false);
    const p = await prep(b); const first = await p.commit(); const second = await p.commit();
    expect(first.ok).toBe(false); expect(second.ok).toBe(true); expect(b.find).toHaveBeenCalledTimes(1);
  });
});

describe('STORY-009 edge: the check could not run', () => {
  const canary = 'CANARY-ERR-9f3a1c';
  afterEach(() => { vi.restoreAllMocks(); });
  it('STORY-009 AC-2 edge: the port answers { ok: false }: duplicates is { ok: false }, and the upload is still prepared (Save stays possible)', async () => {
    const p = await prep(build({ find: async () => ({ ok: false }) })); expect(p.duplicates).toEqual({ ok: false });
  });
  it('STORY-009 AC-2 edge: the port rejects (a network TypeError, an Error carrying a canary, a plain string, undefined): the fixed failed outcome; the error text is nowhere in the result or the logs', async () => {
    for (const boom of [new TypeError(`Failed to fetch ${canary}`), new Error(canary), canary, undefined]) {
      const b = build({ find: async () => { throw boom; } }); const p = await prep(b);
      expect(p.duplicates).toEqual({ ok: false });
      expect(JSON.stringify([p.duplicates, p.preview, b.logs])).not.toContain(canary);
    }
  });
  it('STORY-009 AC-2 edge: the port answers something that is not a result (null, a string, no ok): treated as failed, never as "no match"', async () => {
    for (const odd of [null, 'ok', {}, { matches: [] }, 42]) {
      const p = await prep(build({ find: async () => odd as never }));
      expect(p.duplicates.ok, JSON.stringify(odd)).toBe(false);
    }
  });
  it('STORY-009 AC-2 edge: no port (an app that does not check): { ok: false }, nothing thrown', async () => {
    const p = await prep(build({ noPort: true })); expect(p.duplicates).toEqual({ ok: false });
  });
  it('STORY-009 AC-2 edge: a failed check does not stop the save: commit() still creates, PUTs and completes', async () => {
    const b = build({ find: async () => ({ ok: false }) }); const out = await (await prep(b)).commit(); expect(out.ok).toBe(true); expect(b.order).toEqual(expect.arrayContaining(['createUpload', 'put', 'complete']));
  });
  it('STORY-009 AC-2 edge: offline: the check does not come back and the failed outcome stands; recheck() after the connection returns asks once more with the same hashes and can succeed', async () => {
    let online = false; const seen: string[][] = [];
    const b = build({ find: async (h) => { seen.push(h); if (!online) throw new TypeError('Failed to fetch'); return { ok: true, matches: [MATCH] }; } });
    const p = await prep(b); expect(p.duplicates).toEqual({ ok: false });
    online = true; const again = await p.recheck(); expect(again).toEqual({ ok: true, matches: [MATCH] });
    expect(seen).toHaveLength(2); expect(seen[1]).toEqual(seen[0]);
    expect(b.ports.api.createUpload, 'a re-check creates nothing').not.toHaveBeenCalled();
  });
  it('STORY-009 AC-2 edge: recheck() that fails again is { ok: false } and never throws; two re-checks are two calls', async () => {
    const b = build({ find: async () => { throw new Error(canary); } }); const p = await prep(b);
    await expect(p.recheck()).resolves.toEqual({ ok: false }); await expect(p.recheck()).resolves.toEqual({ ok: false }); expect(b.find).toHaveBeenCalledTimes(3);
  });
});

describe('STORY-009 SEC-A9-09 nothing about a duplicate is logged, kept or returned', () => {
  const spies = () => (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => {}));
  afterEach(() => { vi.restoreAllMocks(); });
  it('STORY-009 SEC-A9-09 with a match, a failure and a re-check: captured log calls and console output hold no hash, document id, person id or date of the answer', async () => {
    const out = spies();
    const ok = build({ find: async () => ({ ok: true, matches: [MATCH] }) }); await (await prep(ok)).commit();
    const fail = build({ find: async () => { throw new Error('boom'); } }); const pf = await prep(fail); await pf.recheck();
    const text = JSON.stringify([ok.logs, fail.logs, out.map((s) => s.mock.calls)]);
    for (const secret of [sha(smaller), sha(picked), sha(jpeg), sha(jpegClean), MATCH.documentId, MATCH.profileId, MATCH.docDate, MATCH.savedOn]) expect(text.includes(secret), 'a hash, id or date of a duplicate appears in a log or console call').toBe(false);
  });
  it('STORY-009 SEC-A9-09 only registered events with a code are logged: every log call is (event, { errorCode }) or (event)', async () => {
    const b = build({ find: async () => { throw new Error('x'); } }); b.ports.api.put.mockResolvedValueOnce(false);
    const p = await prep(b); await p.commit(); await p.recheck();
    for (const call of b.logs) { expect(typeof call[0]).toBe('string'); expect(call.length).toBeLessThanOrEqual(2); if (call[1] !== undefined) expect(Object.keys(call[1] as object)).toEqual(['errorCode']); }
  });
  it('STORY-009 SEC-A9-09 the preview and the check result hold no hash; the match holds exactly the six fields of the answer', async () => {
    const b = build({ find: async () => ({ ok: true, matches: [MATCH] }) }); const p = await prep(b);
    const text = JSON.stringify({ preview: p.preview, duplicates: p.duplicates });
    for (const h of [sha(smaller), sha(picked)]) expect(text.includes(h), 'a hash is in what the screen is given').toBe(false);
    expect(Object.keys((p.duplicates as { matches: object[] }).matches[0]!).sort()).toEqual(['deletedAt', 'docDate', 'documentId', 'inTrash', 'profileId', 'savedOn']);
  });
  it('STORY-009 SEC-A9-09 a prepare that is refused after hashing (too large, unreadable) never calls the check, and one that fails before it does not either', async () => {
    const b = build(); b.ports.engines.strip.mockResolvedValueOnce({ ok: false, reason: 'encrypted' } as never);
    const r = await prepareUpload(b.input, b.ports as never); expect(r.ok).toBe(false); expect(b.find).not.toHaveBeenCalled();
    const c = build(); c.ports.limits.maxUploadBytes = 10; const r2 = await prepareUpload(c.input, c.ports as never); expect(r2).toEqual({ ok: false, code: 'too_large' }); expect(c.find).not.toHaveBeenCalled();
  });
});
