// S5-A5 merge gate 2 (ADR-010 D3.1, "Gate, whichever way"): the APK hash gate, on every ABI.
//   node scripts/ci/check-apk-pdfium.mjs --apk <app.apk> --lock <pdfium.lock.json>      exit 0 or 1; every problem is printed with its ABI and path
// For each ABI of the lock that ships: lib/<abi>/libpdfium.so is there and has the lock's soSha256 (or soSha256AfterAgp when set); lib/<abi>/libpdfiumandroid.so (the binding's JNI glue) is there; the 64-bit
// libraries (loadAlign 16384) have every PT_LOAD aligned to 16 KB; no exported symbol of libpdfium.so matches a lock.forbiddenSymbolPatterns expression. An ABI that does not ship (x86) has no libpdfium.so.
// No entry anywhere in the APK has the SHA-256 of the AAR's own libpdfium.so (lock.aarSoSha256). The zip and the ELF files are read here (no unzip, readelf or nm needed); little-endian ELF only (every Android ABI).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const sha = (b) => createHash('sha256').update(b).digest('hex');

/** Entries of a zip (central directory): [{ name, read() }]. Throws when the file is not a zip. Zip64 is not needed for an APK of this size. */
export function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central directory');
    const method = buf.readUInt16LE(p + 10); const csize = buf.readUInt32LE(p + 20); const nameLen = buf.readUInt16LE(p + 28); const extraLen = buf.readUInt16LE(p + 30); const commentLen = buf.readUInt16LE(p + 32); const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    entries.push({ name, read() {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28); const data = buf.subarray(start, start + csize);
      if (method === 0) return data;
      if (method === 8) return inflateRawSync(data);
      throw new Error(`unsupported zip method ${method}`);
    } });
  }
  return entries;
}

/** { loadAligns: number[], exported: string[] } of a little-endian ELF shared object. */
export function readElf(b) {
  if (b.length < 64 || b.readUInt32BE(0) !== 0x7f454c46) throw new Error('not an ELF file');
  const is64 = b[4] === 2; if (b[5] !== 1) throw new Error('big-endian ELF is not supported');
  const u16 = (o) => b.readUInt16LE(o); const u32 = (o) => b.readUInt32LE(o); const u64 = (o) => Number(b.readBigUInt64LE(o));
  const word = is64 ? u64 : u32;
  const phoff = is64 ? u64(32) : u32(28); const shoff = is64 ? u64(40) : u32(32);
  const phentsize = u16(is64 ? 54 : 42); const phnum = u16(is64 ? 56 : 44); const shentsize = u16(is64 ? 58 : 46); const shnum = u16(is64 ? 60 : 48);
  const loadAligns = [];
  for (let i = 0; i < phnum; i++) { const o = phoff + i * phentsize; if (u32(o) === 1) loadAligns.push(is64 ? u64(o + 48) : u32(o + 28)); }
  const sec = (i) => { const o = shoff + i * shentsize; return { type: u32(o + 4), offset: word(o + (is64 ? 24 : 16)), size: word(o + (is64 ? 32 : 20)), link: u32(o + (is64 ? 40 : 24)), entsize: word(o + (is64 ? 56 : 36)) }; };
  const exported = [];
  for (let i = 0; i < shnum; i++) {
    const s = sec(i); if (s.type !== 11) continue; // SHT_DYNSYM
    const str = sec(s.link); const ent = s.entsize || (is64 ? 24 : 16);
    for (let o = s.offset; o + ent <= s.offset + s.size; o += ent) {
      const nameOff = u32(o); const shndx = u16(o + (is64 ? 6 : 14)); if (shndx === 0 || nameOff === 0) continue; // undefined
      const start = str.offset + nameOff; exported.push(b.toString('latin1', start, b.indexOf(0, start)));
    }
  }
  return { loadAligns, exported };
}

export function checkApk(apkBytes, lock) {
  const p = [];
  const entries = readZip(apkBytes);
  const patterns = [];
  if (!Array.isArray(lock.forbiddenSymbolPatterns) || lock.forbiddenSymbolPatterns.length === 0) p.push('lock.forbiddenSymbolPatterns is empty: nothing would be checked for V8 and XFA code');
  else for (const s of lock.forbiddenSymbolPatterns) { try { patterns.push(new RegExp(s)); } catch { p.push(`lock.forbiddenSymbolPatterns holds an invalid expression ${JSON.stringify(s)}`); } }
  const byName = new Map(entries.map((e) => [e.name, e]));
  const aar = new Map(Object.entries(lock.aarSoSha256 ?? {}).map(([abi, h]) => [h, abi]));
  for (const e of entries) { const abi = aar.get(sha(e.read())); if (abi !== undefined) p.push(`${e.name}: has the hash of the AAR's own libpdfium.so for ${abi}; the binding's library must not ship (ours replaces it)`); }
  for (const [abi, spec] of Object.entries(lock.abis ?? {})) {
    const so = `lib/${abi}/libpdfium.so`; const glue = `lib/${abi}/libpdfiumandroid.so`;
    if (!spec.shipped) { if (byName.has(so)) p.push(`${abi}: ${so} is in the APK but this ABI does not ship`); continue; }
    const e = byName.get(so);
    if (!e) p.push(`${abi}: ${so} is missing`);
    else {
      const bytes = e.read(); const h = sha(bytes);
      const want = [spec.soSha256, spec.soSha256AfterAgp].filter(Boolean);
      if (!want.includes(h)) p.push(`${abi}: ${so} has hash ${h}, the lock has ${want.join(' or ')}`);
      try {
        const elf = readElf(bytes);
        if (spec.loadAlign % 16384 === 0 && spec.loadAlign > 0) { const bad = elf.loadAligns.filter((a) => a % 16384 !== 0); if (elf.loadAligns.length === 0 || bad.length) p.push(`${abi}: ${so} has a PT_LOAD segment not aligned to 16 KB (${elf.loadAligns.join(', ')})`); }
        for (const re of patterns) { const hit = elf.exported.filter((s) => re.test(s)); if (hit.length) p.push(`${abi}: ${so} exports ${hit.length} symbol(s) matching ${re} (first: ${hit[0]})`); }
      } catch (err) { p.push(`${abi}: ${so} cannot be read as ELF (${err.message})`); }
    }
    if (!byName.has(glue)) p.push(`${abi}: ${glue} (the binding's JNI glue) is missing`);
  }
  return p;
}

function main(argv) {
  const o = {}; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { o[argv[i].slice(2)] = argv[i + 1]; i++; }
  if (!o.apk || !o.lock) { console.error('usage: node scripts/ci/check-apk-pdfium.mjs --apk <app.apk> --lock <pdfium.lock.json>'); return 1; }
  let lock; try { lock = JSON.parse(readFileSync(o.lock, 'utf8')); if (!lock?.abis) throw new Error('shape'); } catch { console.error('check-apk-pdfium: the lock cannot be read'); return 1; }
  let problems; try { problems = checkApk(readFileSync(o.apk), lock); } catch (e) { console.error(`check-apk-pdfium: the APK cannot be read (${e.message})`); return 1; }
  for (const m of problems) console.error(`check-apk-pdfium: ${m}`);
  if (problems.length === 0) console.log(`check-apk-pdfium: ${Object.values(lock.abis).filter((a) => a.shipped).length} ABIs hold the locked libpdfium.so, 16 KB aligned where 64-bit, no V8 or XFA symbol, no AAR copy`);
  return problems.length === 0 ? 0 : 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
