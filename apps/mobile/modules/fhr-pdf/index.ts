// S5-A5, ADR-010 D3: the Android document engines as the app's JavaScript sees them.
//   - PDFium (a pinned build, see pdfium.lock.json) runs in an isolated Kotlin service and answers with page sizes, counts and characters with boxes. It never writes a byte the app stores.
//   - The SR-40 strip (`@fhr/core/pdf`, the same code as the web, in Hermes) runs on the app's OWN copy of the file; its output is what is stored. The service is asked only about temporary copies
//     (the source and the exact bytes the strip returns), and what it says (page count, text) is compared by the strip; the JS scans of the strip decide on active content.
// This file is plain TypeScript with no native import, so it runs under Vitest and is type-checked with the Node-side tests (Expo's global types must not reach them); native.ts wires it to the native module.
import { DEFAULT_LIMITS, stripActiveContent, type Inspect, type Limits, type StripReason } from '@fhr/core/pdf';
import type { PictureJob } from '@fhr/core/pdf/picture-rows';
import { shrinkPdf, type ShrinkResult } from '@fhr/core/pdf/shrink';
import { countObjects, inflatesOverBudget } from './preflight.ts';

/** A character as PDFium reports it: points, origin BOTTOM-left. */
export interface PdfiumChar { c: string; left: number; right: number; bottom: number; top: number }
export interface TextItem { text: string; x: number; y: number; w: number; h: number }
/** The shape the parser of S5-A2 reads: the same as the web adapter makes from PDF.js (origin top-left). */
export interface PositionedText { page: number; width: number; height: number; items: TextItem[] }
export type FaultCode = 'oom' | 'crash' | 'password' | 'bad_pdf' | 'timeout';
export interface ServicePage { page: number; width: number; height: number; chars: PdfiumChar[] }
export interface ServiceResult { pageCount: number; pages: ServicePage[] }
export interface PdfService { inspect(path: string): Promise<ServiceResult>; stop(): Promise<void> }
export interface TempFile { path: string; remove(): Promise<void> }
export interface EngineDeps {
  service: PdfService;
  readFile(path: string): Promise<Uint8Array>;
  writeTemp(bytes: Uint8Array): Promise<TempFile>;
  digest(bytes: Uint8Array): Promise<string>;
  /** STORY-126: one picture written again as a smaller JPEG, in the isolated service. `path`: a temporary copy of the picture's own bytes. Rejects when it cannot be done. Missing: pictures stay as they are. */
  picture?(path: string, job: Omit<PictureJob, 'bytes'>): Promise<Uint8Array>;
  timeoutMs?: number;
  /** Most characters on one page the service may report (default MAX_PAGE_TEXT of the web path, STORY-006 AC9); more is refused as too_large, before any grouping. */
  maxPageChars?: number;
}
export type PrepareResult = { ok: true; bytes: Uint8Array; sha256: string; pageCount: number; keptPages: number[] } | { ok: false; reason: StripReason };
export interface PrepareOptions { keepPages?: number[]; limits?: Partial<Limits>; signal?: AbortSignal }
export interface AndroidEngines {
  positioned(path: string): Promise<PositionedText[]>;
  prepare(path: string, opts?: PrepareOptions): Promise<PrepareResult>;
  /** STORY-126: a cleaned PDF made smaller (pictures, repeated objects). `nothing_to_shrink` is no failure. */
  shrink(cleaned: Uint8Array, opts?: { signal?: AbortSignal }): Promise<ShrinkResult>;
}

const DEFAULT_TIMEOUT_MS = 30_000;
const PICTURE_TIMEOUT_MS = 8_000; // one picture; the whole file has the limits of core's shrink.ts
const DEFAULT_MAX_PAGE_CHARS = 200_000; // the web's MAX_PAGE_TEXT (packages/core/src/extraction/upload-job.ts)
const MAX_TOTAL_CHARS_PER_PAGE_LIMIT = 200; // the strip's page limit (DEFAULT_LIMITS.maxPages): the whole file may hold this many full pages, no more
const yieldNow = (): Promise<void> => new Promise<void>((r) => setTimeout(r, 0));
const GAP_IN_CHARACTERS = 2; // a gap wider than this many characters starts a new run (a table column); a normal space does not
const isControl = (c: string): boolean => c.length === 0 || c.charCodeAt(0) < 0x20 || c === '\u007f';

/** PDFium characters (points, origin bottom-left) to text runs (origin top-left): one run per line segment, ordered top to bottom and then left to right. */
export function groupPdfiumChars(chars: readonly PdfiumChar[], pageHeight: number): TextItem[] {
  // PDFium ends what it reads as one line with a generated CR and LF. Two text objects that touch on one baseline (two tables side by side) are told apart only by that mark, so the characters keep the number of the
  // segment they are in, and a run never crosses from one segment to another.
  const usable: (PdfiumChar & { seg: number })[] = []; let seg = 0;
  for (const ch of chars) {
    if (ch.c === '\r' || ch.c === '\n') { seg++; continue; }
    if (!isControl(ch.c) && ch.right >= ch.left && ch.top >= ch.bottom) usable.push({ ...ch, seg });
  }
  // Lines. PDFium's character boxes are the glyphs' own boxes, so a baseline is not one number (a capital, an x-height letter, a hyphen and a descender all start at different heights, and a space is a box with no height).
  // A line is seeded by the tallest character not yet placed; a character belongs to the first line whose box holds the character's vertical centre, so the whole line is one row, spaces included.
  const LINE_SLACK = 0.3;
  const tallestFirst = [...usable].sort((a, b) => (b.top - b.bottom) - (a.top - a.bottom) || b.bottom - a.bottom || a.left - b.left);
  const lines: { bottom: number; top: number; chars: (PdfiumChar & { seg: number })[] }[] = [];
  // "the first line whose box holds the centre" in O(n log n) (M-A7-1: a scan of all lines per character was quadratic, 6.6 s for one page of 40,000 characters). A line's box is fixed when it is seeded, so every
  // box edge and every centre is known up front: the values are ranked (equal numbers get equal ranks, the order is kept, so each comparison gives the answer it gave on the numbers), a line is a range of ranks
  // that takes its number by "keep the smaller" in a segment tree, and a centre asks for the smallest number over its rank. The smallest number is the first line, as `find` gave.
  const edges = new Float64Array(tallestFirst.length * 3);
  tallestFirst.forEach((ch, i) => { edges[3 * i] = ch.bottom - LINE_SLACK; edges[3 * i + 1] = ch.top + LINE_SLACK; edges[3 * i + 2] = (ch.top + ch.bottom) / 2; });
  const sorted = Float64Array.from(edges).sort();
  const rankOf = (v: number): number => { let lo = 0; let hi = sorted.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid]! < v) lo = mid + 1; else hi = mid; } return lo; };
  const size = Math.max(1, sorted.length); const tree = new Float64Array(2 * size).fill(Infinity);
  const cover = (a: number, b: number, id: number): void => { for (let l = a + size, r = b + size + 1; l < r; l >>= 1, r >>= 1) { if (l & 1) { if (id < tree[l]!) tree[l] = id; l++; } if (r & 1) { r--; if (id < tree[r]!) tree[r] = id; } } };
  const firstAt = (p: number): number => { let best = Infinity; for (let i = p + size; i >= 1; i >>= 1) if (tree[i]! < best) best = tree[i]!; return best; };
  tallestFirst.forEach((ch, i) => {
    const hit = firstAt(rankOf(edges[3 * i + 2]!));
    if (hit !== Infinity) { lines[hit]!.chars.push(ch); return; }
    lines.push({ bottom: ch.bottom, top: ch.top, chars: [ch] });
    cover(rankOf(edges[3 * i]!), rankOf(edges[3 * i + 1]!), lines.length - 1);
  });
  lines.sort((a, b) => (b.top + b.bottom) - (a.top + a.bottom));
  const items: TextItem[] = [];
  for (const line of lines) {
    // The baseline of the line: the middle bottom among its tall characters. A glyph that is only a mark (an asterisk, a hyphen, a dot) has a box that floats above it, and an item made of such marks is put on the baseline,
    // so that it reads as part of its row (the parser groups items into rows by the bottom of their boxes, as PDF.js gives them).
    let maxH = -Infinity; for (const k of line.chars) if (k.top - k.bottom > maxH) maxH = k.top - k.bottom;
    const bottoms = line.chars.filter((k) => k.top - k.bottom >= maxH * 0.5).map((k) => k.bottom).sort((a, b) => a - b);
    const baseline = bottoms[Math.floor(bottoms.length / 2)] ?? line.bottom;
    const row = [...line.chars].sort((a, b) => a.left - b.left || a.right - b.right);
    let run: (PdfiumChar & { seg: number })[] = []; let widthSum = 0;
    const flush = (): void => {
      let from = 0; let to = run.length;
      while (from < to && run[from]!.c.trim() === '') from++;
      while (to > from && run[to - 1]!.c.trim() === '') to--;
      if (to > from) {
        const kept = run.slice(from, to);
        let left = Infinity; let right = -Infinity; let bottom = Infinity; let top = -Infinity;
        for (const k of kept) { if (k.left < left) left = k.left; if (k.right > right) right = k.right; if (k.bottom < bottom) bottom = k.bottom; if (k.top > top) top = k.top; }
        if (top - bottom < maxH * 0.5) bottom = Math.min(bottom, baseline);
        items.push({ text: kept.map((k) => k.c).join(''), x: left, y: pageHeight - top, w: right - left, h: top - bottom });
      }
      run = []; widthSum = 0;
    };
    for (const ch of row) {
      if (run.length > 0) {
        const prev = run[run.length - 1]!; const typical = widthSum / run.length;
        if (ch.left - prev.right > GAP_IN_CHARACTERS * typical || ch.seg !== prev.seg) flush();
      }
      run.push(ch); widthSum += ch.right - ch.left;
    }
    flush();
  }
  return items;
}

const faultOf = (e: unknown): FaultCode => {
  const code = (e as { code?: unknown } | null)?.code;
  return code === 'oom' || code === 'password' || code === 'bad_pdf' || code === 'timeout' ? code : 'crash';
};
const reasonOfSourceFault = (f: FaultCode): StripReason => (f === 'oom' ? 'too_large' : f === 'password' ? 'encrypted' : f === 'timeout' ? 'timeout' : 'unreadable');

function withTimeout<T>(work: Promise<T>, ms: number, onTimeout: () => Promise<void>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => { void onTimeout().catch(() => undefined); reject({ code: 'timeout' }); }, ms);
    work.then((v) => { clearTimeout(timer); resolve(v); }, (e: unknown) => { clearTimeout(timer); reject(e); });
  });
}
const pageText = (p: ServicePage): string => p.chars.map((c) => c.c).join('').replace(/\s+/g, ' ').trim();

export function createAndroidEngines(deps: EngineDeps): AndroidEngines {
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxPageChars = deps.maxPageChars ?? DEFAULT_MAX_PAGE_CHARS;
  /** The service looks at a temporary copy of `bytes`, which is removed whatever happens. */
  async function ask(bytes: Uint8Array): Promise<ServiceResult> {
    const temp = await deps.writeTemp(bytes);
    try {
      const r = await withTimeout(deps.service.inspect(temp.path), timeoutMs, () => deps.service.stop());
      // the limits are checked before the work (STORY-006 AC9): a page with more characters than the web accepts, or a file with more in all than the page limit allows, is refused as too_large ('oom' is the engine code for it)
      let total = 0;
      for (const p of r.pages) { total += p.chars.length; if (p.chars.length > maxPageChars || total > maxPageChars * MAX_TOTAL_CHARS_PER_PAGE_LIMIT) throw { code: 'oom' }; }
      return r;
    }
    finally { await temp.remove().catch(() => undefined); }
  }
  /** The service cannot see active content (the binding has no such call); the scans of the strip and of the shrinking decide, so these two are fixed. */
  const look: Inspect = async (bytes) => { const r = await ask(bytes); return { pageCount: r.pageCount, pageTexts: r.pages.map(pageText), hasJSActions: false, attachments: 0 }; };
  return {
    shrink(cleaned, opts = {}) {
      const picture = deps.picture;
      return shrinkPdf(cleaned, {
        inspect: look, ...(opts.signal ? { signal: opts.signal } : {}),
        // Android's own encoder writes every JPEG with three channels
        ...(picture ? { codec: { keepsGrey: false, async encode({ bytes, ...job }) {
          if (opts.signal?.aborted) return null; // no new temporary copy after Cancel; core ends the step at its next look at the signal
          const temp = await deps.writeTemp(bytes);
          try { return { bytes: await withTimeout(picture(temp.path, job), PICTURE_TIMEOUT_MS, () => deps.service.stop()), channels: 3 as const }; } catch { return null; } finally { await temp.remove().catch(() => undefined); }
        } } } : {}),
      });
    },
    async positioned(path) {
      const started = Date.now();
      const r = await ask(await deps.readFile(path));
      const out: PositionedText[] = [];
      for (const p of r.pages) {
        // one page at a time, handing the event loop back between pages so the screen stays alive, and the same time limit as the service call over the whole of it
        if (Date.now() - started >= timeoutMs) throw { code: 'timeout' };
        out.push({ page: p.page, width: p.width, height: p.height, items: groupPdfiumChars(p.chars, p.height) });
        await yieldNow();
      }
      return out;
    },
    async prepare(path, opts = {}) {
      let source: Uint8Array;
      try { source = await deps.readFile(path); } catch { return { ok: false, reason: 'unreadable' }; }
      // Before pdf-lib parses anything: too many objects is refused here, fast, with the web's code (parsing 100,500 objects in Hermes held the JavaScript thread for 15 s).
      const objects = await countObjects(source, opts.limits?.maxObjects ?? DEFAULT_LIMITS.maxObjects);
      if (objects.over) return { ok: false, reason: 'too_many_objects' };
      // And a Flate bomb is refused the same way, inflated in slices that yield (the strip inflates a stream in one call).
      if (await inflatesOverBudget(source, opts.limits?.maxInflatedBytes ?? DEFAULT_LIMITS.maxInflatedBytes)) return { ok: false, reason: 'too_large' };
      let calls = 0; let firstFault: { code: FaultCode; call: number } | null = null;
      const inspect: Inspect = async (bytes) => {
        const call = ++calls;
        try { return await look(bytes); }
        catch (e) { firstFault ??= { code: faultOf(e), call }; throw e; }
      };
      const r = await stripActiveContent(source, { inspect, keepPages: opts.keepPages, limits: opts.limits, signal: opts.signal });
      if (r.ok) return { ok: true, bytes: r.bytes, sha256: (await deps.digest(r.bytes)).toLowerCase(), pageCount: r.pageCount, keptPages: r.keptPages };
      const fault = firstFault as { code: FaultCode; call: number } | null;
      if (fault?.code === 'timeout') return { ok: false, reason: 'timeout' };
      if (fault?.call === 1 && r.reason === 'unreadable') return { ok: false, reason: reasonOfSourceFault(fault.code) };
      return { ok: false, reason: r.reason };
    },
  };
}
