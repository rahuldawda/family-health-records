// STORY-009 AC-6 and SEC-A9-14 (S5-A9, Android): the hash is taken on the file as it will be stored and on the original as picked, and both go to the duplicate check in one call through the phone's real ports (phoneUpload: its wiring to
// the API and the token), with the engines and the digest given as fakes. A re-shared original of an already-optimised document is caught through source_sha256. Synthetic bytes only; no message prints a hash.
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { prepareUpload } from '@fhr/core';
import { phoneUpload, type PhoneDeps } from '../src/upload/ports.ts';

const node = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const enc = new TextEncoder();
const original = enc.encode('%PDF-1.7 original page1 page2 page3 ' + 'o'.repeat(3000));
const cleaned = enc.encode('%PDF-1.7 cleaned page1 page2 page3 ' + 'c'.repeat(2000));
const optimised = enc.encode('%PDF-1.7 optimised page1 page3 ' + 'p'.repeat(800));
const MATCH = { documentId: 'doc-1', profileId: 'p-1', docDate: '2026-03-14', savedOn: '2026-03-15', inTrash: false, deletedAt: null };

function wired(o: { stored: 'optimised' | 'cleaned' | 'picked'; rows?: { sha256: string; source_sha256: string }[]; token?: string | null }) {
  const asked: { token: string; hashes: string[] }[] = []; const puts: Uint8Array[] = [];
  const api = {
    findDuplicateDocuments: vi.fn(async (token: string, hashes: string[]) => { asked.push({ token, hashes }); return { ok: true as const, matches: (o.rows ?? []).filter((r) => hashes.includes(r.sha256) || hashes.includes(r.source_sha256)).map(() => MATCH) }; }),
    createUpload: vi.fn(async (_t: string, _body: Record<string, unknown>) => ({ ok: true as const, documentId: 'doc-new', url: 'https://storage.example.test/put', headers: {}, duplicate: false })),
    savePages: vi.fn(async () => true), completeUpload: vi.fn(async () => 'ready' as const),
  };
  const deps: PhoneDeps = {
    api: api as never, token: async () => (o.token === undefined ? 'token-synthetic' : o.token),
    engines: { prepare: async () => ({ ok: true, bytes: o.stored === 'picked' ? original : cleaned, pageCount: 3 }), positioned: async () => [{ page: 1, width: 1, height: 1, items: [{ text: 'page one', x: 0, y: 0, w: 1, h: 1 }] }] },
    writeTemp: async () => ({ path: '/tmp/engine', remove: async () => {} }),
    digest: async (b) => node(b), put: async (_u, _h, b) => { puts.push(b); return true; },
  };
  const real = phoneUpload(deps).ports;
  const ports = { ...real, engines: { ...real.engines,
    strip: async () => ({ ok: true as const, bytes: o.stored === 'picked' ? original : cleaned, pageCount: 3 }),
    optimise: async () => (o.stored === 'optimised' ? { ok: true as const, bytes: optimised, pageCount: 2, removedPages: 1 } : { ok: false as const }),
    pageTexts: async () => ['page one text'] } };
  const input = { profileId: 'p-ravi', file: { type: 'application/pdf', size: original.length, read: async () => original }, docType: 'lab_report', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false };
  return { api, asked, puts, ports, input };
}

describe('STORY-009 AC-6 SEC-A9-14 both hashes go to the check in one call (phone ports)', () => {
  it('STORY-009 AC-6 the original as picked is hashed as source_sha256 and the optimised bytes as sha256: both go to findDuplicateDocuments in one call, with the person\'s token', async () => {
    const w = wired({ stored: 'optimised' }); const p = await prepareUpload(w.input, w.ports);
    expect(p.ok).toBe(true); expect(w.api.findDuplicateDocuments).toHaveBeenCalledTimes(1);
    expect(w.asked[0]!.hashes.slice().sort()).toEqual([node(optimised), node(original)].sort()); expect(w.asked[0]!.token).toBe('token-synthetic');
    if (p.ok) { await p.commit(); expect(w.api.createUpload.mock.calls[0]![1]).toMatchObject({ sha256: node(optimised), source_sha256: node(original) }); }
  });
  it('STORY-009 AC-6 a re-shared original of a document saved from an optimised copy matches through source_sha256, even if this build\'s optimiser would give other bytes', async () => {
    const w = wired({ stored: 'optimised', rows: [{ sha256: node(enc.encode('the optimised copy saved earlier by another build')), source_sha256: node(original) }] });
    const p = await prepareUpload(w.input, w.ports); expect(p.ok && p.duplicates).toEqual({ ok: true, matches: [MATCH] });
  });
  it('STORY-009 AC-6 a file stored as it was picked: the two hashes are equal and the call has one entry', async () => {
    const w = wired({ stored: 'picked' }); await prepareUpload(w.input, w.ports); expect(w.asked[0]!.hashes).toEqual([node(original)]);
  });
  it('STORY-009 AC-6 the hash is taken on the bytes the PUT sends', async () => {
    const w = wired({ stored: 'optimised' }); const p = await prepareUpload(w.input, w.ports); if (!p.ok) throw new Error('prepare refused');
    const out = await p.commit(); expect(out.ok).toBe(true); expect(w.puts).toHaveLength(1); expect(w.asked[0]!.hashes).toContain(node(w.puts[0]!));
  });
  it('STORY-009 AC-6 the API throwing or refusing is { ok: false }, and the upload is still prepared (Save stays possible)', async () => {
    const a = wired({ stored: 'optimised' }); a.api.findDuplicateDocuments.mockRejectedValueOnce(new TypeError('Failed to fetch CANARY-2'));
    const pa = await prepareUpload(a.input, a.ports); expect(pa.ok && pa.duplicates).toEqual({ ok: false });
    const b = wired({ stored: 'optimised', token: null }); const pb = await prepareUpload(b.input, b.ports); expect(pb.ok && pb.duplicates).toEqual({ ok: false }); expect(b.api.findDuplicateDocuments).not.toHaveBeenCalled();
  });
  it('STORY-009 SEC-A9-14 nothing of the check is kept by the ports after prepare: the digest is called for the stored copy and the picked file only', async () => {
    const w = wired({ stored: 'optimised' }); const seen: string[] = []; const digest = w.ports.hash; w.ports.hash = async (b: Uint8Array) => { const h = await digest(b); seen.push(h); return h; };
    await prepareUpload(w.input, w.ports); expect(seen.slice().sort()).toEqual([node(optimised), node(original)].sort());
  });
});
