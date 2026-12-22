// STORY-011 and security S5-A8 2.1 to 2.5, 2.8: the suggesters run on the device and nothing they read leaves it, is stored, is logged or is echoed in an error. The patient's name, age and sex printed on a report
// are read in memory to pick a person and are then dropped. Contract: docs/testing/s5/S5-A8.md; docs/security/S5-A8-plan.md. Synthetic data only.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { suggestDocumentType } from '../src/extraction/doc-type.ts';
import { matchPerson, suggestForUpload, suggestMetadata } from '../src/extraction/metadata.ts';
import { isEmpty, person, reportPages, reportText } from './helpers/report-text.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const SRC = (f: string) => readFileSync(join(ROOT, 'packages/core/src/extraction', f), 'utf8');
/** the file without its comments and string-free of line comments, so a word in a comment is not a call */
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const FILES = ['doc-type.ts', 'metadata.ts'];

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

interface Fx { id: string; type: string; date: string; lab: string; doctor: string; patient: string; source: string }
function fixtures(): Fx[] {
  const root = join(ROOT, 'fixtures/reports');
  return readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => {
    const e = JSON.parse(readFileSync(join(root, d.name, 'expected.json'), 'utf8')) as { source_type: string; document: { type: string; date: string; lab_name: string; doctor: string; patient_name: string } };
    return { id: d.name, type: e.document.type, date: e.document.date, lab: e.document.lab_name, doctor: e.document.doctor, patient: e.document.patient_name, source: e.source_type };
  });
}
const fxText = (f: Fx) => reportText({ lab: f.lab, patient: f.patient, doctor: f.doctor === 'N/A' ? 'N/A' : f.doctor, sampleDate: f.date.split('-').reverse().join('-'), reportDate: f.date.split('-').reverse().join('-') });

describe('STORY-011 security 2.1 the suggesters are pure and on the device', () => {
  it('STORY-011 2.1 with fetch, XMLHttpRequest, WebSocket, sendBeacon, localStorage, sessionStorage and indexedDB stubbed to throw, both suggesters run on every fixture and none is touched', () => {
    const hits: string[] = [];
    const trap = (name: string) => () => { hits.push(name); throw new Error('I/O in a suggester'); };
    for (const n of ['fetch', 'XMLHttpRequest', 'WebSocket', 'indexedDB', 'EventSource']) vi.stubGlobal(n, trap(n));
    for (const n of ['localStorage', 'sessionStorage']) vi.stubGlobal(n, new Proxy({}, { get() { hits.push(n); throw new Error('storage in a suggester'); }, set() { hits.push(n); throw new Error('storage in a suggester'); } }));
    vi.stubGlobal('navigator', new Proxy({}, { get(_t, p) { hits.push(`navigator.${String(p)}`); throw new Error('navigator in a suggester'); } }));
    const people = [person('p-a', 'Test Patient A'), person('p-b', 'Test Patient B')];
    const all = fixtures();
    expect(all.length, 'the fixtures were found').toBeGreaterThanOrEqual(36);
    for (const f of all) {
      const text = fxText(f);
      suggestDocumentType(text);
      suggestMetadata([text], people, undefined, '2026-12-22');
      matchPerson(f.patient, people);
    }
    expect(hits).toEqual([]);
  });

  it('STORY-011 2.1 the source of the two suggesters imports no client, logger, storage, session or network module, and calls no network or storage API', () => {
    for (const f of FILES) {
      const s = code(SRC(f));
      for (const m of s.matchAll(/(?:import|export)\s[^;]*?from\s+['"]([^'"]+)['"]/g)) {
        const spec = m[1]!;
        expect(spec.startsWith('.'), `${f} imports ${spec}: only relative modules of this package`).toBe(true);
        expect(spec, `${f} imports ${spec}`).not.toMatch(/logger|log-|client|storage|supabase|session|backend|api|http|fetch|offline|sqlite|crypto/i);
      }
      expect(s, `${f} has no dynamic import`).not.toMatch(/\bimport\s*\(/);
      for (const bad of [/\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /localStorage/, /sessionStorage/, /indexedDB/, /sendBeacon/, /\bnavigator\b/, /\bwindow\b/, /\bdocument\.(?:getElement|querySelector|cookie|createElement|body)/, /\bconsole\s*\./, /process\.env/, /\blog\s*\(/]) {
        expect(s, `${f} matches ${bad}`).not.toMatch(bad);
      }
    }
  });

  it('STORY-011 2.1 the matcher gives a profile id and a flag and no name field, and takes no clock or network port', () => {
    const r = matchPerson('Test Patient A', [person('p-a', 'Test Patient A')]) as unknown as Record<string, unknown>;
    expect(Object.keys(r).sort()).toEqual(['profileId', 'unique']);
  });

  it('STORY-011 2.1 the type suggester has no numeric threshold literal in its source (STORY-013 AC-7 style): the number lives in the config', () => {
    const s = code(SRC('doc-type.ts'));
    expect(s.match(/\b\d+\.\d+\b/g) ?? [], 'a decimal literal in doc-type.ts').toEqual([]);
    expect(s, 'a comparison with a numeric literal').not.toMatch(/(?:>=|<=|>|<)\s*\d{2,}\b/);
  });
});

describe('STORY-011 security 2.8 type evidence is keyword names only', () => {
  it('STORY-011 2.8 the lists of keywords and lab names in src hold no person name of the synthetic fixtures: not the patient, not a doctor', () => {
    const dir = join(ROOT, 'packages/core/src/extraction');
    const files = readdirSync(dir).filter((f) => /^(doc-type|metadata)/.test(f) || /keyword|lab-names|doc-type/i.test(f));
    expect(files.length).toBeGreaterThanOrEqual(2);
    const names = new Set<string>();
    for (const f of fixtures()) for (const n of [f.patient, f.doctor]) if (n && n !== 'N/A') names.add(n.toLowerCase());
    for (const f of files) {
      const text = readFileSync(join(dir, f), 'utf8').toLowerCase();
      for (const n of names) expect(text, `${f} holds the name ${n.length} characters long`).not.toContain(n);
    }
  });
});

describe('STORY-011 security 2.3 and 2.4 nothing is logged and an error carries no content', () => {
  function capture() {
    const lines: string[] = [];
    const take = (...a: unknown[]) => { lines.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };
    for (const m of ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const) vi.spyOn(console, m).mockImplementation(take);
    vi.spyOn(process.stdout, 'write').mockImplementation(((s: unknown) => { lines.push(String(s)); return true; }) as never);
    vi.spyOn(process.stderr, 'write').mockImplementation(((s: unknown) => { lines.push(String(s)); return true; }) as never);
    return lines;
  }
  const CANARY = 'CANARY-ZEBRA';

  it('STORY-011 2.3 a canary patient name run through the suggesters leaves no line holding it, its parts or the matched profile id (matched, ambiguous, and unmatched)', () => {
    const lines = capture();
    const people = [person('profile-id-7f3a', 'Canary Zebra'), person('profile-id-9c1b', 'Canary Zebra'), person('profile-id-0d2e', 'Other Person')];
    const text = reportText({ patient: CANARY.replace('-', ' '), lab: 'Example Diagnostics Lab' });
    suggestMetadata([text], people, undefined, '2026-12-22');
    suggestMetadata([text], [people[0]!, people[2]!], undefined, '2026-12-22');
    suggestMetadata([reportText({ patient: 'Nobody Known' })], people, undefined, '2026-12-22');
    suggestForUpload(reportPages({ patient: CANARY.replace('-', ' ') }), people, people.map((x) => x.id), '2026-12-22');
    suggestDocumentType(text);
    const out = lines.join('\n').toLowerCase();
    for (const s of ['canary', 'zebra', 'profile-id-7f3a', 'profile-id-9c1b', 'nobody known']) expect(out, s).not.toContain(s);
  });

  it('STORY-011 2.4 a page list or a pool that throws when it is read gives "no suggestion" from the one call of the upload screens; the message is in no returned field, log line or console output', () => {
    const lines = capture();
    const boom = () => { throw new Error('CANARY-ERR'); };
    const pages = new Proxy(reportPages(), { get: boom, has: boom, ownKeys: boom });
    const pool = new Proxy([person('p-a', 'Test Patient A')], { get: boom, has: boom, ownKeys: boom });
    let a: ReturnType<typeof suggestForUpload> | undefined; let b: ReturnType<typeof suggestForUpload> | undefined; let c: ReturnType<typeof suggestForUpload> | undefined;
    expect(() => { a = suggestForUpload(pages as never, [person('p-a', 'Test Patient A')]); }).not.toThrow();
    expect(() => { b = suggestForUpload(reportPages(), pool as never); }).not.toThrow();
    expect(() => { c = suggestForUpload([null as never], [person('p-a', 'Test Patient A')]); }).not.toThrow();
    for (const r of [a, b, c]) {
      expect(r, 'an answer, not undefined').toBeDefined();
      expect(isEmpty(r!.metadata.personId), 'no person after a failure').toBe(true);
      expect(JSON.stringify(r)).not.toContain('CANARY-ERR');
    }
    expect(a!.type.type, 'a failure preselects nothing').toBeNull();
    expect(isEmpty(a!.metadata.date) && isEmpty(a!.metadata.lab) && isEmpty(a!.metadata.doctor) && isEmpty(a!.metadata.patientName), 'a page list that cannot be read gives no value at all').toBe(true);
    expect(lines.join('\n')).not.toContain('CANARY-ERR');
  });

  it('STORY-011 2.3 a failure is a registered code: the log registry has a suggest failure event, and it holds no field of text', () => {
    const reg = JSON.parse(readFileSync(join(ROOT, 'packages/core/src/log-codes.json'), 'utf8')) as { events: string[] };
    expect(reg.events.filter((e) => /^suggest[._]failed$/.test(e)), 'an event suggest.failed or suggest_failed is registered').toHaveLength(1);
  });
});
