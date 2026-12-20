// S5-A3 (STORY-006 AC9), ADR-010 D1 `Hasher`: SHA-256 of the exact bytes that will be stored, by WebCrypto, as lower-case hex. It reads the whole input, which is why the engine limits exist.
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}
