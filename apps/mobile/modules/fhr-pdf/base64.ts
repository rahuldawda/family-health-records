// Plain base64 for the bytes that cross the native bridge as strings (the app has no file-system module, ADR-010 D3 adds none). No dependency on atob, btoa or Buffer: Hermes support for them is not assumed.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = new Int16Array(128).fill(-1);
for (let i = 0; i < ALPHABET.length; i++) LOOKUP[ALPHABET.charCodeAt(i)] = i;

export function encodeBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const CHUNK = 3 * 8192;
  for (let start = 0; start < bytes.length; start += CHUNK) {
    const end = Math.min(bytes.length, start + CHUNK);
    const out: string[] = [];
    let i = start;
    for (; i + 2 < end; i += 3) {
      const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
      out.push(ALPHABET[(n >> 18) & 63]! + ALPHABET[(n >> 12) & 63]! + ALPHABET[(n >> 6) & 63]! + ALPHABET[n & 63]!);
    }
    if (i < end) {
      const rest = end - i; const n = (bytes[i]! << 16) | ((rest === 2 ? bytes[i + 1]! : 0) << 8);
      out.push(ALPHABET[(n >> 18) & 63]! + ALPHABET[(n >> 12) & 63]! + (rest === 2 ? ALPHABET[(n >> 6) & 63]! : '=') + '=');
    }
    parts.push(out.join(''));
  }
  return parts.join('');
}

export function decodeBase64(text: string): Uint8Array {
  let len = text.length;
  while (len > 0 && text.charCodeAt(len - 1) === 61) len--; // '='
  const out = new Uint8Array(Math.floor((len * 3) / 4));
  let o = 0; let acc = 0; let bits = 0;
  for (let i = 0; i < len; i++) {
    const c = text.charCodeAt(i); const v = c < 128 ? LOOKUP[c]! : -1;
    if (v < 0) throw new Error('bad_base64');
    acc = (acc << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; acc &= (1 << bits) - 1; }
  }
  return out.subarray(0, o);
}

// ---- the same, in slices that yield -------------------------------------------------------------------------------------------------------------------------------------------------------
// Decoding 32 MB of text one character at a time held the JavaScript thread for about 2.8 s on the CI emulator (engine self-test, run 50765634786). These versions do the same work in slices and give the event loop
// a turn after every ~40 ms, so a large file never freezes the app; the result is identical.
const nowMs = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const SLICE_CHARS = 1 << 18; // a multiple of 4
async function breathe(last: { t: number }): Promise<void> {
  if (nowMs() - last.t > 40) { await new Promise<void>((r) => setTimeout(r, 0)); last.t = nowMs(); }
}

export async function decodeBase64Async(text: string): Promise<Uint8Array> {
  let len = text.length;
  while (len > 0 && text.charCodeAt(len - 1) === 61) len--;
  const out = new Uint8Array(Math.floor((len * 3) / 4));
  const last = { t: nowMs() };
  let o = 0;
  for (let start = 0; start < len; start += SLICE_CHARS) {
    const end = Math.min(len, start + SLICE_CHARS);
    let acc = 0; let bits = 0;
    for (let i = start; i < end; i++) {
      const c = text.charCodeAt(i); const v = c < 128 ? LOOKUP[c]! : -1;
      if (v < 0) throw new Error('bad_base64');
      acc = (acc << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; acc &= (1 << bits) - 1; }
    }
    // a slice ends on a multiple of 4 characters, so no bits are left over between slices, except at the very end
    await breathe(last);
  }
  return out.subarray(0, o);
}

export async function encodeBase64Async(bytes: Uint8Array): Promise<string> {
  const parts: string[] = []; const last = { t: nowMs() };
  const SLICE = 3 * (SLICE_CHARS / 4);
  for (let start = 0; start < bytes.length; start += SLICE) {
    parts.push(encodeBase64(bytes.subarray(start, Math.min(bytes.length, start + SLICE))));
    await breathe(last);
  }
  return parts.join('');
}
