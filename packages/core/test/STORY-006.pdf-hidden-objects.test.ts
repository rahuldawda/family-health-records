// STORY-006 AC8 and AC9 (ADR-010 step 6c): what the PDF library copies without reading it, brackets that start no string, and searches that must not hang the app on a made-up file.
// Modules under test: packages/core/src/pdf/strip.ts, names.ts, inline-pictures.ts, filters.ts.
// Every attack stands next to its harmless twin. Synthetic data only; the PDFs are built from plain strings.
import { deflateSync } from 'node:zlib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { unpack } from '../src/pdf/filters.ts';
import { activeInContent, activeInData, activeInObjects } from '../src/pdf/names.ts';
import { stripActiveContent } from '../src/pdf/strip.ts';

const enc = (s: string) => Uint8Array.from(Buffer.from(s, 'latin1'));
const cat = (...p: Uint8Array[]) => Uint8Array.from(Buffer.concat(p));
async function inspect(bytes: Uint8Array) {
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), enableXfa: false, useSystemFonts: false, verbosity: 0 });
  try {
    const doc = await task.promise; const pageTexts: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) pageTexts.push((await (await doc.getPage(p)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ').trim());
    return { pageCount: doc.numPages, pageTexts, hasJSActions: await doc.hasJSActions(), attachments: Object.keys((await doc.getAttachments()) ?? {}).length };
  } finally { await task.destroy(); }
}
const strip = (b: Uint8Array) => stripActiveContent(b, { inspect });
const accepted = async (b: Uint8Array) => { const r = await strip(b); if (!r.ok) throw new Error(`refused: ${r.reason}`); return r.bytes; };
const REFUSED = { ok: false, reason: 'verification_failed' };

type Obj = string | { dict: string; data: Uint8Array };
function file(objects: Record<number, Obj>): Uint8Array {
  const parts: Uint8Array[] = [enc('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')]; const at: Record<number, number> = {}; let pos = parts[0]!.length; const nums = Object.keys(objects).map(Number);
  for (const n of nums) {
    const o = objects[n]!; at[n] = pos; const b = typeof o === 'string' ? enc(`${n} 0 obj\n${o}\nendobj\n`) : cat(enc(`${n} 0 obj\n<< ${o.dict} /Length ${o.data.length} >>\nstream\n`), o.data, enc('\nendstream\nendobj\n'));
    parts.push(b); pos += b.length;
  }
  const size = Math.max(...nums) + 1; let xref = `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let i = 1; i < size; i++) xref += at[i] === undefined ? '0000000000 65535 f \n' : `${String(at[i]).padStart(10, '0')} 00000 n \n`;
  return cat(...parts, enc(`${xref}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`));
}
const TEXT = 'Hemoglobin 13.2 g/dL';
const page = (more: Record<number, Obj> = {}, o: { resources?: string; font?: string; content?: Uint8Array; contentDict?: string } = {}) => file({
  1: '<< /Type /Catalog /Pages 2 0 R >>', 2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  3: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 5 0 R ${o.font ?? ''} >> ${more[6] ? '/XObject << /Im 6 0 R >>' : ''} ${o.resources ?? ''} >> /Contents 4 0 R >>`,
  4: { dict: o.contentDict ?? '', data: o.content ?? enc(`BT /F1 12 Tf 20 250 Td (${TEXT}) Tj ET${more[6] ? ' q 99 0 0 99 20 20 cm /Im Do Q' : ''}`) },
  5: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', ...more,
});
const drawing = (s: string) => enc(`BT /F1 12 Tf 20 250 Td (${TEXT}) Tj ET ${s}`);
const AA = '/AA << /O << /S /JavaScript /JS 1 >> >>';
const grey = (data: Uint8Array, width: number): Obj => ({ dict: `/Type /XObject /Subtype /Image /Width ${width} /Height ${data.length / width} /ColorSpace /DeviceGray /BitsPerComponent 8`, data });

describe('STORY-006 AC8 an object that the library cannot read, and copies as it is', () => {
  const held = (body: string, o: { font?: string; content?: Uint8Array } = {}) => page({ 9: body }, { resources: '/Properties << /P 9 0 R >>', ...o });
  const catalog = (n: number) => `${n} 0 obj\n<< /Type /Catalog /Pages ${n - 1} 0 R /X <(> /OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >> /Names << /JavaScript << /Names [(a) << /S /JavaScript /JS (x) >>] >> /EmbeddedFiles << /Names [(f) << /Type /Filespec /F (f.exe) >>] >> >> /Y <)> >>`;
  it('STORY-006 AC8 the twin of the attacks, an object that can be read: accepted', async () => { expect((await inspect(await accepted(held('<< /X <28> /ActualText (LV/EF) /Y <29> >>')))).pageTexts).toEqual([TEXT]); });
  it.each([1, 2, 3])('STORY-006 AC8 a second catalog (number %i) with a script, an open action and an attachment behind a bracket in a hex string: refused, with and without a font that is missing', async (n) => {
    expect(await strip(held(`!!\n${catalog(n)}`))).toEqual(REFUSED);
    expect(await strip(held(`!!\n${catalog(n)}`, { font: '/F2 99 0 R', content: drawing('BT /F2 12 Tf 1 1 Td ( ) Tj ET') }))).toEqual(REFUSED);
  });
  it.each([
    ['the same bytes in a string', `!!\n(${catalog(2).replace(/[()\\]/g, '')})`], ['plain names', `!!\n<< ${AA} >>`], ['a whole dictionary in a string', `!!\n(<< ${AA} >>)`], ['an object without any name', '!!\n2 0 obj << /Type /Catalog /Pages 1 0 R >>'],
    ['a trailer', '!!\ntrailer << /Root 9 0 R >>'], ['a remark that ends at CR', `!!\n% (\r << ${AA} >> % )`], ['a bracket after a remark in a hex string', `!!\n<%(\n> ${AA} <)>`], ['nothing bad at all', '!!'],
  ])('STORY-006 AC8 %s: refused', async (_n, body) => { expect(await strip(held(body))).toEqual(REFUSED); });
  it('STORY-006 AC8 a string that only closes in the output, where other bytes follow it: refused', async () => {
    // in the source nothing after object 9 closes the string, so it cannot be read; in the output the content of the page stands behind it, with one bracket more than it opens
    for (const body of [`(x << ${AA} >>`, '(x']) expect(await strip(held(body, { content: drawing('% )') }))).toEqual(REFUSED);
  });
});

describe('STORY-006 AC8 and AC9 a bracket in a hex string starts no string', () => {
  const held = (s: string) => page({}, { resources: `/Properties << /P << ${s} >> >>` });
  const span = (s: string) => page({}, { content: drawing(`/Span << ${s} >> BDC EMC`) });
  it('STORY-006 AC9 hex strings and words that look like names, in an object and in content: accepted', async () => {
    for (const make of [held, span]) for (const s of ['/X <28> /Y (LV/EF) /Z <29>', '/X <(> /Y (LV/EF \\( /AA) /Z <)>', '/X <> /Y (a/JS (b/JS) c/JS)', '/X <feff0028>/Y<</Z(Receipt/Collection)>>']) await accepted(make(s));
    await accepted(page({}, { content: enc(`BT /F1 12 Tf 20 250 Td <48656d6f> Tj (LV/EF 60%) Tj [<28> 5 (AA/AA) <29>] TJ ET`) }));
  });
  it.each(['<(> /AA 1 /Y <)>', '<%(\n> /AA 1 /Y <)>', '</AA>', '</J#53 >', '<<<(>/AA 1 /Y <)> >>'.slice(2)])('STORY-006 AC8 and AC9 /X %s: the name is found, in an object and in content', async (s) => {
    const pace = async () => {}; const text = `<< /X ${s} >>`;
    expect(await activeInObjects(text, pace)).toBe(true); expect(await activeInContent(enc(text), text, pace)).toBe(true);
    expect(await strip(span(`/X ${s}`))).toEqual(REFUSED);
  });
  it.each(['<7 0 obj(>', '<7 0 obj <</S/GoTo>', '<trailer <</Root 7 0 R>', '<startxref 9>', '<%PDF-1.4>', '(7 0 obj)'])('STORY-006 AC8 /X %s outside the streams: one object, trailer or header more than were written is refused', async (s) => { expect(await strip(held(`/X ${s}`))).toEqual(REFUSED); });
});

describe('STORY-006 AC9 what PDFium takes for a blank or a number', () => {
  const wide = (s: string) => { const b = new Uint8Array(1024).fill(0x21); b.set(enc(s), 9); return page({ 6: grey(b, 64) }); };
  it.each([['0x80', '7\x800\x80obj'], ['0xff', '7\xff0\xffobj'], ['a dot', '7 0. obj'], ['a plus', '7 0+ obj'], ['a minus', '-7 -0- obj']])('STORY-006 AC9 an object in pixels written with %s: refused; the same pixels without a number accepted', async (_n, s) => {
    await accepted(wide(s.replace(/[07]/g, 'x').replace(/[.+-]/g, 'y'))); expect(await strip(wide(s))).toEqual(REFUSED);
  });
});

describe('STORY-006 AC9 a made-up file cannot hang the app', () => {
  const run = (fill: string, n: number, end = 'obj') => fill.repeat(Math.ceil(n / fill.length)).slice(0, n) + end;
  it('STORY-006 AC9 black, white or line ends in front of the letters "obj" in a picture: accepted; with two numbers before them, or with more than 1,024 blanks: refused', async () => {
    const image = (s: string) => { const b = new Uint8Array(65536).fill(0x21); b.set(enc(s), 64); return page({ 6: grey(b, 256) }); };
    for (const blank of ['\0', '\xff', '\n', ' ', '\r\n']) {
      await accepted(image(run(blank, 900))); await accepted(image(`${run(blank, 9000, 'x')}${run(blank, 900)}`));
      expect(await strip(image(`7${run(blank, 900, '0')}${run(blank, 900)}`))).toEqual(REFUSED); expect(await strip(image(run(blank, 1100)))).toEqual(REFUSED); expect(await strip(image(`7${run(blank, 1100, '0 obj')}`))).toEqual(REFUSED);
    }
    for (const s of [`7 ${run('% a remark\n', 880, '0')}${run('%\r', 900)}`, `7 %${'x'.repeat(2000)}\n0 obj`, `7 0 %${'x'.repeat(2000)}\nobj`]) expect(await strip(image(s))).toEqual(REFUSED);
  });
  const TEXTS: [string, (n: number) => string][] = [
    ['line ends, then obj', (n) => run('\n', n)], ['CR, then obj', (n) => run('\r', n)], ['a line end and obj, again and again', (n) => run('\nobj', n)], ['remarks, then obj', (n) => run('%\n', n)], ['remarks and obj', (n) => run('%\nobj', n)],
    ['one long line, then obj', (n) => run('x', n, '\nobj')], ['white pixels, then obj', (n) => run('\xff', n)], ['numbers', (n) => run('7', n)], ['number and obj', (n) => run('7 obj ', n)], ['brackets', (n) => run('a()', n)],
  ];
  /** The best of three, and at least 4 ms, so that small times do not count. */
  const cost = async (work: () => Promise<unknown>) => { let best = Infinity; for (let i = 0; i < 3 && best > 4; i++) { const t = performance.now(); await work(); best = Math.min(best, performance.now() - t); } return Math.max(4, best); };
  it.each(TEXTS)('STORY-006 AC9 the time grows with the size and not with its square: %s', async (_n, make) => {
    const pace = async () => {}; const small = make(32768); const big = make(262144);
    for (const search of [activeInData, activeInObjects]) { const a = await cost(() => search(small, pace)); const b = await cost(() => search(big, pace)); expect(b / a, 'eight times the size: 8 is in line, 64 is the square').toBeLessThan(24); }
  }, 120_000);
  it.each<[string, (pace: () => Promise<void>, n: number) => Promise<unknown>]>([
    ['brackets inside one string', (pace, n) => activeInObjects(`(${'()'.repeat(n / 2)})`, pace)],
    ['slashes', (pace, n) => activeInData(run('/A', n), pace)],
  ])('STORY-006 AC9 control is handed back on the way: %s', async (_n, work) => {
    let calls = 0; await work(async () => { calls++; }, 1048576); expect(calls).toBeGreaterThan(12);
  });
  it('STORY-006 AC9 inline pictures whose heads all run to the end of the content: the search can be stopped at every one', async () => {
    const text = 'BI /A '.repeat(20000); let calls = 0;
    const pace = async () => { if (++calls > 40) throw new Error('stopped'); }; const t = text.slice(0, 6 * 20); await activeInContent(enc(t), t, pace); expect(calls, 'one for each').toBeGreaterThanOrEqual(20);
    await expect(activeInContent(enc(text), text, pace)).rejects.toThrow('stopped');
  });
  it('STORY-006 AC9 an inline picture with an endless list of filters: refused; with a long one accepted', async () => {
    const jpeg = '\xff\xd8\xff\xc0\0\x0b\x08\0\x08\0\x08\x01\x01\x11\0\xff\xda\0\x08\x01\x01\0\0\x3f\0\x01\x02\xff\xd9'; const inline = (n: number) => page({}, { content: drawing(`q 9 0 0 9 0 0 cm BI /W 8 /H 8 /BPC 8 /CS /G /F [${' '.repeat(n)}/DCT] ID ${jpeg}\nEI Q`) });
    await accepted(inline(5000)); expect(await strip(inline(70000))).toEqual(REFUSED);
  });
  it('STORY-006 AC9 ASCII85 that grows (a z is four zeros): the budget is asked piece by piece, before room is made for the rest', async () => {
    const asked: number[] = []; let left = 2_000_000; let pieces = 0; const charge = (n: number) => { asked.push(n); left -= n; if (left < 0) throw new Error('enough'); };
    await expect(unpack(['ASCII85Decode'], [], enc('z'.repeat(4_000_000)), charge, async () => { pieces++; })).rejects.toThrow('enough'); expect(pieces, 'the rest is not even read').toBeLessThan(5);
    expect(Math.max(...asked)).toBeLessThanOrEqual(1048576); expect(asked.reduce((a, b) => a + b, 0)).toBeLessThan(3_100_000);
    const z = page({}, { content: cat(enc('z'.repeat(300_000)), enc('~>')), contentDict: '/Filter /ASCII85Decode' });
    expect(await stripActiveContent(z, { inspect, limits: { maxInflatedBytes: 500_000 } })).toEqual({ ok: false, reason: 'too_large' });
  });
  it('STORY-006 AC9 a packed page with a hex string and words like names is read through every filter', async () => {
    await accepted(page({}, { content: deflateSync(drawing('/Span << /X <28> /Y (LV/EF) >> BDC EMC')), contentDict: '/Filter /FlateDecode' }));
    expect(await strip(page({}, { content: deflateSync(drawing('/Span << /X <(> /AA 1 /Y <)> >> BDC EMC')), contentDict: '/Filter /FlateDecode' }))).toEqual(REFUSED);
  });
});
