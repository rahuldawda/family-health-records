// STORY-006 AC9 (the stored object's sha256 equals the cleaned file's) and ADR-010 D1 `Hasher`, web adapter (S5-A3): SHA-256 by WebCrypto, no dependency.
// Module under test: apps/web/src/engines/hasher.ts exporting sha256Hex(bytes: Uint8Array): Promise<string> (lower-case hex, 64 characters).
import { createHash, randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { sha256Hex } from '../src/engines/hasher.ts';

describe('STORY-006 AC9 the hash is SHA-256, as lower-case hex', () => {
  it('STORY-006 AC9 the published test vectors: the empty input and "abc"', async () => {
    expect(await sha256Hex(new Uint8Array())).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(await sha256Hex(new TextEncoder().encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('STORY-006 AC9 it agrees with an independent implementation on random inputs of several sizes, including a view into a larger buffer', async () => {
    for (const n of [1, 63, 64, 65, 1000, 1_048_576 + 7]) { const b = randomBytes(n); expect(await sha256Hex(new Uint8Array(b)), String(n)).toBe(createHash('sha256').update(b).digest('hex')); }
    const big = randomBytes(100); const view = new Uint8Array(big.buffer, big.byteOffset + 10, 50);
    expect(await sha256Hex(view)).toBe(createHash('sha256').update(big.subarray(10, 60)).digest('hex'));
  });
  it('STORY-006 AC9 it uses crypto.subtle.digest with SHA-256 and does not change its input', async () => {
    const spy = vi.spyOn(crypto.subtle, 'digest'); const b = Uint8Array.from([1, 2, 3]);
    await sha256Hex(b);
    expect(spy).toHaveBeenCalledTimes(1); expect(String(spy.mock.calls[0]![0]).replace(/\W/g, '').toUpperCase()).toBe('SHA256');
    expect([...b]).toEqual([1, 2, 3]); spy.mockRestore();
  });
});
