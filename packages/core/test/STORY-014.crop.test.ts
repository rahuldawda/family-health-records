// STORY-014 AC-4 (S5-A11): the picture of "Values to check" is the row of the paper plus a margin, kept inside the page. Plan: docs/testing/s5/S5-A11.md ("STORY-014 AC-4 and AC-8"). Security: docs/security/S5-A11-plan.md SEC-A11-01.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/extraction/crop.ts
//   cropBox(row: Box, page: { width: number; height: number }, margin?: number): Box | null
//   CROP_MARGIN: number      the one configured margin, in the same units as the box (points); `cropBox(row, page)` uses it
//   Box is [x0, y0, x1, y1] in page points, origin top-left, as `parse.ts` writes it. `null` means "no crop can be cut" (a box that is not four finite numbers, zero size, reversed, outside the page, or a page with no size):
//   the screen then shows `review-crop-failed` and answers stay allowed. Pure: numbers in, numbers out.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Box } from '../src/extraction/parse.ts';
import { CROP_MARGIN, cropBox } from '../src/extraction/crop.ts';

const PAGE = { width: 595, height: 842 };
const inside = (c: Box, p = PAGE) => c[0] >= 0 && c[1] >= 0 && c[2] <= p.width && c[3] <= p.height && c[2] > c[0] && c[3] > c[1];
const contains = (c: Box, r: Box) => c[0] <= r[0] && c[1] <= r[1] && c[2] >= r[2] && c[3] >= r[3];

describe('STORY-014 AC-4 the crop is the row plus the margin', () => {
  it('STORY-014 AC-4 a row inside a page: the crop is the row plus the configured margin on all four sides', () => {
    const row: Box = [100, 300, 400, 320];
    const c = cropBox(row, PAGE, 10)!;
    expect(c).toEqual([90, 290, 410, 330]);
    // the margin is read from the argument, so a different margin gives a different result
    expect(cropBox(row, PAGE, 25)).toEqual([75, 275, 425, 345]);
    expect(cropBox(row, PAGE, 0)).toEqual(row);
  });
  it('STORY-014 AC-4 with no margin given the configured constant is used, and the constant is a positive finite number', () => {
    expect(Number.isFinite(CROP_MARGIN) && CROP_MARGIN > 0).toBe(true);
    const row: Box = [100, 300, 400, 320];
    expect(cropBox(row, PAGE)).toEqual(cropBox(row, PAGE, CROP_MARGIN));
    const c = cropBox(row, PAGE)!;
    expect(c).toEqual([100 - CROP_MARGIN, 300 - CROP_MARGIN, 400 + CROP_MARGIN, 320 + CROP_MARGIN]);
  });
});

describe('STORY-014 AC-4 the crop stays inside the page', () => {
  const m = 12;
  it('STORY-014 AC-4 a row at each page edge (top, bottom, left, right, and a corner): the crop is clamped to the page and never negative or past the width and height', () => {
    const cases: Array<[string, Box, Box]> = [
      ['top', [100, 2, 400, 20], [88, 0, 412, 32]],
      ['bottom', [100, 830, 400, 840], [88, 818, 412, 842]],
      ['left', [3, 300, 200, 320], [0, 288, 212, 332]],
      ['right', [500, 300, 590, 320], [488, 288, 595, 332]],
      ['top-left corner', [0, 0, 50, 10], [0, 0, 62, 22]],
      ['bottom-right corner', [560, 835, 595, 842], [548, 823, 595, 842]],
    ];
    for (const [name, row, want] of cases) {
      const c = cropBox(row, PAGE, m);
      expect(c, name).toEqual(want);
      expect(inside(c!), name).toBe(true);
      expect(contains(c!, row), name).toBe(true);
    }
  });
  it('STORY-014 AC-4 a row as large as the page gives the whole page', () => {
    expect(cropBox([0, 0, PAGE.width, PAGE.height], PAGE, m)).toEqual([0, 0, PAGE.width, PAGE.height]);
  });
  it('STORY-014 AC-4 a row that runs a little past the page edge is clamped, the part inside the page is kept', () => {
    const c = cropBox([500, 800, 620, 860], PAGE, 0);
    expect(c).toEqual([500, 800, 595, 842]);
  });
});

describe('STORY-014 AC-4 and SEC-A11-01 a box that cannot be cut gives "no crop", never a crash, NaN or a value in an error', () => {
  const bad: Array<[string, unknown, unknown]> = [
    ['zero width', [100, 300, 100, 320], PAGE],
    ['zero height', [100, 300, 400, 300], PAGE],
    ['reversed x', [400, 300, 100, 320], PAGE],
    ['reversed y', [100, 320, 400, 300], PAGE],
    ['NaN', [Number.NaN, 300, 400, 320], PAGE],
    ['Infinity', [0, 0, Number.POSITIVE_INFINITY, 320], PAGE],
    ['negative infinity', [Number.NEGATIVE_INFINITY, 0, 100, 320], PAGE],
    ['three numbers', [100, 300, 400], PAGE],
    ['five numbers', [100, 300, 400, 320, 5], PAGE],
    ['not numbers', ['a', 'b', 'c', 'd'], PAGE],
    ['null', null, PAGE],
    ['undefined', undefined, PAGE],
    ['an object', { x0: 1, y0: 1, x1: 5, y1: 5 }, PAGE],
    ['entirely right of the page', [600, 300, 700, 320], PAGE],
    ['entirely below the page', [100, 900, 400, 920], PAGE],
    ['entirely before the page', [-50, -50, -10, -10], PAGE],
    ['a page with no width', [100, 300, 400, 320], { width: 0, height: 842 }],
    ['a page with no height', [100, 300, 400, 320], { width: 595, height: 0 }],
    ['a negative page', [100, 300, 400, 320], { width: -595, height: 842 }],
    ['a NaN page', [100, 300, 400, 320], { width: Number.NaN, height: 842 }],
    ['no page', [100, 300, 400, 320], undefined],
  ];
  it.each(bad)('STORY-014 AC-4 %s: no crop (null), no exception', (_name, row, page) => {
    let out: unknown = 'not run';
    expect(() => { out = cropBox(row as Box, page as { width: number; height: number }, 10); }).not.toThrow();
    expect(out).toBeNull();
  });
  it('STORY-014 AC-4 a bad margin (negative, NaN, Infinity) is refused or the configured one is used: the result is never outside the page, never NaN', () => {
    for (const margin of [-5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const c = cropBox([100, 300, 400, 320], PAGE, margin);
      if (c !== null) { expect(c.every(Number.isFinite)).toBe(true); expect(inside(c)).toBe(true); expect(contains(c, [100, 300, 400, 320])).toBe(true); }
    }
  });
  it('STORY-014 AC-4 a thrown message, if there ever is one, holds no number of the box (no health text, no value)', () => {
    try { cropBox([Number.NaN, 123.456, 400, 320], PAGE, 10); } catch (e) { expect(String((e as Error).message)).not.toMatch(/123\.456/); }
  });
});

describe('STORY-014 AC-4 the crop always contains the whole row (property check, fixed seed)', () => {
  // a small fixed-seed generator (mulberry32): the same 200 boxes on every run
  const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  it('STORY-014 AC-4 200 generated boxes: crop contains the row, lies inside the page, and is the row grown by at most the margin on each side', () => {
    const r = rng(20261222);
    let cut = 0;
    for (let i = 0; i < 200; i++) {
      const w = 1 + r() * 590; const h = 1 + r() * 60;
      const x0 = r() * (PAGE.width - w); const y0 = r() * (PAGE.height - h);
      const row: Box = [x0, y0, x0 + w, y0 + h];
      const margin = r() * 40;
      const c = cropBox(row, PAGE, margin);
      expect(c, `box ${i}`).not.toBeNull();
      cut++;
      expect(inside(c!), `box ${i} inside`).toBe(true);
      expect(contains(c!, row), `box ${i} contains the row`).toBe(true);
      expect(row[0] - c![0]).toBeLessThanOrEqual(margin + 1e-9); expect(row[1] - c![1]).toBeLessThanOrEqual(margin + 1e-9);
      expect(c![2] - row[2]).toBeLessThanOrEqual(margin + 1e-9); expect(c![3] - row[3]).toBeLessThanOrEqual(margin + 1e-9);
    }
    expect(cut).toBe(200);
  });
});

describe('SEC-A11-01 crop.ts is pure: numbers in, a rectangle out', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('SEC-A11-01 with fetch, WebSocket, localStorage, sessionStorage and indexedDB stubbed to throw, cropping calls none of them', () => {
    const boom = () => { throw new Error('crop must not touch this'); };
    vi.stubGlobal('fetch', vi.fn(boom)); vi.stubGlobal('WebSocket', vi.fn(boom)); vi.stubGlobal('indexedDB', { open: vi.fn(boom) });
    const touched = vi.fn(boom);
    vi.stubGlobal('localStorage', new Proxy({}, { get: touched, set: touched })); vi.stubGlobal('sessionStorage', new Proxy({}, { get: touched, set: touched }));
    expect(() => cropBox([100, 300, 400, 320], PAGE, 10)).not.toThrow();
    expect(() => cropBox([Number.NaN, 0, 1, 1], PAGE)).not.toThrow();
    expect(touched).not.toHaveBeenCalled();
    expect((fetch as unknown as ReturnType<typeof vi.fn>)).not.toHaveBeenCalled();
  });
  it('SEC-A11-01 the source imports no network, storage, timer, canvas or logger module (type imports from parse.ts only)', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../src/extraction/crop.ts'), 'utf8');
    const imports = [...src.matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    for (const i of imports) expect(i, `import ${i}`).toMatch(/^\.\/(parse|crop-config)\.(ts|json)$/);
    expect(src).not.toMatch(/\b(fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|setTimeout|setInterval|document\.|OffscreenCanvas|console\.|logger)\b/);
  });
});

// ------------------------------------------------------------------------------------------------ no margin typed in the UI
const walk = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []);
describe('STORY-014 AC-4 the margin is written once, in the configuration', () => {
  const root = resolve(import.meta.dirname, '../../..');
  it('STORY-014 AC-4 no margin literal in apps/*/src/review/** (the screens call cropBox with no margin, or with CROP_MARGIN)', () => {
    const files = [...walk(join(root, 'apps/web/src/review')), ...walk(join(root, 'apps/mobile/src/review'))].filter((f) => /\.(ts|tsx)$/.test(f));
    expect(files.length, 'the review screens exist').toBeGreaterThan(0);
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      // `margin = 12`, `margin: 8`, `cropBox(row, page, 12)`: a number where the margin goes
      expect([...src.matchAll(/\bcropBox\s*\([^()]*,[^()]*,\s*\d/g)], `${f} types a margin in a call`).toHaveLength(0);
      expect([...src.matchAll(/\bmargin\w*\s*[:=]\s*\d/gi)], `${f} types a margin`).toHaveLength(0);
    }
  });
  it('STORY-014 AC-4 crop.ts writes the margin once: CROP_MARGIN is exported and is the only place a margin number is typed', () => {
    const src = readFileSync(resolve(root, 'packages/core/src/extraction/crop.ts'), 'utf8');
    expect(src).toMatch(/export\s+const\s+CROP_MARGIN\b/);
    expect([...src.matchAll(/\bmargin\w*\s*[:=]\s*\d/gi)].length, 'a default parameter value or a second constant').toBe(0);
  });
});
