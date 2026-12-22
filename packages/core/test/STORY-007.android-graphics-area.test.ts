// STORY-007 (page removal) on the phone, S5-A7: the share of a page covered by drawn shapes, measured in plain JS (packages/core/src/pdf/graphics.ts), must be the number the web gets from the PDF.js operator list
// (the stand-in in test/golden/removal-harness.ts is the same code as apps/web/src/engines/inspector.worker.ts). Every case here is a synthetic PDF built in the test, measured by both, and compared.
// TOLERANCE: 1e-9 absolute. The two work on the same Float32 boxes with the same operations in the same order, so they are expected to be identical to the last bit; the bound only allows for a different
// order of summing doubles. Synthetic fixtures only, nothing of a real document.
import { zlibSync } from 'fflate';
import { PDFDocument, PDFName, PDFNumber, PDFRef } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { graphicsAreaFractions } from '../src/pdf/graphics.ts';
import { pagesOf } from './golden/removal-harness.ts';

const TOL = 1e-9;
const enc = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0));
interface PageSpec { content: string | Uint8Array | (string | Uint8Array)[]; size?: [number, number]; rotate?: number; crop?: number[]; unit?: number; flate?: boolean; xobjects?: Record<string, PDFRef>; filter?: string }
/** A document of the given pages; `forms` makes a Form XObject from content (and optional resources) and gives its reference. */
async function build(make: (doc: PDFDocument, form: (content: string | Uint8Array, opts?: { xobjects?: Record<string, PDFRef>; noResources?: boolean }) => PDFRef) => PageSpec[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const ctx = doc.context;
  const form = (content: string | Uint8Array, opts: { xobjects?: Record<string, PDFRef>; noResources?: boolean } = {}): PDFRef => {
    const bytes = typeof content === 'string' ? enc(content) : content;
    const d: Record<string, unknown> = { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 1000, 1000] };
    if (!opts.noResources) d.Resources = ctx.obj({ XObject: opts.xobjects ?? {} });
    return ctx.register(ctx.stream(bytes, d as never));
  };
  for (const spec of make(doc, form)) {
    const page = doc.addPage(spec.size ?? [600, 800]);
    const parts = Array.isArray(spec.content) ? spec.content : [spec.content];
    const refs = parts.map((p) => {
      const raw = typeof p === 'string' ? enc(p) : p;
      if (spec.filter) return ctx.register(ctx.stream(raw, { Filter: spec.filter }));
      return ctx.register(spec.flate ? ctx.stream(zlibSync(raw), { Filter: 'FlateDecode' }) : ctx.stream(raw));
    });
    page.node.set(PDFName.of('Contents'), refs.length === 1 ? refs[0]! : ctx.obj(refs));
    page.node.set(PDFName.of('Resources'), ctx.obj({ XObject: spec.xobjects ?? {} }));
    if (spec.rotate !== undefined) page.node.set(PDFName.of('Rotate'), PDFNumber.of(spec.rotate));
    if (spec.crop) page.node.set(PDFName.of('CropBox'), ctx.obj(spec.crop));
    if (spec.unit !== undefined) page.node.set(PDFName.of('UserUnit'), PDFNumber.of(spec.unit));
  }
  return doc.save({ useObjectStreams: false });
}
async function both(bytes: Uint8Array): Promise<{ js: (number | null)[]; web: number[] }> {
  const r = await graphicsAreaFractions(bytes);
  if (!r.ok) throw new Error(`graphics refused: ${r.reason}`);
  return { js: r.fractions, web: (await pagesOf(bytes)).map((p) => p.graphicsAreaFraction) };
}
const same = async (bytes: Uint8Array): Promise<number[]> => {
  const { js, web } = await both(bytes);
  expect(js.length).toBe(web.length);
  js.forEach((v, i) => { expect(v, `page ${i + 1} measured`).not.toBeNull(); expect(Math.abs(v! - web[i]!), `page ${i + 1}: js ${v} web ${web[i]}`).toBeLessThanOrEqual(TOL); });
  return web;
};

describe('STORY-007 the phone measures the same drawn area as the web (PDF.js operator list)', () => {
  it('STORY-007 rectangles: the 20 by 20 rule is inclusive, one short side is not counted, the area is divided by the page', async () => {
    const w = await same(await build(() => [
      { content: '0 0 20 20 re f' },
      { content: '0 0 19.99 400 re f 10 10 400 19.99 re f' },
      { content: '10 10 100 50 re S 200 200 100 100 re B' },
      { content: '0 0 600 800 re f' },
      { content: '0 0 700 900 re f' }, // wider than the page: capped at 1
    ]));
    expect(w[0]).toBeCloseTo(400 / 480000, 12);
    expect(w[1]).toBe(0);
    expect(w[3]).toBe(1);
    expect(w[4]).toBe(1);
  });

  it('STORY-007 lines and curves: a curve is bounded by its true extremes, not its control points (c, v, y), and negative sizes count', async () => {
    const w = await same(await build(() => [
      { content: '100 100 m 150 100 l 150 150 l h f' },
      { content: '100 100 m 100 400 400 400 400 100 c S' }, // an arch: its top is below the control points
      { content: '100 100 m 300 400 400 100 v S 100 500 m 100 700 300 600 y f' },
      { content: '300 300 -100 -100 re f 200 200 m 200 260 l 260 260 l f' },
      { content: '10 10 m 500 10 l S 10 10 m 10 700 l S' }, // two long hairlines: no box of 20 by 20
    ]));
    expect(w[1]).toBeGreaterThan(0);
    expect(w[4]).toBe(0);
  });

  it('STORY-007 which operators end a path: f F f* B B* b b* s S n (a clip path ended by n counts), W alone does not, an open path at the end is not painted', async () => {
    await same(await build(() => [
      { content: '0 0 100 100 re f 0 0 100 100 re F 0 0 100 100 re f* 0 0 100 100 re B 0 0 100 100 re B* 0 0 100 100 re b 0 0 100 100 re b* 0 0 100 100 re s 0 0 100 100 re S' },
      { content: '0 0 600 800 re W n' },
      { content: '0 0 600 800 re W* n 10 10 50 50 re W f' },
      { content: '0 0 300 300 re' }, // never painted
      { content: '0 0 300 300 re W' }, // never ended
    ]));
  });

  it('STORY-007 the odd paths of PDF.js are repeated: a close with no path, s b b* with no path and a path of one point', async () => {
    await same(await build(() => [{ content: 'h S' }, { content: 's' }, { content: 'b' }, { content: 'b*' }, { content: '5 5 m S' }, { content: 'h S 0 0 40 40 re f' }, { content: '1 2 m 3 4 5 6 7 8 c' }]));
  });

  it('STORY-007 the matrix is not applied: shapes under cm, q and Q are boxed in their own space (as the web does), also the shape the web folds into one stroke', async () => {
    await same(await build(() => [
      { content: 'q 2 0 0 2 0 0 cm 0 0 50 50 re f Q' },
      { content: 'q 1 0 0 1 100 100 cm 0 0 80 80 re S Q 0 0 30 30 re f' },
      { content: 'q 0 1 -1 0 0 0 cm 10 10 200 30 re S Q q 0.5 0 0 0.5 0 0 cm 0 0 300 300 re f Q' },
    ]));
  });

  it('STORY-007 Form XObjects are read where they are drawn: twice drawn counts twice, nested forms, a form with no Resources uses the page\'s, a form that draws itself ends', async () => {
    await same(await build((doc, form) => {
      const a = form('0 0 100 100 re f');
      const inner = form('0 0 200 200 re f');
      const outer = form('0 0 50 50 re f /In Do', { xobjects: { In: inner } });
      const bare = form('/A Do 0 0 30 30 re f', { noResources: true });
      const pages: PageSpec[] = [
        { content: '/A Do /A Do', xobjects: { A: a } },
        { content: '/Out Do', xobjects: { Out: outer } },
        { content: '/Bare Do', xobjects: { Bare: bare, A: a } },
        { content: '/Missing Do /A Do', xobjects: { A: a } },
      ];
      return pages;
    }));
    // a form whose resources name itself
    const doc = await PDFDocument.create({ updateMetadata: false }); const ctx = doc.context;
    const ref = ctx.nextRef();
    ctx.assign(ref, ctx.stream(enc('0 0 90 90 re f /Me Do'), { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 600, 800], Resources: ctx.obj({ XObject: { Me: ref } }) }));
    const p = doc.addPage([600, 800]);
    p.node.set(PDFName.of('Contents'), ctx.register(ctx.stream(enc('/Me Do'))));
    p.node.set(PDFName.of('Resources'), ctx.obj({ XObject: { Me: ref } }));
    const bytes = await doc.save({ useObjectStreams: false });
    const r = await graphicsAreaFractions(bytes);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.fractions[0]).toBeCloseTo(8100 / 480000, 12); // drawn once, then the loop is cut
  });

  it('STORY-007 Flate content, a content array split between streams and operators glued to numbers are read like PDF.js reads them', async () => {
    await same(await build(() => [
      { content: '0 0 200 200 re f 300 300 100 100 re f', flate: true },
      { content: ['0 0 200', '200 re f 10 10 50 50 re', 'f'] },
      { content: '0 0 200 200re f 0 0 100 100 re\nf' },
      { content: '1 0 0 RG 0 0 .5e1 100 re f +3 +3 -.5 30 re f --5 5 100 100 re f' },
    ]));
  });

  it('STORY-007 text, strings, comments, hex strings, names and marked content do not confuse the reader (a string that holds an operator is not an operator)', async () => {
    await same(await build(() => [
      { content: 'BT /F1 12 Tf (0 0 400 400 re f) Tj [(re f) -20 (h) ] TJ <30302034 30302072 65206620> Tj ET 0 0 100 100 re f' },
      { content: '% 0 0 500 500 re f\n0 0 100 100 re f\r% another 0 0 500 500 re f\r\n' },
      { content: '/OC /Name#20With#20Space BDC 0 0 100 100 re f EMC /Span << /MCID 0 /Q (>>) >> BDC 0 0 120 120 re f EMC' },
      { content: '(a \\( paren) Tj (nested (parens) here) Tj 0 0 60 60 re f' },
      { content: '/GS1 gs 1 0 0 rg 0.5 g 1 w [3 2] 0 d 0 0 100 100 re B' },
    ]));
  });

  it('STORY-007 an inline image is skipped whole, even when its data holds the letters EI and operator text', async () => {
    const data = Uint8Array.from([0x00, 0xff, 0x20, 0x45, 0x49, 0x20, 0x80, 0x81, 0x30, 0x20, 0x30, 0x20, 0x35, 0x30, 0x20, 0x35, 0x30, 0x20, 0x72, 0x65, 0x20, 0x66, 0x20]);
    const content = Uint8Array.from([...enc('q 100 0 0 100 0 0 cm BI /W 3 /H 3 /CS /G /BPC 8 ID '), ...data, ...enc('\nEI Q 0 0 150 150 re f 0 0 10 10 re f')]);
    await same(await build(() => [{ content }]));
  });

  it('STORY-007 the page: a crop box inside the media box, the user unit, a quarter turn, an odd size', async () => {
    const w = await same(await build(() => [
      { content: '0 0 100 100 re f', crop: [0, 0, 300, 400] },
      { content: '0 0 100 100 re f', crop: [100, 100, 1000, 1000] },
      { content: '0 0 100 100 re f', crop: [700, 900, 800, 1000] }, // does not overlap the page: the media box is used
      { content: '0 0 100 100 re f', unit: 2 },
      { content: '0 0 100 100 re f', rotate: 90, size: [300, 700] },
      { content: '0 0 100 100 re f', rotate: 450, size: [300, 700] },
      { content: '0 0 100 100 re f', rotate: 45, size: [300, 700] },
      { content: '0 0 100 100 re f', size: [841.89, 1190.55] },
    ]));
    expect(w[0]).toBeCloseTo(10000 / (300 * 400), 12);
  });

  it('STORY-007 a page with no content or no resources has no drawn area (zero, not unknown)', async () => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    doc.addPage([600, 800]);
    const bytes = await doc.save({ useObjectStreams: false });
    const r = await graphicsAreaFractions(bytes);
    expect(r).toEqual({ ok: true, fractions: [0] });
    expect((await pagesOf(bytes))[0]!.graphicsAreaFraction).toBe(0);
  });

  it('STORY-007 a page whose content is in a filter that is not read is not measured (null, never a guess), and the others still are', async () => {
    const bytes = await build(() => [{ content: '0 0 100 100 re f', filter: 'ASCIIHexDecode' }, { content: '0 0 100 100 re f' }]);
    const r = await graphicsAreaFractions(bytes);
    expect(r.ok && r.fractions[0]).toBeNull();
    expect(r.ok && r.fractions[1]).toBeCloseTo(10000 / 480000, 12);
  });

  it('STORY-007 a file that is not a PDF is refused with a code, and nothing is thrown', async () => {
    expect(await graphicsAreaFractions(enc('not a pdf'))).toEqual({ ok: false, reason: 'unreadable' });
    expect(await graphicsAreaFractions(new Uint8Array(0))).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('STORY-007 nothing of the file is in a result or a refusal (numbers and a code only)', async () => {
    const bytes = await build(() => [{ content: '(SECRET-MARKER) Tj 0 0 100 100 re f' }]);
    const r = await graphicsAreaFractions(bytes);
    expect(JSON.stringify(r)).not.toContain('SECRET');
    expect(Object.keys(r).sort()).toEqual(['fractions', 'ok']);
  });
});
