// STORY-087 AC1, AC6 (slice 4, PR S4-9): the archive is a valid ZIP that any unzip tool opens, written as it goes (so a 200-report export does not sit in memory), with safe names.
// Module under test: packages/core/src/export/zip.ts, `createZipArchive(write)` returning the ArchiveWriter the export uses: add(path, bytes | async iterable of chunks), close(), abort().
// The reader below is the test's own (end of central directory, central directory, local headers, CRC-32); entries may be stored or deflated. Contract: docs/testing/s4/S4-9.md.
import { randomBytes } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { createZipArchive } from '../src/export/zip.ts';

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function readZip(buf: Uint8Array): { name: string; data: Uint8Array; flags: number }[] {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('no end of central directory');
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const out: { name: string; data: Uint8Array; flags: number }[] = [];
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('bad central header');
    const flags = v.getUint16(p + 8, true); const method = v.getUint16(p + 10, true); const crc = v.getUint32(p + 16, true);
    const csize = v.getUint32(p + 20, true); const usize = v.getUint32(p + 24, true);
    const nlen = v.getUint16(p + 28, true); const xlen = v.getUint16(p + 30, true); const clen = v.getUint16(p + 32, true); const lho = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nlen));
    if (v.getUint32(lho, true) !== 0x04034b50) throw new Error('bad local header');
    const start = lho + 30 + v.getUint16(lho + 26, true) + v.getUint16(lho + 28, true);
    const raw = buf.subarray(start, start + csize);
    const data = method === 0 ? raw : method === 8 ? new Uint8Array(inflateRawSync(raw)) : (() => { throw new Error(`method ${method}`); })();
    if (data.length !== usize) throw new Error(`${name}: size ${data.length} != ${usize}`);
    if (crc32(data) !== crc) throw new Error(`${name}: crc mismatch`);
    out.push({ name, data, flags });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

function sink() {
  const chunks: Uint8Array[] = []; const writes: number[] = [];
  return { write: (c: Uint8Array) => { chunks.push(new Uint8Array(c)); writes.push(c.length); }, bytes: () => { const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0)); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out; }, writes, total: () => writes.reduce((a, b) => a + b, 0) };
}
async function* parts(...xs: Uint8Array[]) { for (const x of xs) yield x; }
const enc = new TextEncoder();

describe('STORY-087 AC1 a valid ZIP', () => {
  it('STORY-087 AC1 text, a streamed file, an empty file and a large random file come back byte for byte, with their names', async () => {
    const s = sink(); const z = createZipArchive(s.write);
    const big = new Uint8Array(randomBytes(3_000_000));
    await z.add('README.txt', enc.encode('hello\n'));
    await z.add('documents/p/d.pdf', parts(enc.encode('%PDF-'), enc.encode('one;'), enc.encode('two')));
    await z.add('empty.json', new Uint8Array(0));
    await z.add('documents/p/big.jpg', parts(big.subarray(0, 1_000_000), big.subarray(1_000_000)));
    await z.close();
    const got = readZip(s.bytes());
    expect(got.map((g) => g.name)).toEqual(['README.txt', 'documents/p/d.pdf', 'empty.json', 'documents/p/big.jpg']);
    expect(new TextDecoder().decode(got[0]!.data)).toBe('hello\n');
    expect(new TextDecoder().decode(got[1]!.data)).toBe('%PDF-one;two');
    expect(got[2]!.data.length).toBe(0);
    expect(Buffer.compare(Buffer.from(got[3]!.data), Buffer.from(big))).toBe(0);
  });

  it('STORY-087 AC1 a name with Indian-script letters is stored as UTF-8 and flagged as such (so unzip shows it right)', async () => {
    const s = sink(); const z = createZipArchive(s.write);
    await z.add('documents/दस्तावेज़.txt', enc.encode('x'));
    await z.close();
    const [e] = readZip(s.bytes());
    expect(e!.name).toBe('documents/दस्तावेज़.txt');
    expect(e!.flags & 0x0800).toBe(0x0800);
  });

  it('STORY-087 AC1 an archive with no entries is still a valid ZIP', async () => {
    const s = sink(); const z = createZipArchive(s.write);
    await z.close();
    expect(readZip(s.bytes())).toEqual([]);
  });
});

describe('STORY-087 AC6 written as it goes', () => {
  it('STORY-087 AC6 after a large entry is added, its bytes have already gone to the sink; no single write holds the archive', async () => {
    const s = sink(); const z = createZipArchive(s.write);
    const chunk = new Uint8Array(randomBytes(1_000_000));
    await z.add('a.bin', parts(chunk, chunk, chunk, chunk));
    expect(s.total()).toBeGreaterThanOrEqual(4_000_000);
    expect(Math.max(...s.writes)).toBeLessThanOrEqual(1_100_000);
    await z.close();
    expect(readZip(s.bytes())[0]!.data.length).toBe(4_000_000);
  });

  it('STORY-087 AC6 the writer pulls the source chunk by chunk: it does not drain an iterable into memory before writing', async () => {
    const s = sink(); const z = createZipArchive(s.write);
    let produced = 0;
    async function* gen() { for (let i = 0; i < 20; i++) { produced += 1; expect(produced - Math.ceil(s.total() / 100_000), 'chunks produced but not yet written').toBeLessThanOrEqual(3); yield new Uint8Array(100_000).fill(i); } }
    await z.add('x.bin', gen());
    await z.close();
    expect(produced).toBe(20);
  });
});

describe('STORY-087 AC2 safe names and a refused misuse', () => {
  it.each(['../x', '/abs', 'a/../b', 'a\\b', '', 'a//b', 'a/./b', 'x\0y', 'C:/x', './x', 'a/'])('STORY-087 AC2 the name %j is refused (extracting the archive can never write outside its folder)', async (name) => {
    const s = sink(); const z = createZipArchive(s.write);
    await expect(z.add(name, enc.encode('x'))).rejects.toThrow();
  });

  it('STORY-087 AC2 a name used twice is refused', async () => {
    const s = sink(); const z = createZipArchive(s.write);
    await z.add('a.txt', enc.encode('1'));
    await expect(z.add('a.txt', enc.encode('2'))).rejects.toThrow();
  });

  it('STORY-087 AC2 nothing can be added after close, and close twice is harmless', async () => {
    const s = sink(); const z = createZipArchive(s.write);
    await z.close();
    await expect(z.add('a.txt', enc.encode('1'))).rejects.toThrow();
    await expect(z.close()).resolves.toBeUndefined();
  });

  it('STORY-087 AC6 a source that fails half way fails the add, and the archive is not finished by itself', async () => {
    const s = sink(); const z = createZipArchive(s.write);
    async function* bad() { yield enc.encode('a'); throw new Error('network'); }
    await expect(z.add('a.bin', bad())).rejects.toThrow();
    await z.abort();
    await expect(z.add('b.txt', enc.encode('x'))).rejects.toThrow();
  });

  it('STORY-087 AC6 ZIP64 is not written: more than 65,535 entries is refused with a clear error, never a corrupt archive', async () => {
    const s = sink(); const z = createZipArchive(s.write);
    for (let i = 0; i < 65_535; i++) await z.add(`f/${i}`, new Uint8Array(0));
    await expect(z.add('one-too-many', new Uint8Array(0))).rejects.toMatchObject({ code: 'archive_too_large' });
  }, 60_000);
});
