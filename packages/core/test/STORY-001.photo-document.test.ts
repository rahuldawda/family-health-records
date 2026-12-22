// STORY-001 AC3 (S5-A7): "Given a user picks 3 photos in one selection and chooses 'one document', when they save, then one document with 3 pages in the picked order is created."
// Module under test: packages/core/src/extraction/photo-document.ts, exported from @fhr/core
//   assemblePhotos(photos, ports) -> Promise<{ ok: true, file: { type: 'application/pdf', size: number, read(): Promise<Uint8Array> }, pageCount: number, pickedBytes: number } | { ok: false, code }>
//     photos: { type: string, size: number, read(): Promise<Uint8Array> }[] in the order the person picked them (and arranged them on "Your pages")
//     ports: { limits: { maxUploadBytes: number | null, maxPages: number }, cleanImage(bytes, mime) -> { ok: true, bytes } | { ok: false }, buildPdf(images: { bytes, mime }[]) -> { ok: true, bytes } | { ok: false } }
//   Each photo is checked (JPEG, PNG or WebP only), cleaned of EXIF, XMP and GPS (cleanImage), and only the CLEANED bytes reach buildPdf, in the picked order, one page per photo; the result is ONE file, a PDF of that many pages,
//   which the upload job then takes like any picked file (so it is stripped, hashed and stored as one document, with page_count = the photos). pickedBytes is the sum of the photos' own sizes (the "before" of the sizes line).
//   Refusals (nothing is built): no photo ('empty'), a file that is not a JPEG, PNG or WebP ('unsupported_type', a PDF among the photos included), any photo or the total over the cap ('too_large', checked from `size` before any photo is read),
//   more photos than maxPages ('too_many_pages'), a photo that cannot be cleaned or read, or a PDF that cannot be built ('unreadable'). A port that throws is 'unreadable', never an exception. Nothing is printed, no code carries a value.
// Contract: docs/testing/s5/S5-A7.md. Synthetic bytes only.
import { describe, expect, it, vi } from 'vitest';
import { assemblePhotos } from '../src/extraction/photo-document.ts';

const jpg = (tag: string) => Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, ...new TextEncoder().encode(`EXIF-GPS-${tag}`), 0xff, 0xd9]);
const clean = (b: Uint8Array) => Uint8Array.from([0xff, 0xd8, 0xff, 0xdb, ...b.slice(-6)]);
const photo = (tag: string, type = 'image/jpeg', size?: number) => ({ type, size: size ?? jpg(tag).length, read: vi.fn(async () => jpg(tag)) });
function ports(o: { cap?: number | null; maxPages?: number; clean?: boolean; build?: unknown } = {}) {
  const built: { bytes: Uint8Array; mime: string }[][] = [];
  const p = {
    limits: { maxUploadBytes: o.cap === undefined ? 10_000 : o.cap, maxPages: o.maxPages ?? 200 },
    cleanImage: vi.fn(async (b: Uint8Array) => (o.clean === false ? { ok: false as const } : { ok: true as const, bytes: clean(b) })),
    buildPdf: vi.fn(async (images: { bytes: Uint8Array; mime: string }[]) => { built.push(images); return (o.build as never) ?? { ok: true as const, bytes: new TextEncoder().encode(`%PDF-1.7 pages=${images.length}`) }; }),
  };
  return { p, built };
}
const asm = (photos: unknown[], pp: ReturnType<typeof ports>) => assemblePhotos(photos as never, pp.p as never);

describe('STORY-001 AC3 three photos, one document, in the picked order', () => {
  it('STORY-001 AC3 three photos give ONE file of 3 pages: a PDF, with the sum of the picked sizes as the "before"', async () => {
    const ph = [photo('one'), photo('two'), photo('three')]; const pp = ports(); const r = await asm(ph, pp);
    expect(r).toMatchObject({ ok: true, pageCount: 3, pickedBytes: ph.reduce((n, x) => n + x.size, 0) }); if (!r.ok) return;
    expect(r.file.type).toBe('application/pdf'); expect(new TextDecoder().decode(await r.file.read())).toBe('%PDF-1.7 pages=3'); expect(r.file.size).toBe((await r.file.read()).length); expect(pp.p.buildPdf).toHaveBeenCalledTimes(1);
  });
  it('STORY-001 AC3 the pages are in the picked order, and that order is the order the person arranged, not the order of the files', async () => {
    const pp = ports(); await asm([photo('cc'), photo('aa'), photo('bb')], pp);
    expect(pp.built[0]!.map((i) => Array.from(i.bytes))).toEqual(['cc', 'aa', 'bb'].map((t) => Array.from(clean(jpg(t))))); expect(pp.built[0]!.length).toBe(3);
  });
  it('STORY-001 AC3 only CLEANED bytes reach the PDF: no EXIF or GPS marker of a photo is in any page, and each photo was cleaned once', async () => {
    const pp = ports(); await asm([photo('one'), photo('two'), photo('three')], pp);
    expect(pp.p.cleanImage).toHaveBeenCalledTimes(3); for (const img of pp.built[0]!) expect(new TextDecoder('latin1').decode(img.bytes)).not.toMatch(/EXIF-GPS/); expect(pp.built[0]!.map((i) => i.mime)).toEqual(['image/jpeg', 'image/jpeg', 'image/jpeg']);
  });
  it('STORY-001 AC3 PNG and WebP photos are taken, and each keeps its own type for the page', async () => {
    const pp = ports(); await asm([photo('a', 'image/png'), photo('b', 'image/webp'), photo('c')], pp); expect(pp.built[0]!.map((i) => i.mime)).toEqual(['image/png', 'image/webp', 'image/jpeg']);
  });
  it('STORY-001 AC3 one photo is a one-page document', async () => { expect(await asm([photo('solo')], ports())).toMatchObject({ ok: true, pageCount: 1 }); });
});

describe('STORY-001 AC3 what is refused, and nothing is built', () => {
  it('STORY-001 AC3 no photo is "empty"', async () => { const pp = ports(); expect(await asm([], pp)).toEqual({ ok: false, code: 'empty' }); expect(pp.p.buildPdf).not.toHaveBeenCalled(); });
  it.each(['application/pdf', 'application/zip', 'image/gif', 'image/heic', ''])('STORY-001 AC3 a file of type %j among the photos is unsupported_type, before any photo is read', async (type) => {
    const a = photo('one'); const bad = photo('x', type); const pp = ports(); expect(await asm([a, bad], pp)).toEqual({ ok: false, code: 'unsupported_type' });
    expect(a.read).not.toHaveBeenCalled(); expect(bad.read).not.toHaveBeenCalled(); expect(pp.p.buildPdf).not.toHaveBeenCalled();
  });
  it('STORY-001 AC3 a photo over the cap, or all of them together over it, is too_large from the sizes, with no photo read', async () => {
    const one = photo('big', 'image/jpeg', 10_001); const ok = [photo('a', 'image/jpeg', 6_000), photo('b', 'image/jpeg', 6_000)];
    for (const set of [[one], ok]) { const pp = ports(); expect(await asm(set, pp)).toEqual({ ok: false, code: 'too_large' }); for (const x of set) expect(x.read).not.toHaveBeenCalled(); expect(pp.p.buildPdf).not.toHaveBeenCalled(); }
    expect(await asm([photo('a', 'image/jpeg', 5_000), photo('b', 'image/jpeg', 5_000)], ports())).toMatchObject({ ok: true });
  });
  it('STORY-001 AC3 with no cap known the client does not invent one', async () => { expect(await asm([photo('a', 'image/jpeg', 99_999_999)], ports({ cap: null }))).toMatchObject({ ok: true }); });
  it('STORY-001 AC3 more photos than the page limit is too_many_pages: exactly the limit passes', async () => {
    const make = (n: number) => Array.from({ length: n }, (_, i) => photo(`p${i}`, 'image/jpeg', 10)); const pp = ports({ maxPages: 5, cap: null });
    expect(await asm(make(6), pp)).toEqual({ ok: false, code: 'too_many_pages' }); expect(await asm(make(5), ports({ maxPages: 5, cap: null }))).toMatchObject({ ok: true, pageCount: 5 });
  });
  it.each([['a photo that cannot be cleaned', { clean: false }], ['a PDF that cannot be built', { build: { ok: false } }]])('STORY-001 AC3 %s is unreadable and no file is made', async (_n, o) => {
    expect(await asm([photo('a'), photo('b')], ports(o as never))).toEqual({ ok: false, code: 'unreadable' });
  });
  it('STORY-001 AC3 a photo that cannot be read, or a port that throws, is unreadable, never an exception and never the text of the error', async () => {
    const broken = { type: 'image/jpeg', size: 10, read: vi.fn(async () => { throw new Error('Asha Synthetic report.jpg'); }) };
    const r1 = await asm([broken], ports()); expect(r1).toEqual({ ok: false, code: 'unreadable' });
    const pp = ports(); pp.p.buildPdf.mockRejectedValueOnce(new Error('Asha Synthetic report.jpg')); const r2 = await asm([photo('a')], pp); expect(r2).toEqual({ ok: false, code: 'unreadable' }); expect(JSON.stringify([r1, r2])).not.toMatch(/Asha|report\.jpg/);
  });
  it('STORY-001 AC3 nothing is printed on any path', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    await asm([photo('a')], ports()); await asm([], ports()); await asm([photo('a')], ports({ clean: false }));
    for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
});
