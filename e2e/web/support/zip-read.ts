// A small ZIP reader for the export specs (STORY-087): it reads the central directory, as every ZIP tool does, so an archive that was written as a
// stream (sizes in the data descriptor) is read the same way. Supports stored and deflated entries only (the app writes no ZIP64). It checks each entry's
// CRC-32, so a damaged or truncated archive fails here instead of passing as "a file that looks like a ZIP". No dependency: node:zlib only.
import { crc32, inflateRawSync } from 'node:zlib';

export class ZipReadError extends Error {}

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

/** Entry name -> bytes. Throws ZipReadError for anything that is not a well-formed archive (bad signature, duplicate name, unsupported method, CRC mismatch). */
export function readZip(buf: Buffer): Map<string, Buffer> {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === EOCD) { eocd = i; break; }
  }
  if (eocd < 0) throw new ZipReadError('no end-of-central-directory record: not a ZIP file, or cut short');
  const count = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) throw new ZipReadError('ZIP64 is not supported');
  const out = new Map<string, Buffer>();
  let p = cdOffset;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== CENTRAL) throw new ZipReadError(`entry ${n}: bad central directory signature`);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    p += 46 + nameLen + extraLen + commentLen;
    if (out.has(name)) throw new ZipReadError(`duplicate entry name: ${name}`);
    if (buf.readUInt32LE(local) !== LOCAL) throw new ZipReadError(`${name}: bad local header signature`);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + csize);
    if (raw.length !== csize) throw new ZipReadError(`${name}: data runs past the end of the file`);
    let data: Buffer;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = inflateRawSync(raw);
    else throw new ZipReadError(`${name}: unsupported compression method ${method}`);
    if (data.length !== usize) throw new ZipReadError(`${name}: size ${data.length} is not the ${usize} the directory says`);
    if (crc32(data) !== crc) throw new ZipReadError(`${name}: CRC-32 does not match`);
    out.set(name, data);
  }
  return out;
}

/** The text of a JSON entry, parsed. */
export function jsonEntry(zip: Map<string, Buffer>, name: string): unknown {
  const e = zip.get(name);
  if (!e) throw new ZipReadError(`the archive has no ${name}; it has: ${[...zip.keys()].sort().join(', ')}`);
  return JSON.parse(e.toString('utf8'));
}
