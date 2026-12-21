// STORY-006 R3 and security S5-A6 R3.4 (S5-A6): complete-upload hashes the stored object as a stream, in bounded memory, and refuses a file over the cap while it is being read.
// Module under test: backend/supabase/functions/_shared/stream-hash.ts (pure; the digest is injected: node's incremental SHA-256 stands in for jsr:@std/crypto here). Synthetic bytes only.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hashStream, type Digest } from '../_shared/stream-hash.ts';
import { Sha256 } from '../_shared/sha256.ts';

const digest: Digest = async (chunks) => { const h = createHash('sha256'); for await (const c of chunks) h.update(c); return new Uint8Array(h.digest()); };
/** a stream of `n` bytes in chunks of `chunk`; `pulled` counts the bytes the reader actually asked for */
function stream(n: number, chunk: number, counter?: { pulled: number }): ReadableStream<Uint8Array> {
  let sent = 0;
  return new ReadableStream<Uint8Array>({ pull(c) {
    if (sent >= n) { c.close(); return; }
    const size = Math.min(chunk, n - sent); const b = new Uint8Array(size).fill(0x25); sent += size; if (counter) counter.pulled += size; c.enqueue(b);
  } });
}
const sha = (n: number) => createHash('sha256').update(Buffer.alloc(n, 0x25)).digest('hex');

describe('STORY-006 R3 the stored object is hashed as a stream', () => {
  it('STORY-006 R3 the digest equals the one of the whole file, however it is cut into chunks, and the first 16 bytes are kept', async () => {
    for (const chunk of [1, 7, 1000, 65536]) {
      const r = await hashStream(stream(5000, chunk), { maxBytes: 10_000, expectedBytes: 5000 }, digest);
      expect(r.ok && r.hex).toBe(sha(5000)); expect(r.ok && r.head.length).toBe(16); expect(r.ok && r.bytes).toBe(5000);
    }
  });
  it('STORY-006 R3 a file over the cap is refused mid-stream: the read stops, and not all of it is pulled', async () => {
    const c = { pulled: 0 };
    const r = await hashStream(stream(10_000_000, 1000, c), { maxBytes: 5000, expectedBytes: 10_000_000 }, digest);
    expect(r).toEqual({ ok: false }); expect(c.pulled).toBeLessThan(100_000);
  });
  it('STORY-006 R3 exactly the cap is accepted, one byte over is refused', async () => {
    expect((await hashStream(stream(5000, 999), { maxBytes: 5000, expectedBytes: 5000 }, digest)).ok).toBe(true);
    expect((await hashStream(stream(5001, 999), { maxBytes: 5000, expectedBytes: 5001 }, digest)).ok).toBe(false);
  });
  it('STORY-006 R3 more bytes than the recorded size are refused while reading, fewer bytes at the end too, and a missing body', async () => {
    expect((await hashStream(stream(6000, 500), { maxBytes: 10_000, expectedBytes: 5000 }, digest)).ok).toBe(false);
    expect((await hashStream(stream(4000, 500), { maxBytes: 10_000, expectedBytes: 5000 }, digest)).ok).toBe(false);
    expect((await hashStream(null, { maxBytes: 10_000, expectedBytes: 5000 }, digest)).ok).toBe(false);
  });
  it('STORY-006 R3 a failing stream is not turned into a refusal (the function answers try again later)', async () => {
    const bad = new ReadableStream<Uint8Array>({ pull() { throw new Error('network'); } });
    await expect(hashStream(bad, { maxBytes: 10, expectedBytes: 10 }, digest)).rejects.toThrow();
  });
});

describe('STORY-006 R3 the incremental SHA-256 of complete-upload', () => {
  const hexOf = (b: Uint8Array) => Buffer.from(b).toString('hex');
  it('STORY-006 R3 the standard vectors: empty, abc, and the 448-bit and million-a messages', () => {
    expect(hexOf(new Sha256().digest())).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(hexOf(new Sha256().update(Buffer.from('abc')).digest())).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(hexOf(new Sha256().update(Buffer.from('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).digest())).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
    expect(hexOf(new Sha256().update(Buffer.alloc(1_000_000, 0x61)).digest())).toBe('cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
  });
  it('STORY-006 R3 it equals node over every length around the block edges and random cuts', () => {
    for (const n of [0, 1, 54, 55, 56, 57, 63, 64, 65, 119, 120, 127, 128, 129, 1000, 4097]) {
      const data = Buffer.alloc(n); for (let i = 0; i < n; i++) data[i] = (i * 31 + n) & 255;
      const want = createHash('sha256').update(data).digest('hex'); const h = new Sha256();
      for (let i = 0; i < n;) { const cut = 1 + ((i * 7 + n) % 70); h.update(data.subarray(i, i + cut)); i += cut; }
      expect(hexOf(h.digest()), `length ${n}`).toBe(want);
    }
  });
});
