// STORY-096 AC2 (S5-0a): the logger takes an event code and a fixed set of non-health fields; any other field is dropped, and an allowed field
// with a value that could carry text is dropped too. Contract: docs/testing/s5/S5-0a.md. Synthetic strings only.
//
// Module under test: packages/core/src/logger.ts, exporting
//   ALLOWED_LOG_FIELDS: readonly string[]                       the closed list of field names
//   formatLogLine(event: string, fields?: unknown): string      one JSON object, `event` first, then the kept fields; never throws
//   createLogger(write: (line: string) => void): { log(event: string, fields?: unknown): void }   never throws, even if `write` does
//   log(event: string, fields?: unknown): void                  the default logger; the only place that touches `console`
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ALLOWED_LOG_FIELDS, createLogger, formatLogLine, log } from '../src/logger.ts';

const parse = (line: string) => JSON.parse(line) as Record<string, unknown>;
const lineOf = (event: string, fields?: unknown) => parse(formatLogLine(event, fields));

// What a developer might reach for when logging a failure, and what must never come out of the logger (CLAUDE.md: no health data in logs).
const SECRET = 'Rahul Sharma LDL 187 mg/dL report-2026.pdf';

afterEach(() => vi.restoreAllMocks());

describe('STORY-096 AC2 the allowed fields', () => {
  it('STORY-096 AC2 the allowed list is exactly counts, durations, error codes and the app version', () => {
    expect([...ALLOWED_LOG_FIELDS].sort()).toEqual(['appVersion', 'count', 'durationMs', 'errorCode']);
  });

  it('STORY-096 AC2 an event with every allowed field keeps all four, with the event code first', () => {
    const line = formatLogLine('upload_failed', { count: 3, durationMs: 1250, errorCode: 'rate_limited', appVersion: '1.4.2' });
    expect(parse(line)).toEqual({ event: 'upload_failed', count: 3, durationMs: 1250, errorCode: 'rate_limited', appVersion: '1.4.2' });
    expect(Object.keys(parse(line))[0]).toBe('event');
  });

  it('STORY-096 AC2 an event with no fields is one line holding the event code only', () => {
    expect(lineOf('app_started')).toEqual({ event: 'app_started' });
    expect(lineOf('app_started', {})).toEqual({ event: 'app_started' });
  });

  it.each(['name', 'fullName', 'email', 'value', 'marker', 'markerName', 'text', 'rawText', 'fileName', 'filename', 'objectKey', 'documentId', 'profileId', 'message', 'error', 'stack', 'url', 'token', 'sha256', 'detail'])(
    'STORY-096 AC2 the field "%s" is dropped',
    (name) => {
      expect(lineOf('some_event', { [name]: SECRET, count: 1 })).toEqual({ event: 'some_event', count: 1 });
    },
  );

  it('STORY-096 AC2 the line never contains a dropped value, wherever it hid', () => {
    const line = formatLogLine('some_event', { patient: SECRET, nested: { deep: SECRET }, list: [SECRET], count: 2 });
    expect(line).not.toContain('Rahul');
    expect(line).not.toContain('LDL');
    expect(line).not.toContain('report-2026');
    expect(parse(line)).toEqual({ event: 'some_event', count: 2 });
  });

  it('STORY-096 AC2 only own properties count: an inherited "count" is not read', () => {
    const fields = Object.create({ count: 9 }) as Record<string, unknown>;
    expect(lineOf('some_event', fields)).toEqual({ event: 'some_event' });
  });

  it('STORY-096 AC2 "__proto__" and "constructor" keys are dropped and do not change the output object', () => {
    const fields = JSON.parse('{"__proto__": {"count": 7}, "constructor": "x", "count": 1}') as unknown;
    const out = lineOf('some_event', fields);
    expect(out).toEqual({ event: 'some_event', count: 1 });
    expect(({} as Record<string, unknown>).count).toBeUndefined();
  });
});

const label = (v: unknown): string => (typeof v === 'bigint' ? `${v}n` : v instanceof Error ? 'Error' : v === Infinity ? 'Infinity' : Number.isNaN(v) ? 'NaN' : JSON.stringify(v));
const rows = (xs: [string, unknown][]): [string, string, unknown][] => xs.map(([n, v]) => [n, label(v), v]);

describe('STORY-096 AC2 an allowed field name cannot carry text', () => {
  it.each(rows([
    ['count', 'three'], ['count', SECRET], ['count', -1], ['count', 1.5], ['count', Number.NaN], ['count', Infinity], ['count', 2 ** 53], ['count', null], ['count', { n: 1 }], ['count', [1]], ['count', true], ['count', 10n],
    ['durationMs', '12'], ['durationMs', SECRET], ['durationMs', -5], ['durationMs', Number.NaN], ['durationMs', Infinity], ['durationMs', null], ['durationMs', { ms: 1 }],
    ['errorCode', SECRET], ['errorCode', 'Rahul'], ['errorCode', 'LDL 187'], ['errorCode', 'a b'], ['errorCode', ''], ['errorCode', 'x'.repeat(65)], ['errorCode', 42], ['errorCode', new Error(SECRET)], ['errorCode', { code: 'x' }], ['errorCode', 'report-2026.pdf'], ['errorCode', 'a@b.test'],
    ['appVersion', SECRET], ['appVersion', '1.4'], ['appVersion', 'v1.4.2'], ['appVersion', '1.4.2 Rahul'], ['appVersion', ''], ['appVersion', 142], ['appVersion', '1.4.2-' + 'x'.repeat(40)],
  ]))('STORY-096 AC2 %s = %s is dropped', (name, _label, value) => {
    expect(lineOf('some_event', { [name]: value })).toEqual({ event: 'some_event' });
  });

  it.each(rows([
    ['count', 0], ['count', 12], ['count', Number.MAX_SAFE_INTEGER],
    ['durationMs', 0], ['durationMs', 83.5],
    ['errorCode', 'rate_limited'], ['errorCode', '42501'], ['errorCode', 'invalid_now'], ['errorCode', 'x'.repeat(64)],
    ['appVersion', '1.4.2'], ['appVersion', '0.0.0'], ['appVersion', '1.4.2-beta.1'], ['appVersion', '1.4.2+build.7'],
  ]))('STORY-096 AC2 %s = %s is kept', (name, _label, value) => {
    expect(lineOf('some_event', { [name]: value })).toEqual({ event: 'some_event', [name]: value });
  });

  it('STORY-096 AC2 a bad value drops that field only; the good fields stay', () => {
    expect(lineOf('some_event', { count: 4, errorCode: SECRET, durationMs: 10 })).toEqual({ event: 'some_event', count: 4, durationMs: 10 });
  });
});

describe('STORY-096 AC2 the event code', () => {
  it.each(['upload_failed', 'a', 'purge.done', 'x'.repeat(64)])('STORY-096 AC2 "%s" is a valid event code', (event) => {
    expect(lineOf(event, { count: 1 })).toEqual({ event, count: 1 });
  });

  it.each([SECRET, 'Upload failed', 'UPLOAD', 'upload failed', '', ' ', '1abc', 'x'.repeat(65), 'a/b', 'name=Rahul', 'a\nb'])(
    'STORY-096 AC2 the event code %j is replaced by "invalid_event_code" and its fields are dropped with it',
    (event) => {
      const line = formatLogLine(event, { count: 3, errorCode: 'rate_limited' });
      expect(parse(line)).toEqual({ event: 'invalid_event_code' });
      expect(line).not.toContain('Rahul');
    },
  );

  it.each(rows([['e', undefined], ['e', null], ['e', 42], ['e', { event: 'x' }], ['e', ['x']], ['e', new Error(SECRET)]]))('STORY-096 AC2 the non-string event code %# becomes "invalid_event_code"', (_n, _l, event) => {
    expect(parse(formatLogLine(event as unknown as string, { count: 1 }))).toEqual({ event: 'invalid_event_code' });
  });
});

describe('STORY-096 AC2 the logger never throws and never reads its way around the filter', () => {
  it('STORY-096 AC2 fields that are not an object are ignored', () => {
    for (const bad of [undefined, null, 'Rahul', 42, true, [1, 2], Symbol('s'), () => 1]) {
      expect(lineOf('some_event', bad)).toEqual({ event: 'some_event' });
    }
  });

  it('STORY-096 AC2 a getter that throws, or a Proxy that throws, does not escape and costs only that field', () => {
    const getter = { get count(): number { throw new Error(SECRET); }, durationMs: 5 };
    expect(lineOf('some_event', getter)).toEqual({ event: 'some_event', durationMs: 5 });
    const proxy = new Proxy({}, { ownKeys() { throw new Error(SECRET); }, get() { throw new Error(SECRET); } });
    expect(parse(formatLogLine('some_event', proxy))).toEqual({ event: 'some_event' });
  });

  it('STORY-096 AC2 a circular structure under a dropped key is never serialised', () => {
    const loop: Record<string, unknown> = { who: SECRET };
    loop.self = loop;
    expect(lineOf('some_event', { loop, count: 1 })).toEqual({ event: 'some_event', count: 1 });
  });

  it('STORY-096 AC2 an object with a throwing toString or toJSON is not called', () => {
    const evil = { toString() { throw new Error(SECRET); }, toJSON() { throw new Error(SECRET); } };
    expect(lineOf('some_event', { errorCode: evil, count: 2 })).toEqual({ event: 'some_event', count: 2 });
  });

  it('STORY-096 AC2 a sink that throws does not break the caller', () => {
    const logger = createLogger(() => { throw new Error('disk full'); });
    expect(() => logger.log('some_event', { count: 1 })).not.toThrow();
  });

  it('STORY-096 AC2 createLogger hands the sink exactly one filtered line per call, and nothing else', () => {
    const lines: string[] = [];
    const logger = createLogger((l) => lines.push(l));
    logger.log('upload_failed', { errorCode: 'rate_limited', patient: SECRET });
    logger.log('upload_done');
    expect(lines).toHaveLength(2);
    expect(lines.map(parse)).toEqual([{ event: 'upload_failed', errorCode: 'rate_limited' }, { event: 'upload_done' }]);
    expect(lines.join('')).not.toContain('Rahul');
  });

  it('STORY-096 AC2 the line is a single line of JSON: no newline, even for a hostile event code', () => {
    expect(formatLogLine('a\nb', { count: 1 })).not.toMatch(/[\r\n]/);
    expect(formatLogLine('some_event', { count: 1 })).not.toMatch(/[\r\n]/);
  });
});

describe('STORY-096 AC2 the default logger is the only user of console', () => {
  it('STORY-096 AC2 log() writes one filtered line through console, whichever method it picks', () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    log('some_event', { count: 2, patient: SECRET });
    const calls = spies.flatMap((s) => s.mock.calls);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toHaveLength(1);
    expect(typeof calls[0]![0]).toBe('string');
    expect(parse(calls[0]![0] as string)).toEqual({ event: 'some_event', count: 2 });
  });

  it('STORY-096 AC2 log() with hostile input still writes at most one line and does not throw', () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    expect(() => log(SECRET, { count: SECRET, loop: new Error(SECRET) })).not.toThrow();
    const calls = spies.flatMap((s) => s.mock.calls);
    expect(calls.length).toBeLessThanOrEqual(1);
    expect(JSON.stringify(calls)).not.toContain('Rahul');
  });
});
