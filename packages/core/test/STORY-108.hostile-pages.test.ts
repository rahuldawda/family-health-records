// STORY-108, security review of S5-A12 (H1, M1, M2, M3, L1, L2, L3, L5): ways a picture or an invisible layer could slip past the content reader. Each file is made here (pdf-lib), with three clear
// rows of text, and must never be auto-accepted: what the reader cannot follow is unknown, and unknown is never born-digital and never removed. Synthetic strings only.
import { withIdentity } from './helpers/identity.ts';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync, crc32 } from 'node:zlib';
import { PDFArray, PDFDocument, PDFName, PDFString, StandardFonts, type PDFPage } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { classifyPages, evidenceOf, type RemovalThresholds } from '../src/extraction/classify.ts';
import { planRemoval } from '../src/extraction/removal.ts';
import { paintsPicture, pageSource } from '../src/extraction/text-source.ts';
import { readLayouts } from '../src/extraction/values.ts';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { parseThresholds } from '../src/extraction/route.ts';
import { pageImages, pdfMetadata } from '../src/pdf/graphics.ts';
import { textLayer } from './golden/harness.ts';
import { pageOf } from './helpers/page.ts';

// the auto-accept switch on, so that a case passes on its rule and not because the shipped file has the switch off
const ON = parseThresholds({ ...raw, autoAcceptOn: true });
function png(): Uint8Array {
  const chunk = (type: string, data: Buffer): Buffer => { const body = Buffer.concat([Buffer.from(type, 'latin1'), data]); const out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(1, 0); head.writeUInt32BE(1, 4); head[8] = 8; head[9] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from([0, 255]))), chunk('IEND', Buffer.alloc(0))]);
}
const W = 600; const H = 800;
interface Made { doc: PDFDocument; page: PDFPage; image: string; imageRef: unknown }
const latin = (s: string): Uint8Array => Uint8Array.from(Buffer.from(s, 'latin1'));
/** Three rows of a lipid table, then whatever `add` does to the page. */
async function report(add: (m: Made) => void | Promise<void> = () => {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const embedded = await doc.embedPng(png());
  const page = doc.addPage([W, H]);
  const line = (cells: string[], y: number) => cells.forEach((text, i) => page.drawText(text, { x: [40, 240, 320, 400][i]!, y: H - y, size: 11, font }));
  line(['Test', 'Result', 'Unit', 'Reference Range'], 180);
  [['Total Cholesterol', '182', 'mg/dL', '125 - 200'], ['Triglycerides', '120', 'mg/dL', '40 - 150'], ['HDL Cholesterol', '52', 'mg/dL', '40 - 60']].forEach((r, i) => line(r, 200 + i * 20));
  const image = page.node.newXObject('Im', embedded.ref).decodeText();
  await add({ doc, page, image, imageRef: embedded.ref });
  return doc.save({ useObjectStreams: false });
}
const content = (m: Made, s: string) => m.page.node.addContentStream(m.doc.context.register(m.doc.context.stream(latin(s))));

async function read(bytes: Uint8Array) {
  const path = join(mkdtempSync(join(tmpdir(), 'fhr-hostile-')), 'r.pdf'); writeFileSync(path, bytes);
  const pages = await textLayer({ pdf: path } as never);
  const found = await pageImages(bytes); if (!found.ok) throw new Error(found.reason);
  const layouts = pages.map((p, i) => ({ ...p, images: found.pages[i]?.images, invisibleText: found.pages[i]?.invisibleText }));
  const r = await readLayouts({ pages: withIdentity(layouts), metadata: await pdfMetadata(bytes) }, ON);
  if (!r) throw new Error('unreadable');
  return { sources: r.sources, auto: r.values.filter((v) => v.verification_status === 'auto_accepted').length, count: r.values.length, pictures: found.pages.map(paintsPicture) };
}
const held = async (bytes: Uint8Array) => {
  const r = await read(bytes);
  expect(r.count).toBe(3); expect(r.sources).toEqual(['embedded_ocr']); expect(r.auto).toBe(0);
};

/** Eight strips that cover the page as inline images; `data` is what stands between `ID ` and the following `Q`. */
const strips = (dict: string, data: string, n = 8, h = H / 8) => Array.from({ length: n }, (_, i) => `q ${W} 0 0 ${h} 0 ${H - h * (i + 1)} cm BI /W 4 /H 1 /CS /G /BPC 8 ${dict}ID ${data} Q\n`).join('');
const BINARY = '\x01\x02\x83\x04';

describe('STORY-108 the control', () => {
  it('STORY-108 a plain page is digital and its clear rows are accepted', async () => {
    const r = await read(await report());
    expect(r).toMatchObject({ sources: ['text_layer'], auto: 3, count: 3, pictures: [false] });
  });
});

describe('STORY-108 H1 an inline image with no certain end', () => {
  it.each([
    ['binary data straight into EI', strips('', `${BINARY}EI`)],
    ['ASCII85 data straight into EI', strips('/F /A85 ', '<~!!!!!~>EI')],
    ['ASCIIHex data straight into EI', strips('/F /AHx ', '00ff00ff>EI')],
    ['a thin strip, then a normal full-page image', `${strips('', `${BINARY}EI`, 1, 10)}q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`],
    ['a thin strip, then invisible text', `${strips('', `${BINARY}EI`, 1, 10)}BT 3 Tr ET`],
  ])('STORY-108 %s', async (_n, ops) => {
    await held(await report((m) => content(m, ops.replaceAll('/Im0', `/${m.image}`))));
  });
});

describe('STORY-108 M1 operators and operands the reader does not understand', () => {
  it.each([
    ['an extra operand before Do', `q ${W} 0 0 ${H} 0 0 cm 0 /IM Do Q`],
    ['an extra operand before cm', `q 0 ${W} 0 0 ${H} 0 0 cm /IM Do Q`],
    ['Do glued to Q', `q ${W} 0 0 ${H} 0 0 cm /IM DoQ`],
    ['q glued to a number', `q${W} 0 0 ${H} 0 0 cm /IM Do Q`],
    ['an operator that is not in the list', 'zz'],
    ['Tr with two operands', 'BT 3 3 Tr ET'],
    ['a string that never closes', '(open'],
    ['a name no XObject has', 'q /Nothing Do Q'],
  ])('STORY-108 %s', async (_n, ops) => {
    await held(await report((m) => content(m, ops.replaceAll('/IM', `/${m.image}`))));
  });
});

describe('STORY-108 M2 pictures painted in ways that are not walked', () => {
  it('STORY-108 an ExtGState soft mask with a group', async () => {
    await held(await report((m) => {
      const group = m.doc.context.register(m.doc.context.stream(latin(`q ${W} 0 0 ${H} 0 0 cm /X Do Q`), { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, W, H] }));
      m.page.node.newExtGState('GS', m.doc.context.register(m.doc.context.obj({ Type: 'ExtGState', SMask: { Type: 'Mask', S: 'Luminosity', G: group } })));
    }));
  });
  it('STORY-108 a Type3 font', async () => {
    await held(await report((m) => {
      m.page.node.newFontDictionary('T3', m.doc.context.register(m.doc.context.obj({ Type: 'Font', Subtype: 'Type3', FontBBox: [0, 0, 1, 1], FontMatrix: [1, 0, 0, 1, 0, 0], CharProcs: {}, Encoding: { Differences: [] }, FirstChar: 0, LastChar: 0, Widths: [1] })));
    }));
  });
});

describe('STORY-108 M3 the work is capped, and over the cap the page is unknown', () => {
  it('STORY-108 1,000 thin images are not judged', async () => {
    const thin = Array.from({ length: 1000 }, (_, i) => `q ${W} 0 0 0.1 0 ${i * 0.8} cm /IM Do Q`).join('\n');
    await held(await report((m) => content(m, thin.replaceAll('/IM', `/${m.image}`))));
  });
  it('STORY-108 a small file that draws millions of images through nested forms ends quickly, unknown', async () => {
    const bytes = await report((m) => {
      let child = m.imageRef; let name = 'X';
      for (let depth = 0; depth < 6; depth++) {
        const form = m.doc.context.stream(latin(`/${name} Do\n`.repeat(30)), { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, W, H], Resources: { XObject: { [name]: child } } } as never);
        child = m.doc.context.register(form); name = 'F';
      }
      const top = m.page.node.newXObject('Top', child as never).decodeText();
      content(m, `/${top} Do`);
    });
    const t0 = Date.now();
    const found = await pageImages(bytes);
    expect(Date.now() - t0).toBeLessThan(10_000);
    expect(found).toEqual({ ok: true, pages: [null] });
    await held(bytes);
  }, 30_000);
  it('STORY-108 rows times pictures over the limit holds the page without laying them over', async () => {
    const page = { ...pageOf([]), images: Array.from({ length: 200 }, (_, i) => ({ x: 0, y: i, w: 595, h: 0.1 })) };
    const rows = pageOf(Array.from({ length: 600 }, () => ({ cells: ['Total Cholesterol', '182', 'mg/dL', '125 - 200'] })));
    const t0 = Date.now();
    const r = await readLayouts({ pages: [{ ...rows, images: page.images }] });
    expect(Date.now() - t0).toBeLessThan(5000);
    expect(r!.sources).toEqual(['embedded_ocr']);
  }, 30_000);
});

describe('STORY-108 the Lows', () => {
  it('STORY-108 L1 a page in its own user unit with a picture is unknown', async () => {
    await held(await report((m) => { m.page.node.set(PDFName.of('UserUnit'), m.doc.context.obj(2)); content(m, `q 40 0 0 40 0 0 cm /${m.image} Do Q`); }));
  });
  it('STORY-108 L2 Paper Capture and Konica Minolta name a scanner', () => {
    for (const producer of ['Adobe Acrobat Pro 24 Paper Capture Plug-in', 'KONICA MINOLTA bizhub C250i']) expect(pageSource('digital', { ...pageOf([]), images: [] }, { producer })).toBe('embedded-ocr');
  });
  const xmp = (m: Made, s: string) => m.doc.catalog.set(PDFName.of('Metadata'), m.doc.context.register(m.doc.context.stream(latin(s), { Type: 'Metadata', Subtype: 'XML' })));
  it('STORY-108 L3 a scanner named only in XMP holds the report', async () => {
    await held(await report((m) => xmp(m, '<x:xmpmeta><rdf:Description><pdf:Producer>ExampleScan OCR 1.0</pdf:Producer></rdf:Description></x:xmpmeta>')));
  });
  it('STORY-108 L3 metadata that cannot be read is not taken for "no scanner"', async () => {
    await held(await report((m) => m.doc.catalog.set(PDFName.of('Metadata'), m.doc.context.register(m.doc.context.stream(latin('not zlib'), { Filter: 'DCTDecode' })))));
    expect(await pdfMetadata(latin('not a pdf'))).toMatchObject({ unread: true });
  });
  it('STORY-108 L5 a picture held in a stamp annotation holds the report', async () => {
    await held(await report((m) => {
      const ap = m.doc.context.register(m.doc.context.stream(latin(`q ${W} 0 0 ${H} 0 0 cm /X Do Q`), { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, W, H], Resources: { XObject: { X: m.imageRef as never } } }));
      const stamp = m.doc.context.register(m.doc.context.obj({ Type: 'Annot', Subtype: 'Stamp', Rect: [0, 0, W, H], Contents: PDFString.of('synthetic'), AP: { N: ap } }));
      const annots = m.page.node.lookup(PDFName.of('Annots'));
      if (annots instanceof PDFArray) annots.push(stamp); else m.page.node.set(PDFName.of('Annots'), m.doc.context.obj([stamp]));
    }));
  });
});

describe('STORY-108 unknown is never removed either', () => {
  const loose: RemovalThresholds = { blankInkMax: 1, blankTextItemsMax: 20, graphAreaMin: 0, graphTextItemsMax: 100, minSignals: 1, maxRemovedFraction: 1, removalRateTarget: null };
  it('STORY-108 a textless page that the reader cannot follow is kept', async () => {
    const found = await pageImages(await report((m) => content(m, 'zz')));
    expect(found.ok && found.pages[0]).toBeNull();
    const pages = [pageOf([{ cells: ['Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0'] }]), pageOf([], { page: 2, header: false })];
    const evidence = pages.map((text, i) => evidenceOf({ text, graphicsAreaFraction: 0, inkCoverage: null, textState: 'ok', pictures: i === 0 ? false : paintsPicture(found.ok ? found.pages[0] : null) }));
    expect(planRemoval(classifyPages(evidence, loose), loose).remove).toEqual([]);
  });
});

describe('STORY-108 L-a a picture is never missed in an annotation, a graphics state or an inline image', () => {
  /** A page with one stamp annotation whose appearance is `appearance(m)`. */
  const stamped = (appearance: (m: Made) => unknown) => report((m) => {
    const ap = m.doc.context.register(appearance(m) as never);
    const annot = m.doc.context.register(m.doc.context.obj({ Type: 'Annot', Subtype: 'Stamp', Rect: [0, 0, W, H], AP: { N: ap } }));
    m.page.node.set(PDFName.of('Annots'), m.doc.context.obj([annot]));
  });
  const form = (m: Made, ops: string | Uint8Array, extra: Record<string, unknown> = {}) => m.doc.context.stream(typeof ops === 'string' ? latin(ops) : ops, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, W, H], ...extra } as never);
  it('STORY-108 a compressed appearance that holds an inline image', async () => {
    await held(await stamped((m) => form(m, deflateSync(Buffer.from(`q ${W} 0 0 ${H} 0 0 cm BI /W 1 /H 1 /CS /G /BPC 8 ID x EI Q`, 'latin1')), { Filter: 'FlateDecode' })));
  });
  it('STORY-108 an appearance painted with a picture pattern', async () => {
    await held(await stamped((m) => {
      const pattern = m.doc.context.register(m.doc.context.stream(latin(`q ${W} 0 0 ${H} 0 0 cm /X Do Q`), { PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, W, H], XStep: W, YStep: H, Resources: { XObject: { X: m.imageRef } } } as never));
      return form(m, `/Pattern cs /P0 scn 0 0 ${W} ${H} re f`, { Resources: { Pattern: { P0: pattern } } });
    }));
  });
  it('STORY-108 a Type3 font set through a graphics state', async () => {
    await held(await report((m) => {
      const font = m.doc.context.register(m.doc.context.obj({ Type: 'Font', Subtype: 'Type3', FontBBox: [0, 0, 1, 1], FontMatrix: [1, 0, 0, 1, 0, 0], CharProcs: {}, Encoding: { Differences: [] }, FirstChar: 0, LastChar: 0, Widths: [1] }));
      m.page.node.newExtGState('GSF', m.doc.context.register(m.doc.context.obj({ Type: 'ExtGState', Font: [font, 12] })));
    }));
  });
  it('STORY-108 an inline image, whose bytes may hide what is painted next', async () => {
    await held(await report((m) => content(m, `q 1 0 0 1 0 0 cm BI /W 4 /H 1 /CS /G /BPC 8 ID ${BINARY} EI Q`)));
  });
});
