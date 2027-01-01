// The small pieces of reading a PDF content stream, shared by the drawn-area measurement and by the cleaning of inline pictures.
export const isSpace = (c: number): boolean => c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0;
export const isDelim = (c: number): boolean => c === 0x28 || c === 0x29 || c === 0x3c || c === 0x3e || c === 0x5b || c === 0x5d || c === 0x7b || c === 0x7d || c === 0x2f || c === 0x25;

/** Where the data of an inline image ends: the `EI` after whitespace, followed by whitespace or the end and then by text-like bytes (binary data can hold the letters, text cannot hold what follows).
 *  `sure` only when that is the FIRST `EI` after the data starts. Data that runs straight into `EI`, or holds those letters before the end found, could make this reader skip or misread what follows, so
 *  the page's pictures are then not told. */
export function inlineImageEnd(buf: Uint8Array, from: number): { end: number; sure: boolean } {
  const n = buf.length;
  let first = true;
  for (let j = buf.indexOf(0x45, from); j >= 0; j = buf.indexOf(0x45, j + 1)) {
    if (buf[j + 1] !== 0x49) continue;
    const sure = first; first = false;
    if ((j > from && !isSpace(buf[j - 1]!)) || (j + 2 < n && !isSpace(buf[j + 2]!))) continue;
    let text = true;
    for (let k = j + 2; k < Math.min(n, j + 17); k++) { const c = buf[k]!; if (c > 0x7f || (c < 0x20 && !isSpace(c))) { text = false; break; } }
    if (text) return { end: j + 2, sure };
  }
  return { end: n, sure: false };
}

/** A string, a hex string, an array or a dictionary that starts at `i`, skipped whole; the index after it, or -1 when it never closes. */
export function skipObject(buf: Uint8Array, i: number): number {
  const n = buf.length; let depth = 0;
  while (i >= 0 && i < n) {
    const c = buf[i]!;
    if (c === 0x28) { i = skipString(buf, i); if (depth === 0) return i; continue; }
    if (c === 0x3c) {
      if (buf[i + 1] === 0x3c) { depth++; i += 2; continue; }
      const e = buf.indexOf(0x3e, i + 1); i = e < 0 ? -1 : e + 1; if (depth === 0) return i; continue;
    }
    if (c === 0x3e && buf[i + 1] === 0x3e) { depth--; i += 2; if (depth <= 0) return i; continue; }
    if (c === 0x5b) { depth++; i++; continue; }
    if (c === 0x5d) { depth--; i++; if (depth <= 0) return i; continue; }
    if (c === 0x25) { while (i < n && buf[i] !== 10 && buf[i] !== 13) i++; continue; }
    i++;
  }
  return -1;
}
export function skipString(buf: Uint8Array, i: number): number {
  const n = buf.length; let depth = 0;
  while (i < n) {
    const c = buf[i]!;
    if (c === 0x5c) { i += 2; continue; }
    if (c === 0x28) depth++;
    else if (c === 0x29 && --depth === 0) return i + 1;
    i++;
  }
  return -1;
}
