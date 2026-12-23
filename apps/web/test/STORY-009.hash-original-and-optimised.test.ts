// STORY-009 AC-6 (S5-A9, web; the story names the Android file, the web uploads hash too): the hash is taken on the file as it will be stored and on the original as picked, both go to the duplicate check in one call through the
// web's real ports (browserPorts: the real hasher, the real API wiring), with the engines replaced by fakes. Also STORY-009 AC-1 on the web hasher: the same bytes give the same key, one byte different gives another.
// Synthetic bytes only; a failure message never prints a hash.
import { createHash, randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareUpload, type FamilyApi } from '@fhr/core';
import { sha256Hex } from '../src/engines/hasher.ts';
import { browserPorts } from '../src/upload/ports.ts';

const node = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const enc = new TextEncoder();
const original = enc.encode('%PDF-1.7 /JavaScript (x) original page1 page2 page3 ' + 'o'.repeat(3000));
const cleaned = enc.encode('%PDF-1.7 cleaned page1 page2 page3 ' + 'c'.repeat(2000));
const optimised = enc.encode('%PDF-1.7 optimised page1 page3 ' + 'p'.repeat(800));
const MATCH = { documentId: 'doc-1', profileId: 'p-1', docDate: '2026-03-14', savedOn: '2026-03-15', inTrash: false, deletedAt: null };

function wired(o: { optimise: 'smaller' | 'none' | 'same-as-picked'; rows?: { sha256: string; source_sha256: string }[] }) {
  const asked: { token: string; hashes: string[] }[] = [];
  const api = {
    findDuplicateDocuments: vi.fn(async (token: string, hashes: string[]) => { asked.push({ token, hashes }); const rows = o.rows ?? []; return { ok: true as const, matches: rows.filter((r) => hashes.includes(r.sha256) || hashes.includes(r.source_sha256)).map(() => MATCH) }; }),
    createUpload: vi.fn(async (_t: string, _body: Record<string, unknown>) => ({ ok: true as const, documentId: 'doc-new', url: 'https://storage.example.test/put', headers: {}, duplicate: false })),
    savePages: vi.fn(async () => true), completeUpload: vi.fn(async () => 'ready' as const),
  };
  const real = browserPorts({ api: api as unknown as FamilyApi, token: async () => 'token-synthetic' });
  const stored = o.optimise === 'smaller' ? optimised : o.optimise === 'same-as-picked' ? original : cleaned;
  const ports = {
    ...real,
    engines: {
      strip: async () => ({ ok: true as const, bytes: o.optimise === 'same-as-picked' ? original : cleaned, pageCount: 3 }),
      optimise: async () => (o.optimise === 'smaller' ? { ok: true as const, bytes: optimised, pageCount: 2, removedPages: 1 } : { ok: false as const }),
      cleanImage: async () => ({ ok: false as const }), pageTexts: async () => ['page one text'],
    },
  };
  const input = { profileId: 'p-ravi', file: { type: 'application/pdf', size: original.length, read: async () => original }, docType: 'lab_report', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false };
  return { api, asked, ports, input, stored };
}

describe('STORY-009 AC-1 the same bytes give the same key; one byte different gives another (the web hasher)', () => {
  it('STORY-009 AC-1 two separately built arrays of the same bytes give the same sha256, and a flipped first, middle or last byte gives a different one', async () => {
    const a = Uint8Array.from({ length: 2048 }, (_, i) => (i * 7) & 255); const b = Uint8Array.from({ length: 2048 }, (_, i) => (i * 7) & 255);
    const key = await sha256Hex(a); expect(await sha256Hex(b)).toBe(key);
    for (const at of [0, 1024, 2047]) { const c = Uint8Array.from(a); c[at] = c[at]! ^ 1; expect(await sha256Hex(c) === key, `byte ${at}`).toBe(false); }
  });
  it('STORY-009 AC-1 the key is 64 lower-case hex characters; the standard vectors match: the empty input, "abc" and the 448-bit message of FIPS 180', async () => {
    expect(await sha256Hex(new Uint8Array())).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(await sha256Hex(enc.encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(await sha256Hex(enc.encode('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
    expect(await sha256Hex(enc.encode('x'))).toMatch(/^[0-9a-f]{64}$/);
  });
  it('STORY-009 AC-1 the key depends on the bytes only: a 5 MB array agrees with an independent implementation', async () => {
    const big = new Uint8Array(randomBytes(5 * 1024 * 1024)); expect(await sha256Hex(big)).toBe(node(big));
  });
});

describe('STORY-009 AC-6 both hashes go to the check in one call (web ports)', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('STORY-009 AC-6 a PDF made smaller: the optimised copy\'s hash and the original\'s hash, in one call, with the person\'s token', async () => {
    const w = wired({ optimise: 'smaller' }); const p = await prepareUpload(w.input, w.ports);
    expect(p.ok).toBe(true); expect(w.api.findDuplicateDocuments).toHaveBeenCalledTimes(1);
    expect(w.asked[0]!.hashes.slice().sort()).toEqual([node(optimised), node(original)].sort()); expect(w.asked[0]!.token).toBe('token-synthetic');
  });
  it('STORY-009 AC-6 a re-shared original of a document that was saved optimised: it matches through source_sha256 (the stub answers from rows seeded like the database)', async () => {
    const w = wired({ optimise: 'smaller', rows: [{ sha256: node(optimised), source_sha256: node(original) }] });
    const p = await prepareUpload(w.input, w.ports); expect(p.ok && p.duplicates).toEqual({ ok: true, matches: [MATCH] });
    const onlyOriginal = wired({ optimise: 'smaller', rows: [{ sha256: node(enc.encode('another build of the optimiser')), source_sha256: node(original) }] });
    const q = await prepareUpload(onlyOriginal.input, onlyOriginal.ports); expect(q.ok && q.duplicates).toEqual({ ok: true, matches: [MATCH] });
  });
  it('STORY-009 AC-6 a file stored as it was picked: the call has one entry, not two identical ones', async () => {
    const w = wired({ optimise: 'same-as-picked' }); await prepareUpload(w.input, w.ports); expect(w.asked[0]!.hashes).toEqual([node(original)]);
  });
  it('STORY-009 AC-6 the hash is taken on the bytes the PUT sends: the PUT body hashes to one of the two sent', async () => {
    const puts: Uint8Array[] = []; vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => { puts.push(init.body as Uint8Array); return { ok: true } as Response; }));
    const w = wired({ optimise: 'smaller' }); const p = await prepareUpload(w.input, w.ports); if (!p.ok) throw new Error('prepare refused');
    const out = await p.commit(); expect(out.ok).toBe(true); expect(puts).toHaveLength(1);
    expect(w.asked[0]!.hashes).toContain(node(puts[0]!)); expect(w.api.createUpload.mock.calls[0]![1]).toMatchObject({ sha256: node(puts[0]!), source_sha256: node(original) });
  });
  it('STORY-009 AC-6 the check\'s request failing (an API that throws) is { ok: false } and the upload is still prepared', async () => {
    const w = wired({ optimise: 'smaller' }); w.api.findDuplicateDocuments.mockRejectedValueOnce(new TypeError('Failed to fetch CANARY-1'));
    const p = await prepareUpload(w.input, w.ports); expect(p.ok && p.duplicates).toEqual({ ok: false });
  });
  it('STORY-009 AC-6 no session token: { ok: false }, nothing sent', async () => {
    const w = wired({ optimise: 'smaller' }); const ports = { ...w.ports, ...browserPorts({ api: w.api as unknown as FamilyApi, token: async () => null }) , engines: w.ports.engines };
    const p = await prepareUpload(w.input, ports); expect(p.ok && p.duplicates).toEqual({ ok: false }); expect(w.api.findDuplicateDocuments).not.toHaveBeenCalled();
  });
});
