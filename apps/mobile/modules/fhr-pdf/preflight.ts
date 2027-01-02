import { Unzlib } from 'fflate';
import { repeats } from '@fhr/core/pdf/strip';

// A cheap count of a PDF's indirect objects BEFORE pdf-lib parses it (S5-A5, the engine self-test showed that parsing 100,500 objects in Hermes blocked the JavaScript thread for 15.5 s and ended as `timeout` instead of
// the web's `too_many_objects`). A bounded byte scan, no allocation per object: it counts `N G obj` headers and stops as soon as the limit is passed. It yields to the event loop between chunks, so even a large file
// never holds the thread for long. The limit is the strip's (`DEFAULT_LIMITS.maxObjects` of @fhr/core/pdf). Only the header count refuses: it equals the object count pdf-lib reports for a file without object
// streams, so Android and the web refuse the same files with the same code; a file whose objects sit inside object streams has few headers and still goes to the strip's own count (which the web also uses).
export interface ObjectCount { count: number; over: boolean }

const O = 111; const B = 98; const J = 106;
const isDigit = (c: number): boolean => c >= 48 && c <= 57;
const isSpace = (c: number): boolean => c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0;
const isLetter = (c: number): boolean => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);

export async function countObjects(bytes: Uint8Array, limit: number, chunk = 1 << 20): Promise<ObjectCount> {
  let count = 0;
  for (let start = 0; start < bytes.length; start += chunk) {
    const end = Math.min(bytes.length, start + chunk);
    for (let i = start; i < end; i++) {
      if (bytes[i] === O && bytes[i + 1] === B && bytes[i + 2] === J) {
        // `12 0 obj`: not `endobj` (a letter before), and a number before the blank space
        const p = i > 0 ? bytes[i - 1]! : 0;
        if (isSpace(p) && !isLetter(p)) {
          let k = i - 1; while (k > 0 && isSpace(bytes[k]!)) k--;
          if (isDigit(bytes[k]!)) count++;
        }
        i += 2;
      }
    }
    if (count > limit) return { count, over: true };
    if (end < bytes.length) await new Promise<void>((r) => setTimeout(r, 0));
  }
  return { count, over: count > limit };
}

// ---- Flate bombs, before the strip scans anything -------------------------------------------------------------------------------------------------------------------------------------------
// The strip inflates every stream in one synchronous call (a 64 MB bomb held the JavaScript thread for 1.5 to 4 s on the emulator). This probe inflates each stream the same way but feeds it in small slices and
// yields to the event loop after every ~40 ms of work, with the strip's own budget (`maxInflatedBytes`), so a bomb is refused as `too_large` without freezing the app. It keeps nothing it inflates. A file that
// passes is inflated again by the strip: legitimate scans cost a little more CPU, spread over time. What is NOT bounded: a legitimate file whose streams inflate to a large size inside the budget still blocks
// the thread while the strip scans it; that needs the strip itself to yield (core, packages/core/src/pdf/strip.ts).
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const SLICE = 8 * 1024;
const YIELD_AFTER_MS = 40;

/** [start, end) of every stream body: after `stream` and its line end, up to `endstream`. A byte scan, so no string of the whole file is built. */
async function streamRanges(bytes: Uint8Array): Promise<[number, number][]> {
  const out: [number, number][] = []; let from = -1; let lastYield = now();
  const isStream = (i: number): boolean => bytes[i] === 115 && bytes[i + 1] === 116 && bytes[i + 2] === 114 && bytes[i + 3] === 101 && bytes[i + 4] === 97 && bytes[i + 5] === 109; // "stream"
  for (let i = 0; i + 6 <= bytes.length; i++) {
    if (isStream(i)) {
      const endMarker = i >= 3 && bytes[i - 3] === 101 && bytes[i - 2] === 110 && bytes[i - 1] === 100; // "end" before "stream"
      if (!endMarker && from < 0) {
        let k = i + 6; if (bytes[k] === 13) k++; if (bytes[k] === 10) { k++; from = k; i = k - 1; }
      } else if (endMarker && from >= 0) { out.push([from, i - 3]); from = -1; }
    }
    if ((i & 0xffff) === 0 && now() - lastYield > YIELD_AFTER_MS) { await new Promise<void>((r) => setTimeout(r, 0)); lastYield = now(); }
  }
  return out;
}

/** True when the streams of the file inflate to more than `cap` bytes in all. */
export async function inflatesOverBudget(bytes: Uint8Array, cap: number): Promise<boolean> {
  let inflated = 0; let lastYield = now(); const before = repeats(bytes, async () => { if (now() - lastYield > YIELD_AFTER_MS) { await new Promise<void>((r) => setTimeout(r, 0)); lastYield = now(); } });
  class Over extends Error {}
  for (const [start, end] of await streamRanges(bytes)) {
    if (await before(start, end)) continue; // STORY-126: a copy of a picture that was opened already; the strip counts it once too
    try {
      const z = new Unzlib((chunk) => { inflated += chunk.length; if (inflated > cap) throw new Over(); });
      for (let p = start; p < end; p += SLICE) {
        z.push(bytes.subarray(p, Math.min(end, p + SLICE)), p + SLICE >= end);
        if (now() - lastYield > YIELD_AFTER_MS) { await new Promise<void>((r) => setTimeout(r, 0)); lastYield = now(); }
      }
    } catch (e) { if (e instanceof Over) return true; /* not a Flate stream: nothing to inflate */ }
  }
  return false;
}
