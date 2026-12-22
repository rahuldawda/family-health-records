// STORY-006 and STORY-007, S5-A7: the drawn-area measurement of the phone (packages/core/src/pdf/graphics.ts) stays inside the S5-A5 budgets: it hands control back in slices (the JS thread of a phone is never blocked for
// anything near the 3000 ms maxJsBlockMs of apps/mobile/modules/fhr-pdf/hermes-thresholds.json), slicing changes no number, and the file limits (bytes decoded, pages, time, abort) end it with a code. Synthetic fixtures only.
import { zlibSync } from 'fflate';
import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { graphicsAreaFractions } from '../src/pdf/graphics.ts';
import { DEFAULT_LIMITS } from '../src/pdf/limits.ts';
// @ts-expect-error plain ESM script shared with the web e2e
import * as fx from '../../../fixtures/hostile/hostile-pdfs.mjs';

const MAX_JS_BLOCK_MS = 3000; // S5-A5 budget (hermes-thresholds.json maxJsBlockMs)
const enc = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0));
/** A document of `pages` pages, each with the same content (Flate). */
async function doc(content: Uint8Array, pages = 1): Promise<Uint8Array> {
  const d = await PDFDocument.create({ updateMetadata: false });
  const ref = d.context.register(d.context.stream(zlibSync(content), { Filter: 'FlateDecode' }));
  for (let i = 0; i < pages; i++) d.addPage([600, 800]).node.set(PDFName.of('Contents'), ref);
  return d.save({ useObjectStreams: false });
}
/** Many small shapes: every 20th is a 30 by 30 box, the others are hairlines. */
function manyShapes(n: number): Uint8Array {
  const lines: string[] = [];
  for (let i = 0; i < n; i++) lines.push(i % 20 === 0 ? `${i % 500} ${i % 700} 30 30 re f` : `${i % 500} ${i % 700} m ${(i % 500) + 100} ${i % 700} l S`);
  return enc(lines.join('\n'));
}
const gaps = () => {
  const g = { last: Date.now(), max: 0, yields: 0 };
  return { g, yieldNow: async () => { const now = Date.now(); g.max = Math.max(g.max, now - g.last); g.yields++; await new Promise<void>((r) => setTimeout(r, 0)); g.last = Date.now(); } };
};

describe('STORY-007 the phone measurement keeps to the S5-A5 budgets', () => {
  it('STORY-007 a large content stream (about 60 000 shapes, several MB decoded) is measured with control handed back every slice, and the longest block is far under maxJsBlockMs', async () => {
    const bytes = await doc(manyShapes(60_000), 3);
    const { g, yieldNow } = gaps();
    const t0 = Date.now();
    const r = await graphicsAreaFractions(bytes, { pace: { sliceMs: 25, yieldNow } });
    const total = Date.now() - t0;
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.fractions.length).toBe(3); expect(r.fractions[0]).toBeGreaterThan(0); expect(r.fractions[1]).toBe(r.fractions[0]); }
    expect(g.yields, 'it handed control back more than once').toBeGreaterThan(1);
    expect(g.max, `longest block ${g.max} ms in a run of ${total} ms`).toBeLessThan(MAX_JS_BLOCK_MS);
  }, 60_000);

  it('STORY-006 slicing changes no number: sliced to the finest and never sliced give the same figures, on every hostile fixture and a large one', async () => {
    const files: [string, Uint8Array][] = [...Object.entries(fx.ALL as Record<string, () => Uint8Array>).map(([n, f]): [string, Uint8Array] => [n, f()]), ['large', await doc(manyShapes(5_000), 2)]];
    let yielded = 0; const bad: string[] = [];
    for (const [name, bytes] of files) {
      const a = await graphicsAreaFractions(bytes, { pace: { sliceMs: Number.POSITIVE_INFINITY } });
      const b = await graphicsAreaFractions(bytes, { pace: { sliceMs: 0, yieldNow: async () => { yielded++; await Promise.resolve(); } } });
      if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(name);
    }
    expect(bad).toEqual([]);
    expect(yielded).toBeGreaterThan(50);
  }, 60_000);

  it('STORY-006 the decoded-bytes limit ends it with too_large (a Flate bomb in a page is refused, not inflated), and the default limit is the engine\'s', async () => {
    const bomb = await doc(new Uint8Array(30 * 1024 * 1024).fill(0x20));
    expect(await graphicsAreaFractions(bomb, { limits: { maxInflatedBytes: 1024 * 1024 } })).toEqual({ ok: false, reason: 'too_large' });
    expect(DEFAULT_LIMITS.maxInflatedBytes).toBe(50 * 1024 * 1024);
    const ok = await graphicsAreaFractions(bomb);
    expect(ok.ok).toBe(true); // within the engine's own limit, spaces only: no area
  }, 60_000);

  it('STORY-006 the page limit, the file size limit, the time limit and an abort each end it with a code', async () => {
    const six = await doc(enc('0 0 100 100 re f'), 6);
    expect(await graphicsAreaFractions(six, { limits: { maxPages: 5 } })).toEqual({ ok: false, reason: 'too_many_pages' });
    expect(await graphicsAreaFractions(six, { limits: { maxInputBytes: 100 } })).toEqual({ ok: false, reason: 'too_large' });
    expect(await graphicsAreaFractions(six, { limits: { timeoutMs: 0 } })).toEqual({ ok: false, reason: 'timeout' });
    const c = new AbortController(); c.abort();
    expect(await graphicsAreaFractions(six, { signal: c.signal })).toEqual({ ok: false, reason: 'timeout' });
    const slow = await doc(manyShapes(60_000), 4);
    const abort = new AbortController();
    const r = await graphicsAreaFractions(slow, { signal: abort.signal, pace: { sliceMs: 0, yieldNow: async () => { abort.abort(); await Promise.resolve(); } } });
    expect(r).toEqual({ ok: false, reason: 'timeout' });
  }, 60_000);

  it('STORY-006 an encrypted file is refused as encrypted, and a file that is not a PDF as unreadable (the same codes as the strip)', async () => {
    expect(await graphicsAreaFractions(fx.encrypted())).toEqual({ ok: false, reason: 'encrypted' });
    expect(await graphicsAreaFractions(fx.notPdf())).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('STORY-007 a form drawn many times is decoded once and kept for the next page (one budget charge, not one per draw)', async () => {
    const d = await PDFDocument.create({ updateMetadata: false }); const ctx = d.context;
    const form = ctx.register(ctx.stream(enc('0 0 100 100 re f'), { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 600, 800] }));
    const page = d.addPage([600, 800]);
    page.node.set(PDFName.of('Contents'), ctx.register(ctx.stream(enc('/F Do '.repeat(5000)))));
    page.node.set(PDFName.of('Resources'), ctx.obj({ XObject: { F: form } }));
    const bytes = await d.save({ useObjectStreams: false });
    // a decoded-bytes limit that 5000 charges of the form would pass many times over, but one charge does not
    const r = await graphicsAreaFractions(bytes, { limits: { maxInflatedBytes: 40_000 } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.fractions[0]).toBe(1); // 5000 boxes of 10 000 over 480 000, capped
  });
});
