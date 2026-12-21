// STORY-096 AC3 for the upload flow (S5-A6): with log capture on, no person name, doctor, lab, page text, value or file name of the synthetic fixtures appears in anything the job logs, prints or answers, on any path.
// The job (packages/core/src/extraction/upload-job.ts, see STORY-006.single-copy.test.ts) is driven through every failure and the success; what it passes to `log`, what reaches the console and what it returns are captured.
// The events and codes it may log are registered in packages/core/src/log-codes.json: the event `upload_failed` and, as `errorCode`, one of the outcome codes of the job. The backend half (the function logs) is
// STORY-057.upload-fields.int.test.ts (a refusal carries no value) and docs/testing/s5/S5-A6.md. Contract: docs/testing/s5/S5-A6.md. Synthetic strings only.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { runUpload } from '../src/extraction/upload-job.ts';

const FIX = ['Asha Synthetic', 'Dr Synthetic Rao', 'Synthetic Lab North', 'Hemoglobin 13.2 g/dL', 'asha-report-final.pdf', 'Total Cholesterol 182'];
const bytes = new TextEncoder().encode('%PDF-1.7 ' + FIX.join(' ') + ' '.repeat(100));
const CODES = ['too_large', 'unsupported_type', 'page_too_long', 'forbidden', 'not_found', 'rate_limited', 'try_again_later', 'offline', 'save_failed', 'encrypted', 'unreadable', 'too_many_pages', 'too_many_objects', 'timeout', 'verification_failed', 'bad_pages'];

function scenario(o: { strip?: unknown; create?: unknown; save?: boolean; put?: boolean; complete?: string; type?: string; size?: number; throwIn?: string }) {
  const logs: unknown[] = []; const ports = {
    limits: { maxUploadBytes: 10_000 },
    engines: {
      strip: vi.fn((o.strip ?? (async () => ({ ok: true, bytes, pageCount: 2 }))) as never), optimise: vi.fn(async () => ({ ok: false })),
      cleanImage: vi.fn(async () => ({ ok: true, bytes })), pageTexts: vi.fn(async () => [FIX[3]!, FIX[5]!]),
    },
    hash: vi.fn(async () => 'a'.repeat(64)),
    api: {
      createUpload: vi.fn(async () => (o.create ?? { ok: true, documentId: 'doc-1', url: 'https://storage.example.test/x', headers: {}, duplicate: false }) as never),
      savePages: vi.fn(async () => { if (o.throwIn === 'save') throw new Error(FIX.join(' ')); return o.save ?? true; }), put: vi.fn(async () => o.put ?? true), complete: vi.fn(async () => (o.complete ?? 'ready') as never),
    },
    log: vi.fn((e: string, f?: unknown) => { logs.push([e, f]); }),
  };
  const input = { profileId: 'profile-1', file: { type: o.type ?? 'application/pdf', size: o.size ?? bytes.length, read: async () => bytes }, docType: 'lab_report', docDate: '2026-06-14', labOrHospital: FIX[2], doctor: FIX[1], isHandwritten: false };
  return { ports, input, logs };
}

describe('STORY-096 AC3 the upload flow prints and logs nothing of the synthetic fixtures', () => {
  const cases: [string, Parameters<typeof scenario>[0]][] = [
    ['success', {}], ['a refused strip', { strip: async () => ({ ok: false, reason: 'verification_failed' }) }], ['a strip that throws with the text in its message', { strip: async () => { throw new Error(FIX.join(' ')); } }],
    ['a forbidden answer', { create: { ok: false, code: 'forbidden' } }], ['a server answer that carries text', { create: { ok: false, code: FIX[0] } }], ['a page save that throws with the text in its message', { throwIn: 'save' }],
    ['a failed PUT', { put: false }], ['an invalid completion', { complete: 'invalid' }], ['a wrong type', { type: 'application/zip' }], ['a file over the cap', { size: 10_001 }],
  ];
  it.each(cases)('STORY-096 AC3 %s: nothing of the fixtures is in the log lines, the console or the answer', async (_n, o) => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const s = scenario(o); const r = await runUpload(s.input as never, s.ports as never);
    const printed = JSON.stringify(spies.map((x) => x.mock.calls)); for (const x of spies) x.mockRestore();
    const everything = JSON.stringify([s.logs, printed, r]); for (const f of FIX) expect(everything, f).not.toContain(f);
    expect(printed).toBe('[[],[],[],[],[]]');
  });
  it('STORY-096 AC3 the job logs only the registered event upload_failed with a registered error code and no other field', async () => {
    const reg = JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/log-codes.json'), 'utf8')) as { events: string[]; errorCodes: string[] };
    expect(reg.events).toContain('upload_failed'); for (const c of CODES) expect(reg.errorCodes, c).toContain(c);
    for (const [, o] of cases) { const s = scenario(o); await runUpload(s.input as never, s.ports as never); for (const [e, f] of s.logs as [string, { errorCode: string }][]) { expect(e).toBe('upload_failed'); expect(Object.keys(f)).toEqual(['errorCode']); expect(CODES).toContain(f.errorCode); } }
  });
  it('STORY-096 AC3 the job never receives a file name: its input has no name field, and the answer has none', async () => {
    const s = scenario({}); expect(Object.keys(s.input.file).sort()).toEqual(['read', 'size', 'type']); const r = await runUpload(s.input as never, s.ports as never); expect(JSON.stringify(r)).not.toMatch(/\.pdf/);
  });
});
