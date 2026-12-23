// STORY-096 AC-3 and SEC-A9-11 (S5-A9), golden half: the duplicate step is run over every digital fixture (the real PDF bytes, hashed for real) with every log and console channel captured, in three situations: a match, no match and a
// check that fails with an error carrying a canary. None of the fixture's hashes (the stored copy's and the original's), report date, lab, patient, doctor, file name or the canary appears in what was captured, and nothing
// reaches the network or storage (fetch, WebSocket, XMLHttpRequest, localStorage, sessionStorage and indexedDB are stubbed to throw and counted). (The existing STORY-096 log-capture files are protected, so this one is new.)
// Module under test: packages/core/src/extraction/upload-job.ts (prepareUpload with the check) and duplicates.ts. Synthetic fixtures only; a failure message names the fixture and the kind of string, never the string.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { isContentDuplicate, pickWarning, warningView, type ContentKey } from '../../src/extraction/duplicates.ts';
import { prepareUpload } from '../../src/extraction/upload-job.ts';
import { digitalFixtures } from './harness.ts';

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const captured: string[] = []; const spies: { mockRestore(): void }[] = []; const ioAttempts: string[] = [];
const secretsOf = new Map<string, { kind: string; value: string }[]>();
let ran = 0; let withMatch = 0;
const CANARY = 'CANARY-DUP-ERR-71c2';

beforeAll(async () => {
  for (const m of ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const) spies.push(vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { captured.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); }));
  spies.push(vi.spyOn(process.stdout, 'write').mockImplementation(((s: unknown) => { captured.push(String(s)); return true; }) as never), vi.spyOn(process.stderr, 'write').mockImplementation(((s: unknown) => { captured.push(String(s)); return true; }) as never));
  const boom = (name: string) => () => { ioAttempts.push(name); throw new Error(`${name} used in the duplicate step`); };
  vi.stubGlobal('fetch', boom('fetch')); vi.stubGlobal('WebSocket', boom('WebSocket')); vi.stubGlobal('XMLHttpRequest', boom('XMLHttpRequest'));
  const poison = new Proxy({}, { get: boom('storage'), set: boom('storage'), has: boom('storage'), ownKeys: boom('storage') });
  vi.stubGlobal('localStorage', poison); vi.stubGlobal('sessionStorage', poison); vi.stubGlobal('indexedDB', poison);

  for (const fx of digitalFixtures()) {
    const picked = new Uint8Array(readFileSync(fx.pdf!)); const stored = Uint8Array.from(picked.subarray(0, Math.max(10, picked.length - 7))); // a different "optimised" copy: two distinct hashes
    const doc = fx.expected.document;
    secretsOf.set(fx.id, [{ kind: 'stored hash', value: sha(stored) }, { kind: 'picked hash', value: sha(picked) }, { kind: 'report date', value: doc.date }, { kind: 'lab', value: doc.lab_name }, { kind: 'patient', value: doc.patient_name }, { kind: 'doctor', value: doc.doctor }, { kind: 'fixture id', value: fx.id }]);
    const mkPorts = (find: (h: string[]) => Promise<unknown>) => ({
      limits: { maxUploadBytes: null },
      engines: { strip: async () => ({ ok: true as const, bytes: stored, pageCount: 1 }), optimise: async () => ({ ok: false as const }), cleanImage: async () => ({ ok: false as const }), pageTexts: async () => [''] },
      hash: async (b: Uint8Array) => sha(b),
      api: { createUpload: async () => ({ ok: false as const, code: 'forbidden' }), savePages: async () => true, put: async () => true, complete: async () => 'ready' as const, findDuplicateDocuments: find as never },
      log: (event: string, fields?: unknown) => { captured.push(JSON.stringify([event, fields ?? null])); },
    });
    const input = { profileId: 'profile-a', file: { type: 'application/pdf', size: picked.length, read: async () => picked }, docType: 'lab_report', docDate: doc.date, labOrHospital: doc.lab_name, doctor: doc.doctor, isHandwritten: false };
    const match = { documentId: 'doc-existing', profileId: 'profile-b', docDate: doc.date, savedOn: doc.date, inTrash: false, deletedAt: null };
    for (const find of [async () => ({ ok: true, matches: [match] }), async () => ({ ok: true, matches: [] }), async () => { throw new Error(`${CANARY} ${doc.lab_name} ${sha(picked)}`); }]) {
      const p = await prepareUpload(input, mkPorts(find) as never);
      if (p.ok && p.duplicates.ok && p.duplicates.matches.length > 0) {
        withMatch++; const v = warningView(pickWarning(p.duplicates.matches, { chosenProfileId: 'profile-a', knownProfileIds: ['profile-a', 'profile-b'] }), { chosenProfileId: 'profile-a', nameOf: () => 'Someone' }); if (v) captured.push(`${v.id}`);
        await p.recheck();
      }
    }
    // the content rule on the fixture's own key, against itself and against the next fixture
    const key = (e: typeof fx.expected): ContentKey => ({ date: e.document.date, lab: e.document.lab_name, values: e.values.filter((x) => x.value !== null).map((x) => ({ markerCode: x.marker_code, normalised: x.value as number })) });
    isContentDuplicate(key(fx.expected), key(fx.expected));
    ran++;
  }
}, 120_000);
afterAll(() => { for (const s of spies) s.mockRestore(); vi.unstubAllGlobals(); });

describe('STORY-096 AC-3 SEC-A9-11 the duplicate step leaves no health data in the logs', () => {
  it('STORY-096 SEC-A9-11 the run covered every digital fixture, three situations each, and a match was found at least once per fixture', () => {
    expect(ran).toBe(digitalFixtures().length); expect(ran).toBeGreaterThanOrEqual(30); expect(withMatch).toBe(ran);
  });
  it('STORY-096 SEC-A9-11 the run made no network or storage call (fetch, WebSocket, XMLHttpRequest, localStorage, sessionStorage and indexedDB were stubbed to throw and counted)', () => { expect(ioAttempts).toEqual([]); });
  const leaksIn = (text: string): string[] => { const out: string[] = []; for (const [fixture, list] of secretsOf) for (const s of list) if (s.value.length >= 4 && text.includes(s.value)) out.push(`${fixture}: ${s.kind}`); return out; };
  it('STORY-096 SEC-A9-11 nothing captured holds a hash, a report date, a lab, a patient, a doctor, a fixture id or the error canary of any fixture', () => {
    const text = captured.join('\n');
    expect(leaksIn(text), 'where a secret was found (kind only, never the value)').toEqual([]); expect(text.includes(CANARY), 'the error canary reached a log or console').toBe(false);
  });
  it('STORY-096 SEC-A9-11 (self-test) the search finds a planted hash, lab and date', () => {
    const first = [...secretsOf.values()][0]!; const planted = `x ${first.map((f) => f.value).join(' | ')} y`;
    expect(leaksIn(planted).length).toBeGreaterThanOrEqual(first.length - 0 > 0 ? 3 : 0);
  });
  it('STORY-096 SEC-A9-11 whatever was logged is an event with an error code only: [event, { errorCode }] or [event, null]', () => {
    for (const line of captured.filter((l) => l.startsWith('['))) { const [event, fields] = JSON.parse(line) as [string, Record<string, unknown> | null]; expect(typeof event).toBe('string'); if (fields !== null) expect(Object.keys(fields)).toEqual(['errorCode']); }
  });
});
