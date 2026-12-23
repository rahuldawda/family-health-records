// STORY-087 AC1, AC6: a streaming ZIP writer. Entries are stored (reports are PDFs and photos, already compressed), written chunk by chunk with a data
// descriptor, so no file is held whole. No ZIP64: more than 65,535 entries, or a size or offset past 4 GiB, is refused. Names are checked before anything is written.

export interface ArchiveWriter {
  add(path: string, data: Uint8Array | AsyncIterable<Uint8Array>): Promise<void>;
  close(): Promise<void>;
  abort(): Promise<void>;
}

export class ZipError extends Error {
  readonly code: string;
  constructor(code: string) { super(code); this.name = 'ZipError'; this.code = code; }
}

const MAX_ENTRIES = 0xffff;
const MAX_32 = 0xffffffff;
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crcUpdate = (crc: number, b: Uint8Array): number => { let c = crc; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]!) & 0xff]! ^ (c >>> 8); return c; };

const enc = new TextEncoder();

function safeName(name: string): boolean {
  if (typeof name !== 'string' || name === '' || name.startsWith('/') || name.endsWith('/')) return false;
  if (name.includes('\\') || name.includes('\0') || name.includes('//') || /^[A-Za-z]:/.test(name)) return false;
  return !name.split('/').some((s) => s === '.' || s === '..');
}

function dos(now: Date): { time: number; date: number } {
  const y = Math.max(1980, now.getUTCFullYear());
  return { time: (now.getUTCHours() << 11) | (now.getUTCMinutes() << 5) | (now.getUTCSeconds() >> 1), date: ((y - 1980) << 9) | ((now.getUTCMonth() + 1) << 5) | now.getUTCDate() };
}

interface Entry { name: Uint8Array; crc: number; size: number; offset: number }

/** `write` receives the archive's bytes in order and may be async (back pressure: it is awaited). `now` stamps the entries. */
export function createZipArchive(write: (chunk: Uint8Array) => void | Promise<void>, o: { now?: () => Date } = {}): ArchiveWriter {
  const entries: Entry[] = [];
  const seen = new Set<string>();
  let offset = 0;
  let state: 'open' | 'busy' | 'closed' | 'broken' = 'open';
  let stopped = false; // abort() during an add: nothing more is written, whatever the add in flight goes on to do
  const out = async (b: Uint8Array) => { if (stopped) throw new ZipError('archive_broken'); await write(b); offset += b.length; };

  async function add(path: string, data: Uint8Array | AsyncIterable<Uint8Array>): Promise<void> {
    if (state === 'closed') throw new ZipError('archive_closed');
    if (state === 'broken') throw new ZipError('archive_broken');
    if (state === 'busy') throw new ZipError('archive_busy');
    if (entries.length >= MAX_ENTRIES) throw new ZipError('archive_too_large');
    if (!safeName(path)) throw new ZipError('bad_name');
    const key = path.toLowerCase();
    if (seen.has(key)) throw new ZipError('duplicate_name');
    const name = enc.encode(path);
    if (name.length > 0xffff) throw new ZipError('bad_name');
    if (offset > MAX_32) throw new ZipError('archive_too_large');
    state = 'busy';
    try {
      const { time, date } = dos((o.now ?? (() => new Date()))());
      const head = new Uint8Array(30 + name.length); const v = new DataView(head.buffer);
      v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0808, true); v.setUint16(8, 0, true); v.setUint16(10, time, true); v.setUint16(12, date, true);
      v.setUint16(26, name.length, true); head.set(name, 30);
      const start = offset;
      await out(head);
      let crc = 0xffffffff; let size = 0;
      const take = async (c: Uint8Array) => {
        if (c.length === 0) return;
        crc = crcUpdate(crc, c); size += c.length;
        if (size > MAX_32) throw new ZipError('archive_too_large');
        await out(c);
      };
      if (data instanceof Uint8Array) await take(data); else for await (const c of data) await take(c);
      const final = (crc ^ 0xffffffff) >>> 0;
      const dd = new Uint8Array(16); const d = new DataView(dd.buffer);
      d.setUint32(0, 0x08074b50, true); d.setUint32(4, final, true); d.setUint32(8, size, true); d.setUint32(12, size, true);
      await out(dd);
      entries.push({ name, crc: final, size, offset: start });
      seen.add(key);
      state = 'open';
    } catch (e) { state = 'broken'; throw e; }
  }

  async function close(): Promise<void> {
    if (state === 'closed') return;
    if (state !== 'open') throw new ZipError(state === 'busy' ? 'archive_busy' : 'archive_broken');
    state = 'busy';
    try {
      const cdStart = offset;
      const { time, date } = dos((o.now ?? (() => new Date()))());
      for (const e of entries) {
        const b = new Uint8Array(46 + e.name.length); const v = new DataView(b.buffer);
        v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint16(8, 0x0808, true); v.setUint16(10, 0, true);
        v.setUint16(12, time, true); v.setUint16(14, date, true); v.setUint32(16, e.crc, true); v.setUint32(20, e.size, true); v.setUint32(24, e.size, true);
        v.setUint16(28, e.name.length, true); v.setUint32(42, e.offset, true); b.set(e.name, 46);
        await out(b);
      }
      const cdSize = offset - cdStart;
      if (cdStart > MAX_32 || cdSize > MAX_32) throw new ZipError('archive_too_large');
      const end = new Uint8Array(22); const v = new DataView(end.buffer);
      v.setUint32(0, 0x06054b50, true); v.setUint16(8, entries.length, true); v.setUint16(10, entries.length, true); v.setUint32(12, cdSize, true); v.setUint32(16, cdStart, true);
      await out(end);
      state = 'closed';
    } catch (e) { state = 'broken'; throw e; }
  }

  return { add, close, abort: async () => { if (state !== 'closed') { state = 'broken'; stopped = true; } } };
}
