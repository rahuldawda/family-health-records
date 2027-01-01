// STORY-006 AC8 and AC9 (ADR-010 step 6): a file is not refused because its bytes, or the words on its pages, hold `/JS`, `/AA`, `/EF`... by chance, and nothing active gets through because of that.
// Modules under test: packages/core/src/pdf/names.ts, strip.ts, inline-pictures.ts, filters.ts, extraction/optimise.ts.
// Every attack here stands next to its harmless twin, so each test says both things: the twin is accepted, the attack is refused or gone. Synthetic data only; the PDFs are built from plain strings.
import { deflateSync } from 'node:zlib';
import { PDFDocument, PDFName, PDFRawStream, type PDFObject } from '@cantoo/pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { optimiseDigital } from '../src/extraction/optimise.ts';
import { unpack } from '../src/pdf/filters.ts';
import { stripActiveContent } from '../src/pdf/strip.ts';

const enc = (s: string) => Uint8Array.from(Buffer.from(s, 'latin1'));
const cat = (...p: Uint8Array[]) => Uint8Array.from(Buffer.concat(p));
const str = (b: Uint8Array) => Buffer.from(b).toString('latin1');

/** What PDF.js sees of a file. */
async function look(bytes: Uint8Array) {
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), enableXfa: false, useSystemFonts: false, verbosity: 0 });
  try {
    const doc = await task.promise; const pageTexts: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) pageTexts.push((await (await doc.getPage(p)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ').trim());
    return { pageCount: doc.numPages, pageTexts, hasJSActions: await doc.hasJSActions(), attachments: Object.keys((await doc.getAttachments()) ?? {}).length, open: await doc.getOpenAction() };
  } finally { await task.destroy(); }
}
const inspect = async (b: Uint8Array) => { const { pageCount, pageTexts, hasJSActions, attachments } = await look(b); return { pageCount, pageTexts, hasJSActions, attachments }; };
const strip = (b: Uint8Array) => stripActiveContent(b, { inspect });
const accepted = async (b: Uint8Array) => { const r = await strip(b); if (!r.ok) throw new Error(`refused: ${r.reason}`); return r.bytes; };
const REFUSED = { ok: false, reason: 'verification_failed' };

// ---------- a PDF from plain strings
type Obj = string | { dict: string; data: Uint8Array; length?: number; after?: string };
function file(objects: Record<number, Obj>, trailer = ''): Uint8Array {
  const parts: Uint8Array[] = [enc('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')]; const at: Record<number, number> = {}; let pos = parts[0]!.length; const nums = Object.keys(objects).map(Number);
  const add = (b: Uint8Array) => { parts.push(b); pos += b.length; };
  for (const n of nums) {
    const o = objects[n]!; at[n] = pos;
    if (typeof o === 'string') add(enc(`${n} 0 obj\n${o}\nendobj\n`)); else add(cat(enc(`${n} 0 obj\n<< ${o.dict} /Length ${o.length ?? o.data.length} >>\nstream\n`), o.data, enc(`\nendstream\n${o.after ?? ''}endobj\n`)));
  }
  const size = Math.max(...nums) + 1; let xref = `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let i = 1; i < size; i++) xref += at[i] === undefined ? '0000000000 65535 f \n' : `${String(at[i]).padStart(10, '0')} 00000 n \n`;
  return cat(...parts, enc(`${xref}trailer\n<< /Size ${size} /Root 1 0 R ${trailer} >>\nstartxref\n${pos}\n%%EOF\n`));
}
const TEXT = 'Hemoglobin 13.2 g/dL';
/** One page with a line of text, and whatever else a test hangs on it. Object 6 is the picture `/Im`. */
const page = (more: Record<number, Obj> = {}, o: { resources?: string; content?: Uint8Array; contentDict?: string; trailer?: string } = {}) => file({
  1: '<< /Type /Catalog /Pages 2 0 R >>', 2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  3: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> ${more[6] ? '/XObject << /Im 6 0 R >>' : ''} ${o.resources ?? ''} >> >>`,
  4: { dict: o.contentDict ?? '', data: o.content ?? enc(`BT /F1 12 Tf 20 250 Td (${TEXT}) Tj ET${more[6] ? ' q 99 0 0 99 20 20 cm /Im Do Q' : ''}`) },
  5: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', ...more,
}, o.trailer);

// ---------- pictures
const CHANCE = '\x91/JS\x02\xfe/AA\x80\x07/EF\xff\x01/URI\x03/J#53\x9c'; // the short names as they turn up in random bytes, also written with an escape
const W = 16; const H = 8;
/** 16 by 8 grey pixels that hold `s`. */
const pixels = (s: string) => { const b = new Uint8Array(W * H).fill(0x80); b.set(enc(s), 5); if (s.length > W * H - 5) throw new Error('too long'); return b; };
const image = (data: Uint8Array, filter = '', space = '/DeviceGray') => ({ dict: `/Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace ${space} /BitsPerComponent 8 ${filter}`, data });
const a85 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 4) { const n = Math.min(4, b.length - i); let v = 0; for (let k = 0; k < 4; k++) v = v * 256 + (b[i + k] ?? 0); let g = ''; for (let k = 0; k < 5; k++) { g = String.fromCharCode(33 + (v % 85)) + g; v = Math.floor(v / 85); } s += g === '!!!!!' && n === 4 ? 'z' : g.slice(0, n + 1); } return enc(`${s}~>`); };
/** A JPEG as far as its segments go: start, a table, a frame, a scan with `scan` as its data, end. No viewer needs to draw it here. */
const jpeg = (scan: string) => cat(Uint8Array.of(0xff, 0xd8, 0xff, 0xdb, 0, 67, 0), new Uint8Array(64).fill(16), Uint8Array.of(0xff, 0xc0, 0, 11, 8, 0, H, 0, W, 1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0), enc(scan.replace(/\xff/g, '\xfe')), Uint8Array.of(0xff, 0xd9));
/** The bytes whose ASCII85 form holds `name` where a group of five starts. */
const behindA85 = async (name: string) => (await unpack(['ASCII85Decode'], [], enc(`${name.padEnd(5, '!')}5sdq,77Kd<~>`), () => {}, async () => {}))!.bytes;
/** A JPEG whose ASCII85 form holds the names. */
async function jpegBehindA85(...names: string[]): Promise<Uint8Array> {
  const start = jpeg('').subarray(0, -2); const b = cat(start, new Uint8Array((4 - (start.length % 4)) % 4).fill(1), ...await Promise.all(names.map(behindA85)), Uint8Array.of(0xff, 0xd9));
  for (const n of names) expect(str(a85(b))).toContain(`${n}!`);
  return b;
}
/** Every stream of a file as it is stored, by the library (the strip's own output is well formed). */
async function stored(pdf: Uint8Array): Promise<string[]> { const d = await PDFDocument.load(pdf, { updateMetadata: false }); return d.context.enumerateIndirectObjects().map(([, x]) => x as PDFObject).filter((x): x is PDFRawStream => x instanceof PDFRawStream).map((x) => str(x.getContents())); }

describe('STORY-006 AC9 names that stand in data by chance do not refuse a file', () => {
  it.each<[string, () => Obj | Promise<Obj>]>([
    ['the pixels of a picture, stored as they are', () => image(pixels(CHANCE))],
    ['pixels, with a line end after them', () => image(cat(pixels(CHANCE), enc('\r\n')))],
    ['pixels in colours of a table', () => image(pixels(CHANCE), '', '[/Indexed /DeviceRGB 255 7 0 R]')],
    ['a JPEG', () => image(jpeg(CHANCE), '/Filter /DCTDecode')],
    ['packed pixels: the packed bytes', () => image(deflateSync(pixels(CHANCE), { level: 0 }), '/Filter /FlateDecode')],
    ['packed pixels: the bytes inside', () => image(deflateSync(pixels(CHANCE + 'x'.repeat(40))), '/Filter /FlateDecode')],
    ['a JPEG in ASCII85', async () => image(a85(await jpegBehindA85('/AA', '/JS')), '/Filter [/ASCII85Decode /DCTDecode]')],
    ['a fax picture', () => image(enc(CHANCE), '/Filter /CCITTFaxDecode')],
  ])('STORY-006 AC9 %s: accepted, and the picture is kept byte for byte', async (_n, make) => {
    const im = await make() as { dict: string; data: Uint8Array }; expect(str(im.data) + (_n.includes('inside') ? '/JS' : ''), 'the names really stand there').toMatch(/\/(JS|AA)(?![A-Za-z0-9_.-])/);
    const out = await accepted(page({ 6: im, 7: { dict: '', data: new Uint8Array(768) } }));
    expect(await stored(out)).toContain(str(im.data)); expect((await look(out)).pageTexts).toEqual([TEXT]);
  });

  it('STORY-006 AC9 a font file and a colour profile that hold such names: accepted', async () => {
    const out = await accepted(page({
      5: '<< /Type /Font /Subtype /TrueType /BaseFont /Made /FontDescriptor 8 0 R >>', 8: '<< /Type /FontDescriptor /FontName /Made /Flags 32 /FontBBox [0 0 1 1] /ItalicAngle 0 /Ascent 1 /Descent 0 /CapHeight 1 /StemV 1 /FontFile2 9 0 R >>',
      9: { dict: '/Length1 60', data: enc(CHANCE) }, 6: image(pixels('x'), '', '[/ICCBased 10 0 R]'), 10: { dict: '/N 1', data: enc(CHANCE) },
    }));
    expect((await stored(out)).filter((s) => s === str(enc(CHANCE)))).toHaveLength(2);
  });

  it.each(['LV/EF 60%', 'Receipt/Collection 12:30', 'genotype AA/AA', 'Patient/Names', 'urine/URI', 'see /JavaScript and /Launch'])('STORY-006 AC9 the words "%s" on a page are text and no names: accepted, packed or not, with the same text', async (words) => {
    const content = enc(`BT /F1 12 Tf 20 250 Td (${words}) Tj ET % a remark /AA\n`);
    for (const [data, contentDict] of [[content, ''], [deflateSync(content), '/Filter /FlateDecode']] as const) expect((await look(await accepted(page({}, { content: data, contentDict })))).pageTexts).toEqual([words]);
  });
  it('STORY-006 AC9 the same words in a string outside the content (the spoken text of a tag): accepted', async () => {
    const words = '(Receipt/Collection \\(LV/EF\\) /JS)';
    const out = await accepted(page({}, { resources: `/Properties << /T << /ActualText ${words} >> >>`, content: enc(`/Span /T BDC BT /F1 12 Tf 20 250 Td (${TEXT}) Tj ET EMC`) })); expect(str(out)).toContain(words);
  });

  it('STORY-006 AC9 a photo inside the content of a page, in ASCII85, with such names in its text: accepted and not changed', async () => {
    const data = str(a85(await jpegBehindA85('/AA', '/EF')));
    const content = enc(`BT /F1 12 Tf 20 250 Td (${TEXT}) Tj ET q 99 0 0 99 0 0 cm\nBI /W ${W} /H ${H} /BPC 8 /CS /G /F [/A85 /DCT] ID\n${data}\nEI Q`);
    expect(await stored(await accepted(page({}, { content })))).toContain(str(content));
  });

  it('STORY-006 AC3 and AC9 the "never larger" rule: a name by chance in the input only means that the cleaned copy is stored; it is no refusal', async () => {
    const r = await optimiseDigital(page({ 6: image(jpeg(CHANCE), '/Filter /DCTDecode') }), { inspect });
    expect(r).toMatchObject({ ok: true, pageCount: 1, removedPageCount: 0, label: null });
  });
});

describe('STORY-006 AC8 and AC9 every way an active element could still reach the output', () => {
  const HIDDEN = '7 0 obj<</S/GoTo>>endobj'; // no forbidden name in it: that it looks like an object is enough
  it.each<[string, string]>([
    ['an object', HIDDEN], ['an object with the short names only', '7 0 obj<</AA<</O<</S/URI/URI(x)>>>>>>'], ['other blanks', '7\0\t0\r\nobj<<>>'], ['a remark between the numbers', '7 % 1\n0%x\robj<<>>'],
    ['no blank before obj', '7 0obj<<>>'], ['a trailer', 'trailer<</Root 7 0 R>>'], ['the start of a table', '\nstartxref\n12\n'], ['a whole PDF', '%PDF-1.4 ...'],
  ])('STORY-006 AC9 a lenient reader that rebuilds a broken file by searching the bytes: %s in the data of a picture is refused, however the picture is stored; the same picture with names by chance is accepted', async (_n, hidden) => {
    const ways: ((s: string) => Obj)[] = [(s) => image(pixels(s)), (s) => image(jpeg(s), '/Filter /DCTDecode'), (s) => image(deflateSync(pixels(s), { level: 0 }), '/Filter /FlateDecode'), (s) => image(enc(s), '/Filter /CCITTFaxDecode')];
    for (const way of ways) { await accepted(page({ 6: way(CHANCE) })); expect(await strip(page({ 6: way(hidden) }))).toEqual(REFUSED); }
  });
  it('STORY-006 AC9 the same in a font file, in a string outside the content, and in the content as it is stored', async () => {
    const font = (s: string): Record<number, Obj> => ({ 5: '<< /Type /Font /Subtype /TrueType /BaseFont /Made /FontDescriptor 8 0 R >>', 8: '<< /Type /FontDescriptor /FontName /Made /Flags 32 /FontFile2 9 0 R >>', 9: { dict: '', data: enc(s) } });
    const string = (s: string) => page({}, { resources: `/Properties << /T << /ActualText (${s}) >> >>` });
    const content = (s: string) => page({}, { content: enc(`BT /F1 12 Tf 20 250 Td (${s}) Tj ET`) });
    await accepted(page(font(CHANCE))); expect(await strip(page(font(HIDDEN)))).toEqual(REFUSED);
    await accepted(string('a/JS')); expect(await strip(string(HIDDEN))).toEqual(REFUSED);
    await accepted(content('a/JS')); expect(await strip(content(HIDDEN))).toEqual(REFUSED);
  });

  it('STORY-006 AC9 a picture whose data is not a picture: every name in it counts, the short ones too', async () => {
    await accepted(page({ 6: image(pixels('<< /S /URI /URI (x) >>')) }));
    for (const im of [image(enc('<< /S /URI /URI (x) >>')), image(cat(pixels('/JS'), enc('123'))), image(pixels('/JS').subarray(0, -1)), image(pixels('/JS'), '/Filter /DCTDecode'), image(pixels('/JS'), '/Filter /JPXDecode'), image(pixels('/JS'), '', '/Made')]) expect(await strip(page({ 6: im }))).toEqual(REFUSED);
  });
  it('STORY-006 AC9 the long names (a script, an action that starts a program, an attachment) never stand in data by chance: refused there as before, also inside several filters', async () => {
    const two = (s: string) => image(a85(deflateSync(pixels(s))), '/Filter [/ASCII85Decode /FlateDecode]');
    await accepted(page({ 6: two(CHANCE) }));
    for (const s of ['/JavaScript', '/J#61vaScript', '/Launch', '/EmbeddedFile', '/Names']) { expect(await strip(page({ 6: two(s) }))).toEqual(REFUSED); expect(await strip(page({ 6: image(jpeg(s), '/Filter /DCTDecode') }))).toEqual(REFUSED); }
  });

  it('STORY-006 AC8 a wrong /Length: the output has the right one, and what stood behind the picture is gone', async () => {
    const data = pixels(CHANCE); const behind = '\n30 0 obj\n<< /S /JavaScript /JS (x) >>\nendobj\n';
    for (const length of [3, data.length - 1, data.length + 4, 99999]) {
      const r = await strip(page({ 6: { ...image(data), length, after: behind } }));
      if (r.ok) { expect(str(r.bytes)).not.toMatch(/JavaScript|30 0 obj/); expect((await look(r.bytes)).hasJSActions).toBe(false); } else expect(['verification_failed', 'unreadable']).toContain(r.reason);
    }
    const out = await accepted(page({ 6: { ...image(data), after: behind } })); expect(str(out)).toContain(`/Length ${data.length}`); expect(str(out)).not.toMatch(/JavaScript|30 0 obj/);
  });
  it('STORY-006 AC9 a picture that holds "endstream" and an object after it: the part behind it is searched as objects are, and the data as unknown', async () => {
    await accepted(page({ 6: image(pixels(`endstream ${CHANCE}`.slice(10))) }));
    for (const s of ['/JS endstream', 'endstream /AA 1', 'endstream endobj 9 0 obj<</AA 1>>']) for (const im of [image(pixels(s)), image(enc(s), '/Filter /CCITTFaxDecode')]) expect(await strip(page({ 6: im }))).toEqual(REFUSED);
  });
  it('STORY-006 AC8 and AC9 names written with #xx: found as keys and in content, harmless in pixels', async () => {
    await accepted(page({ 6: image(pixels('/J#53 /#41A')) }));
    const out = await accepted(page({ 6: { ...image(pixels('/J#53')), dict: `${image(pixels('x')).dict} /#41A << /S /J#61vaScript /J#53 (x) >>` } })); expect(str(out)).not.toMatch(/#41A|J#61va/);
    for (const name of ['/#41A', '/J#53', '/Java#53cript']) expect(await strip(page({ 6: image(pixels(CHANCE)) }, { content: enc(`/Span << ${name} 1 >> BDC BT /F1 12 Tf 20 250 Td (${TEXT}) Tj ET EMC`) }))).toEqual(REFUSED);
  });
  it('STORY-006 AC8 and AC9 object streams: one in the source is read and not carried over; a stream that says it is one is refused in an output', async () => {
    const im = image(pixels(CHANCE)); const inside = '20 0 21 19 << /S /GoTo /D 1 >> << /S /JavaScript /JS (x) >>';
    const out = await accepted(page({ 6: im, 12: { dict: '/Type /ObjStm /N 2 /First 11 /Filter /FlateDecode', data: deflateSync(enc(inside)) } })); expect(str(out)).not.toContain('ObjStm');
    for (const type of ['/ObjStm', '/Obj#53tm', '/XRef']) { const plain = image(pixels('x')); expect(await strip(page({ 6: { ...plain, dict: plain.dict.replace('/XObject', type) } }))).toEqual(REFUSED); }
  });
  it('STORY-006 AC8 an incremental update that adds an action, and a file that is also something else: the output is one clean file', async () => {
    const base = page({ 6: image(pixels(CHANCE)) }); const at = base.length; const prev = /startxref\n(\d+)/.exec(str(base))![1];
    const update = enc(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R /OpenAction << /S /JavaScript /JS (x) >> >>\nendobj\nxref\n1 1\n${String(at).padStart(10, '0')} 00000 n \ntrailer\n<< /Size 7 /Root 1 0 R /Prev ${prev} >>\nstartxref\n${at + 85}\n%%EOF\n`);
    for (const [name, b] of [['update', cat(base, update)], ['html before', cat(enc('<script>x</script>\n'), base)], ['zip after', cat(base, enc('PK\x03\x04 /JavaScript'))]] as const) {
      const out = str(await accepted(b)); expect(out.startsWith('%PDF-'), name).toBe(true); expect(out).not.toMatch(/JavaScript|<script>|PK|OpenAction/); expect(out.match(/%%EOF/g)).toHaveLength(1);
    }
  });
  it('STORY-006 AC9 a string that looks like the start of a stream does not turn the objects behind it into data', async () => {
    const r = (s: string) => page({ 6: image(pixels(CHANCE)), 5: `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Made (${s}) >>` });
    await accepted(r('a/JS')); expect(await strip(r('stream\n'))).toEqual(REFUSED);
  });

  it('STORY-006 AC8 no reader finds an action in an accepted file, also when its table is broken and the reader must search the bytes', async () => {
    const out = await accepted(page({ 1: '<< /Type /Catalog /Pages 2 0 R /OpenAction 20 0 R /AA << /WC 20 0 R >> /Names << /JavaScript << /Names [(a) 20 0 R] >> >> >>', 6: image(pixels(CHANCE)), 20: '<< /S /JavaScript /JS (x) >>' }));
    const broken = enc(str(out).replace(/startxref\n\d+/, 'startxref\n9999999')); expect(str(broken)).not.toBe(str(out));
    for (const b of [out, broken]) expect(await look(b)).toEqual({ pageCount: 1, pageTexts: [TEXT], hasJSActions: false, attachments: 0, open: null });
    // every `n g obj` in the bytes is an object that the table names
    const d = await PDFDocument.load(out, { updateMetadata: false }); expect(str(out).match(/\d+\s+\d+\s+obj/g)).toHaveLength(d.context.enumerateIndirectObjects().length);
    expect(d.catalog.get(PDFName.of('AA'))).toBeUndefined();
  });
});

describe('STORY-006 AC8 and AC9 pictures inside the content, two cases of the second review', () => {
  const comment = (s: string) => { const j = jpeg('\x01\x02'); const c = enc(s); return cat(j.subarray(0, 2), Uint8Array.of(0xff, 0xfe, 0, c.length + 2), c, j.subarray(2)); };
  const EXIF = 'Exif\0\0MM\0*PLACE'; const withExif = () => { const b = comment(EXIF); b[3] = 0xe1; return b; };
  /** LZW with codes of 9 bits only and a clear code often enough: enough for short data. */
  const lzw = (b: Uint8Array) => { let bits = ''; b.forEach((v, i) => { if (i % 100 === 0) bits += (256).toString(2).padStart(9, '0'); bits += v.toString(2).padStart(9, '0'); }); bits += (257).toString(2).padStart(9, '0'); return Uint8Array.from(bits.match(/.{1,8}/g)!, (x) => parseInt(x.padEnd(8, '0'), 2)); };
  const inline = (head: string, data: Uint8Array) => page({}, { content: cat(enc(`BT /F1 12 Tf 20 250 Td (${TEXT}) Tj ET q 99 0 0 99 0 0 cm\nBI /W ${W} /H ${H} /BPC 8 /CS /G ${head}`), data, enc('\nEI Q')) });
  it.each([['#xx in the names', '/#46 [/L#5AW /D#43T] ID '], ['a remark after the key', '/F % a remark\n[/LZW /DCT] ID '], ['a long way to the end of the list', `/F [/LZW ${' '.repeat(300)}/DCT] ID `], ['a long way to ID', `/F [/LZW /DCT] /X (${'x'.repeat(1100)}) ID `]])('STORY-006 AC8 an LZW photo with details and %s: refused; without details accepted', async (_n, head) => {
    expect((await unpack(['LZWDecode'], [], lzw(withExif()), () => {}, async () => {}))!.bytes).toEqual(withExif());
    expect(await strip(inline(head, lzw(withExif())))).toEqual(REFUSED); await accepted(inline(head, lzw(jpeg('\x01\x02'))));
  });
  it.each([['CR LF', '\r\n'], ['two blanks', '  '], ['blank and LF', ' \n']])('STORY-006 AC8 and AC9 a Flate photo with %s after ID: accepted when it is clean, cleaned when it has details', async (_n, gap) => {
    const clean = inline(`/F [/Fl /DCT] ID${gap}`, deflateSync(jpeg('\x01\x02'))); await accepted(clean);
    const out = await accepted(inline(`/F [/Fl /DCT] ID${gap}`, deflateSync(withExif()))); const content = Buffer.from((await stored(out)).find((s) => s.includes('BI /W'))!, 'latin1'); const at = content.indexOf(`ID${gap}`) + 2 + gap.length;
    expect((await unpack(['FlateDecode'], [], content.subarray(at, content.lastIndexOf('\nEI')), () => {}, async () => {}))!.bytes).toEqual(jpeg('\x01\x02'));
  });
  it('STORY-006 AC9 a page whose photos are in ASCII85 twice counts once against the inflate budget', async () => {
    const content = cat(enc(`BT /F1 12 Tf 20 250 Td (${TEXT}) Tj ET q 99 0 0 99 0 0 cm\nBI /W ${W} /H ${H} /BPC 8 /CS /G /F [/A85 /DCT] ID\n`), a85(jpeg('\x01\x02'.repeat(4000))), enc('\nEI Q'));
    const pdf = page({}, { content: a85(deflateSync(content, { level: 0 })), contentDict: '/Filter [/ASCII85Decode /FlateDecode]' });
    expect(await stripActiveContent(pdf, { inspect, limits: { maxInflatedBytes: content.length + 500 } })).toMatchObject({ ok: true });
    expect(await stripActiveContent(pdf, { inspect, limits: { maxInflatedBytes: content.length - 1 } })).toEqual({ ok: false, reason: 'too_large' });
  });
});
