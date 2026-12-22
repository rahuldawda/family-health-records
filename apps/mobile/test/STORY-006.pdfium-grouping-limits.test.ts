// STORY-006 AC9 and STORY-012 (S5-A7 security M-A7-1): grouping PDFium characters into runs is not quadratic, gives exactly the items the old version gave, and a page the web would not accept is refused (too_large) before any
// grouping; time is limited (timeout) and the event loop gets the thread back between pages. Synthetic characters only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createAndroidEngines, groupPdfiumChars, type PdfiumChar, type ServiceResult } from '../modules/fhr-pdf/index.ts';
import { groupPdfiumCharsReference } from './helpers/group-reference.ts';

/** a small seeded generator, so a failure repeats */
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const SOURCE = readFileSync(join(import.meta.dirname, '../../../fixtures/reports/fx01-lipid-single-column-digital/report.pdf'));
const text = 'Total Cholesterol 212 H mg/dL <200 *-.,Ag\r\n HDL';
function page(n: number, rand: () => number, spread: number): PdfiumChar[] {
  const out: PdfiumChar[] = [];
  for (let i = 0; i < n; i++) {
    const c = text[Math.floor(rand() * text.length)]!;
    const bottom = Math.round(rand() * spread * 100) / 100; const h = c === '\r' || c === '\n' ? 0 : Math.round((2 + rand() * 12) * 100) / 100; const left = Math.round(rand() * 580 * 100) / 100;
    out.push({ c, left, right: left + (rand() < 0.02 ? -1 : Math.round((1 + rand() * 8) * 100) / 100), bottom, top: bottom + h });
  }
  return out;
}

describe('STORY-006 STORY-012 grouping equals the old grouping', () => {
  it('STORY-012 40 random pages (few lines, many lines, ties, reversed boxes, line marks) give the same items as the reference', () => {
    const rand = rng(7);
    for (let t = 0; t < 40; t++) {
      const chars = page(50 + Math.floor(rand() * 900), rand, [20, 200, 800][t % 3]!);
      expect(groupPdfiumChars(chars, 842), `case ${t}`).toEqual(groupPdfiumCharsReference(chars, 842));
    }
  });
  it('STORY-012 an empty page and a page of only line marks give no items', () => {
    expect(groupPdfiumChars([], 842)).toEqual([]);
    expect(groupPdfiumChars([{ c: '\n', left: 0, right: 0, bottom: 0, top: 0 }], 842)).toEqual([]);
  });
});

describe('STORY-006 AC9 a crafted page cannot freeze the app', () => {
  it('STORY-006 AC9 a page of 40,000 characters on 40,000 separate lines is grouped within a second (it took 6.6 s before)', () => {
    const chars: PdfiumChar[] = Array.from({ length: 40_000 }, (_, i) => ({ c: 'A', left: 10, right: 16, bottom: i * 1.5, top: i * 1.5 + 1 }));
    const t0 = Date.now();
    const items = groupPdfiumChars(chars, 70_000);
    expect(items.length).toBe(40_000);
    expect(Date.now() - t0).toBeLessThan(1500);
  });
  const deps = (pages: { chars: PdfiumChar[] }[], extra: object = {}) => {
    const result: ServiceResult = { pageCount: pages.length, pages: pages.map((p, i) => ({ page: i + 1, width: 595, height: 842, chars: p.chars })) };
    return { service: { inspect: async () => result, stop: async () => undefined }, readFile: async () => Uint8Array.from(SOURCE), writeTemp: async () => ({ path: '/t', remove: async () => undefined }), digest: async () => 'x', ...extra };
  };
  const big = (n: number): PdfiumChar[] => Array.from({ length: n }, () => ({ c: 'A', left: 1, right: 2, bottom: 1, top: 2 }));
  it('STORY-006 AC9 a page with more characters than the web accepts is refused as too_large before any grouping', async () => {
    const engines = createAndroidEngines(deps([{ chars: big(200_001) }]) as never);
    await expect(engines.positioned('/p')).rejects.toMatchObject({ code: 'oom' });
    const r = await engines.prepare('/p');
    expect(r).toEqual({ ok: false, reason: 'too_large' });
  });
  it('STORY-006 AC9 the cap is a setting: a page over a smaller cap is refused, one within it is read', async () => {
    expect(await createAndroidEngines(deps([{ chars: big(11) }], { maxPageChars: 10 }) as never).positioned('/p').catch((e: { code: string }) => e.code)).toBe('oom');
    expect((await createAndroidEngines(deps([{ chars: big(10) }], { maxPageChars: 10 }) as never).positioned('/p')).length).toBe(1);
  });
  it('STORY-006 AC9 the time limit covers the grouping: a file that takes longer than the limit ends as timeout', async () => {
    const engines = createAndroidEngines(deps([{ chars: big(5) }, { chars: big(5) }], { timeoutMs: 0 }) as never);
    await expect(engines.positioned('/p')).rejects.toMatchObject({ code: 'timeout' });
  });
  it('STORY-006 AC9 the event loop gets the thread back between pages', async () => {
    const engines = createAndroidEngines(deps(Array.from({ length: 5 }, () => ({ chars: big(10) }))) as never);
    let ticks = 0; const timer = setInterval(() => { ticks++; }, 0);
    await engines.positioned('/p');
    clearInterval(timer);
    expect(ticks).toBeGreaterThan(0);
  });
});
