// STORY-011 security 2.3 and 2.9 (S5-A8), golden: the whole golden run of both suggesters over every digital fixture is made with every log and console channel captured. None of the fixtures' patient
// names, lab names, doctor names or date strings appears in what was captured; the run made no network call; and with the suggester forced to throw (the message holds a canary) at most a registered
// event code is captured, never the message. (A new file: the STORY-096 log-capture golden is protected and covers the extraction run; this one covers the suggesters.) Synthetic data only.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { suggestDocumentType } from '../../src/extraction/doc-type.ts';
import { suggestForUpload, suggestMetadata } from '../../src/extraction/metadata.ts';
import { GOLDEN_TODAY, POOL, POOL_IDS, textRuns } from './metadata-harness.ts';
import { loadFixtures, ws } from './harness.ts';

const captured: string[] = [];
const spies: { mockRestore(): void }[] = [];
const ioAttempts: string[] = [];
let ran = 0;
const CANARY = 'CANARY-GOLDEN-ERR';

beforeAll(async () => {
  const runs = await textRuns(); // reads the PDFs before the channels are captured (the harness is not under test)
  for (const m of ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const) spies.push(vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { captured.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); }));
  spies.push(vi.spyOn(process.stdout, 'write').mockImplementation(((s: unknown) => { captured.push(String(s)); return true; }) as never));
  spies.push(vi.spyOn(process.stderr, 'write').mockImplementation(((s: unknown) => { captured.push(String(s)); return true; }) as never));
  vi.stubGlobal('fetch', () => { ioAttempts.push('fetch'); throw new Error('network I/O in the golden run'); });
  vi.stubGlobal('WebSocket', class { constructor() { ioAttempts.push('WebSocket'); throw new Error('network I/O in the golden run'); } });
  for (const r of runs) {
    suggestDocumentType(r.text);
    suggestMetadata(r.texts, POOL, POOL_IDS, GOLDEN_TODAY);
    suggestForUpload(r.pages, POOL, POOL_IDS, GOLDEN_TODAY);
    ran++;
  }
  // the failure paths, through the one call of the upload screens (it never throws): an unreadable page, a page list that throws when read, a pool that throws; each message holds the canary
  const boom = () => { throw new Error(CANARY); };
  suggestForUpload([null as never], POOL, POOL_IDS, GOLDEN_TODAY);
  suggestForUpload(new Proxy(runs[0]!.pages, { get: boom, has: boom, ownKeys: boom }) as never, POOL, POOL_IDS, GOLDEN_TODAY);
  suggestForUpload(runs[0]!.pages, new Proxy([], { get: boom, has: boom, ownKeys: boom }) as never, POOL_IDS, GOLDEN_TODAY);
  suggestDocumentType({ toString: boom, [Symbol.toPrimitive]: boom } as never);
}, 120_000);
afterAll(() => { for (const s of spies) s.mockRestore(); vi.unstubAllGlobals(); });

/** every string of the fixtures that identifies a person, a place or a date of a report */
function secrets(): string[] {
  const set = new Set<string>();
  for (const fx of loadFixtures()) {
    const e = fx.expected.document as { patient_name: string; lab_name: string; doctor: string; date: string; dates?: Record<string, string> };
    for (const s of [e.patient_name, e.lab_name, e.doctor, fx.id]) set.add(s);
    for (const d of [e.date, ...Object.values(e.dates ?? {})]) { set.add(d); set.add(d.split('-').reverse().join('-')); set.add(d.split('-').reverse().join('/')); }
  }
  return [...set].map(ws).filter((s) => s.length >= 4 && s !== 'N/A');
}

describe('STORY-011 security 2.3 the golden run of the suggesters leaves no health data in the logs', () => {
  it('STORY-011 2.3 the run covered every digital fixture, and there are enough strings to look for', () => {
    expect(ran).toBeGreaterThanOrEqual(30);
    expect(secrets().length).toBeGreaterThan(60);
  });
  it('STORY-011 2.1 the run made no network call (fetch and WebSocket were stubbed to throw)', () => {
    expect(ioAttempts).toEqual([]);
  });
  it('STORY-011 2.3 nothing captured contains a patient name, a lab, a doctor, a date of a fixture, or a fixture id', () => {
    const text = captured.join('\n');
    const leaks = secrets().filter((s) => text.includes(s)).map((s) => `${s.length} characters`);
    expect(leaks).toEqual([]);
  });
  it('STORY-011 2.3 and 2.4 with the suggester forced to throw, the exception\'s message is in no captured line', () => {
    expect(captured.join('\n')).not.toContain(CANARY);
  });
  it('STORY-011 2.3 whatever was captured is a registered event with a registered code and no other field (a failure is a code, never a message)', () => {
    const reg = JSON.parse(readFileSync(new URL('../../src/log-codes.json', import.meta.url), 'utf8')) as { events: string[]; errorCodes: string[] };
    for (const line of captured.join('\n').split('\n').map((l) => l.trim()).filter(Boolean)) {
      const o = JSON.parse(line) as Record<string, unknown>; // a captured line that is not one JSON object is a failure of this test
      expect(reg.events, 'a registered event').toContain(o.event);
      for (const k of Object.keys(o)) expect(['event', 'appVersion', 'count', 'durationMs', 'errorCode'], `field ${k}`).toContain(k);
      if (typeof o.errorCode === 'string') expect(reg.errorCodes).toContain(o.errorCode);
    }
  });
});
