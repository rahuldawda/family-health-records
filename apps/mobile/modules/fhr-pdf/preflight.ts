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
