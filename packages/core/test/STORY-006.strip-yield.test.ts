// STORY-006 AC8 and the hand-back of the strip (S5-A5 support): the strip gives control back to the event loop in slices (a phone's JS thread must not block for seconds on a large file), and slicing changes
// nothing about the answer. Module under test: packages/core/src/pdf/strip.ts, option `pace: { sliceMs, yieldNow }`. Synthetic fixtures only.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stripActiveContent } from '../src/pdf/strip.ts';
import { inspect } from './helpers/pdf-scan.ts';
// @ts-expect-error plain ESM script shared with the web e2e
import * as fx from '../../../fixtures/hostile/hostile-pdfs.mjs';

const REPORTS = join(import.meta.dirname, '../../../fixtures/reports');
const reports = (): [string, Uint8Array][] => readdirSync(REPORTS).filter((d) => existsSync(join(REPORTS, d, 'report.pdf'))).sort().slice(0, 12).map((d) => [d, new Uint8Array(readFileSync(join(REPORTS, d, 'report.pdf')))]);
const hostile = (): [string, Uint8Array][] => Object.entries(fx.ALL as Record<string, () => Uint8Array>).map(([n, f]) => [n, f()]);
const plain = { sliceMs: Number.POSITIVE_INFINITY };
const sliced = (counter: { n: number }) => ({ sliceMs: 0, yieldNow: async () => { counter.n++; await Promise.resolve(); } });
const same = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b));

describe('STORY-006 the strip hands control back in slices and the slicing changes no result', () => {
  it('STORY-006 sliced and plain give the same answer on every fixture: the same refusal, or the same bytes', async () => {
    const bad: string[] = []; let yielded = 0;
    for (const [name, input] of [...hostile(), ...reports()]) {
      const counter = { n: 0 };
      const a = await stripActiveContent(input, { inspect, pace: plain });
      const b = await stripActiveContent(input, { inspect, pace: sliced(counter) });
      yielded += counter.n;
      if (a.ok !== b.ok) { bad.push(`${name}: ok ${a.ok} vs ${b.ok}`); continue; }
      if (!a.ok && !b.ok && a.reason !== b.reason) bad.push(`${name}: ${a.reason} vs ${b.reason}`);
      if (a.ok && b.ok && !same(a.bytes, b.bytes)) bad.push(`${name}: bytes differ`);
    }
    expect(bad).toEqual([]);
    expect(yielded, 'the sliced runs really handed control back').toBeGreaterThan(100);
  }, 120_000);

  it('STORY-006 the hostile page-removal case (kept pages 1 and 3) is the same sliced and plain', async () => {
    const input: Uint8Array = fx.hostileE1();
    const a = await stripActiveContent(input, { inspect, keepPages: [1, 3], pace: plain });
    const b = await stripActiveContent(input, { inspect, keepPages: [1, 3], pace: sliced({ n: 0 }) });
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) { expect(same(a.bytes, b.bytes)).toBe(true); expect(b.keptPages).toEqual([1, 3]); }
  });

  it('STORY-006 with the plain pace nothing is handed back, and the default pace (25 ms slices) also gives the same bytes', async () => {
    const counter = { n: 0 };
    const input: Uint8Array = fx.manyPages(50);
    const a = await stripActiveContent(input, { inspect, pace: { sliceMs: Number.POSITIVE_INFINITY, yieldNow: async () => { counter.n++; } } });
    const d = await stripActiveContent(input, { inspect });
    expect(counter.n).toBe(0);
    expect(a.ok && d.ok).toBe(true);
    if (a.ok && d.ok) expect(same(a.bytes, d.bytes)).toBe(true);
  });

  it('STORY-006 a refusal is still a refusal when the work is sliced: a Flate bomb is too_large, an encrypted file is encrypted, a spent budget is a timeout', async () => {
    const pace = sliced({ n: 0 });
    expect(await stripActiveContent(fx.flateBomb(8), { inspect, pace, limits: { maxInflatedBytes: 4 * 1024 * 1024 } })).toEqual({ ok: false, reason: 'too_large' });
    expect(await stripActiveContent(fx.encrypted(), { inspect, pace })).toEqual({ ok: false, reason: 'encrypted' });
    expect(await stripActiveContent(fx.manyPages(3), { inspect, pace, limits: { timeoutMs: 0 } })).toEqual({ ok: false, reason: 'timeout' });
  });

  it('STORY-006 a name written with #xx and a name in a Flate stream are still found when the text is read in windows', async () => {
    const pace = sliced({ n: 0 });
    expect(await stripActiveContent(fx.namesInFlateStream('/Launch'), { inspect, pace })).toEqual({ ok: false, reason: 'verification_failed' });
    expect(await stripActiveContent(fx.namesInStream('/JavaScript'), { inspect, pace })).toEqual({ ok: false, reason: 'verification_failed' });
  });
});

describe('STORY-006 the strip works on its own copy and obeys its deadline at every hand-back', () => {
  afterEach(() => vi.restoreAllMocks());

  it('STORY-006 a caller that changes its buffer while the strip hands control back does not change the output: the strip read one copy, taken on entry', async () => {
    const input: Uint8Array = fx.manyPages(40);
    const want = await stripActiveContent(Uint8Array.from(input), { inspect, pace: plain });
    expect(want.ok).toBe(true);
    const mutating = { sliceMs: 0, yieldNow: async () => { input.fill(32); await Promise.resolve(); } }; // the caller overwrites its buffer at every hand-back
    const got = await stripActiveContent(input, { inspect, pace: mutating });
    expect(got.ok).toBe(true);
    if (want.ok && got.ok) expect(same(want.bytes, got.bytes)).toBe(true);
  });

  it('STORY-006 an expired deadline fires at the next hand-back, inside a long phase, not only at the end of it', async () => {
    const input: Uint8Array = fx.manyPages(200);
    const total = { n: 0 };
    expect((await stripActiveContent(input, { inspect, pace: sliced(total) })).ok).toBe(true);
    expect(total.n, 'a run with many hand-backs').toBeGreaterThan(20);
    const jump = total.n - 6; // the deadline passes with a few hand-backs of the last phases still to come
    let now = 1_000_000; vi.spyOn(Date, 'now').mockImplementation(() => now);
    let calls = 0;
    const pace = { sliceMs: 0, yieldNow: async () => { calls++; if (calls === jump) now += 3_600_000; await Promise.resolve(); } };
    expect(await stripActiveContent(input, { inspect, pace })).toEqual({ ok: false, reason: 'timeout' });
    expect(calls, 'it stopped at the hand-back where the deadline had passed').toBeLessThanOrEqual(jump + 1);
  });

  it('STORY-006 an abort during a hand-back ends the strip as a timeout at once', async () => {
    const ac = new AbortController(); let calls = 0;
    const pace = { sliceMs: 0, yieldNow: async () => { calls++; if (calls === 4) ac.abort(); await Promise.resolve(); } };
    const r = await stripActiveContent(fx.manyPages(120), { inspect, pace, signal: ac.signal });
    expect(r).toEqual({ ok: false, reason: 'timeout' });
    expect(calls).toBeLessThanOrEqual(5);
  });

  it('STORY-006 the deadline check does not change a run that finishes in time: the same bytes as before', async () => {
    const input: Uint8Array = fx.manyPages(30);
    const a = await stripActiveContent(input, { inspect, pace: plain }); const b = await stripActiveContent(input, { inspect, pace: sliced({ n: 0 }), limits: { timeoutMs: 600_000 } });
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) expect(same(a.bytes, b.bytes)).toBe(true);
  });
});
