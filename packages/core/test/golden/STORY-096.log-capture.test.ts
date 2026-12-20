// STORY-096 AC-3, golden half (S5-A2): the whole golden extraction run is made with every log and console channel captured; none of the synthetic fixtures' person names, lab names, doctor names,
// marker names, values, raw text or file names appears in what was captured (DOCUMENT_PIPELINE 14 and 15.2 #12). The upload, review, trash and export flows are captured by their own PRs.
// Module under test: everything extractValues touches. Contract: docs/testing/s5/S5-A2.md. (The story names packages/core/test/STORY-096.log-capture.test.ts; this half sits with the golden suite
// because it needs the PDFs and PDF.js. TRACEABILITY follows.)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { extractValues, parseDocument } from '../../src/extraction/extract.ts';
import { digitalFixtures, ws, loadFixtures, textLayer } from './harness.ts';

const captured: string[] = [];
const spies: { mockRestore(): void }[] = [];
const ioAttempts: string[] = [];
let ran = 0;

beforeAll(async () => {
  for (const m of ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const) spies.push(vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { captured.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); }));
  const out = vi.spyOn(process.stdout, 'write').mockImplementation(((s: unknown) => { captured.push(String(s)); return true; }) as never);
  const err = vi.spyOn(process.stderr, 'write').mockImplementation(((s: unknown) => { captured.push(String(s)); return true; }) as never);
  spies.push(out, err);
  // no network I/O during the run: any fetch or WebSocket use throws, and is also counted so that a catch in the code under test cannot hide it
  vi.stubGlobal('fetch', () => { ioAttempts.push('fetch'); throw new Error('network I/O in the golden run'); });
  vi.stubGlobal('WebSocket', class { constructor() { ioAttempts.push('WebSocket'); throw new Error('network I/O in the golden run'); } });
  for (const fx of digitalFixtures()) {
    const pages = await textLayer(fx);
    extractValues(pages);
    parseDocument([...pages, null as never]); // the failure path too: an unreadable page
    ran++;
  }
}, 120_000);
afterAll(() => { for (const s of spies) s.mockRestore(); vi.unstubAllGlobals(); });

/** every string of the fixtures that identifies a person, a place, a test or a result */
function secrets(): string[] {
  const set = new Set<string>();
  for (const fx of loadFixtures()) {
    const e = fx.expected;
    for (const s of [e.document.patient_name, e.document.lab_name, e.document.doctor, fx.id, 'report.pdf', 'expected.json']) set.add(s);
    for (const v of e.values) for (const s of [v.raw_name, v.value_text, v.unit, v.ref_range_text, v.panel]) if (ws(s).length >= 4) set.add(ws(s));
  }
  return [...set].filter((s) => s.length >= 4);
}

describe('STORY-096 AC-3 the golden run leaves no health data in the logs', () => {
  it('STORY-096 AC-3 the run covered every digital fixture, and there are enough strings to look for', () => {
    expect(ran).toBe(digitalFixtures().length);
    expect(ran).toBeGreaterThanOrEqual(30);
    expect(secrets().length).toBeGreaterThan(150);
  });

  it('STORY-096 AC-3 the run made no network call (fetch and WebSocket were stubbed to throw)', () => {
    expect(ioAttempts).toEqual([]);
  });

  it('STORY-096 AC-3 nothing captured contains a patient name, a lab, a doctor, a marker name, a printed value, a unit, a range, a panel, or a fixture or file name', () => {
    const text = captured.join('\n');
    const leaks = secrets().filter((s) => text.includes(s));
    expect(leaks).toEqual([]);
  });

  it('STORY-096 AC-3 whatever was logged is an event code with the allowed fields only, one JSON line each (the logger of STORY-096 AC-2)', () => {
    // KEEP THIS STRICT: the leak search above skips strings under 4 characters (a value such as 182), so this test is the only thing that catches them.
    // It must never be loosened to accept free-text lines: every captured line is a JSON event with the allowed fields, or the test fails.
    for (const line of captured.join('\n').split('\n').filter((l) => l.trim() !== '')) {
      const j = JSON.parse(line) as Record<string, unknown>;
      expect(typeof j.event, line).toBe('string');
      for (const k of Object.keys(j)) expect(['event', 'appVersion', 'count', 'durationMs', 'errorCode'], line).toContain(k);
    }
  });
});
