// Supabase Auth session storage on Android (STORY-085 AC6, SR-11, SR-12, THREAT_MODEL D3).
// The session goes to expo-secure-store (Android Keystore), never plain storage, never logged.
//
// Verified in expo-secure-store 58.0.4's own source (src/SecureStore.ts, 19 Dec 2026): a key must be non-empty and match
// /^[\w.-]+$/, i.e. letters, digits, "_", "." and "-". NOT found in that source: the 2048-byte value limit the test double
// enforces. It is UNVERIFIED, so values are split into chunks of at most CHUNK_BYTES and the adapter works whatever the real limit is.
//
// Layout for a caller key K, with base = encodeKey(K):
//   base + ".m"      the number of chunks, as a decimal string (written last, so a reader never sees a half-written value)
//   base + "." + i   chunk i
// encodeKey keeps [A-Za-z0-9-] and writes every other UTF-8 byte as "_" plus two lowercase hex digits ("_" itself included, "." included),
// so it is injective (no two keys share a base) and base never contains ".", so the suffixes cannot collide with another key's base.

export interface SecureStoreLike {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export interface TokenStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const CHUNK_BYTES = 1800; // headroom under the UNVERIFIED 2048-byte limit
const enc = new TextEncoder();

export function encodeKey(key: string): string {
  let out = '';
  for (const b of enc.encode(key)) {
    const c = String.fromCharCode(b);
    out += /[A-Za-z0-9-]/.test(c) ? c : `_${b.toString(16).padStart(2, '0')}`;
  }
  return out === '' ? '_' : out; // an empty key still needs a non-empty safe name ("_" alone is never produced otherwise)
}

/** Split into pieces of at most CHUNK_BYTES UTF-8 bytes, never inside a code point. */
function split(value: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let curBytes = 0;
  for (const ch of value) {
    const n = enc.encode(ch).length;
    if (curBytes + n > CHUNK_BYTES) { parts.push(cur); cur = ''; curBytes = 0; }
    cur += ch;
    curBytes += n;
  }
  parts.push(cur); // an empty value is one empty chunk
  return parts;
}

export function createSecureTokenStorage(store: SecureStoreLike): TokenStorage {
  // Supabase can call setItem (token refresh) while another call is in flight; serialise per key so chunks never interleave.
  const queues = new Map<string, Promise<unknown>>();
  const serial = <T>(key: string, fn: () => Promise<T>): Promise<T> => {
    const prev = queues.get(key) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    const tail = next.catch(() => undefined);
    queues.set(key, tail);
    void tail.then(() => { if (queues.get(key) === tail) queues.delete(key); });
    return next;
  };

  const countOf = async (base: string): Promise<number | null> => {
    const m = await store.getItemAsync(`${base}.m`);
    if (m === null || !/^[0-9]{1,6}$/.test(m)) return null;
    return Number(m);
  };

  return {
    getItem: (key) => serial(key, async () => {
      const base = encodeKey(key);
      const n = await countOf(base);
      if (n === null || n < 1) return null;
      let raw = '';
      for (let i = 0; i < n; i++) {
        const part = await store.getItemAsync(`${base}.${i}`);
        if (part === null) return null; // damaged: fail closed, the caller signs in again
        raw += part;
      }
      return raw;
    }),

    setItem: (key, value) => serial(key, async () => {
      const base = encodeKey(key);
      const oldN = (await countOf(base)) ?? 0;
      const parts = split(value);
      for (let i = 0; i < parts.length; i++) await store.setItemAsync(`${base}.${i}`, parts[i]!);
      await store.setItemAsync(`${base}.m`, String(parts.length)); // commit
      for (let i = parts.length; i < oldN; i++) await store.deleteItemAsync(`${base}.${i}`); // stale tail
    }),

    removeItem: (key) => serial(key, async () => {
      const base = encodeKey(key);
      const n = (await countOf(base)) ?? 0;
      await store.deleteItemAsync(`${base}.m`); // first, so a half-removed value reads as absent
      for (let i = 0; i < n; i++) await store.deleteItemAsync(`${base}.${i}`);
    }),
  };
}

