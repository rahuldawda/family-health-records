// STORY-007 AC1: only a page proven blank is removable (pdf/blank.ts). A page that LOOKS blank but holds anything (white text, a hidden layer, an unreadable stream, an annotation, a form field) is kept.
// Synthetic PDFs built here; nothing of a real document.
import { PDFDocument, PDFName, PDFString, rgb, StandardFonts, type PDFPage } from '@cantoo/pdf-lib';
import { zlibSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { blankPages } from '../src/pdf/blank.ts';

type Make = (doc: PDFDocument, page: PDFPage) => void | Promise<void>;
/** Page 2 is the one under test; page 1 holds a line of text. */
async function second(make: Make): Promise<boolean> {
  const doc = await PDFDocument.create();
  doc.addPage().drawText('Haemoglobin 13.5 g/dL', { x: 50, y: 700, font: await doc.embedFont(StandardFonts.Helvetica) });
  const page = doc.addPage();
  await make(doc, page);
  const r = await blankPages(await doc.save({ useObjectStreams: false }));
  expect(r.ok).toBe(true);
  if (!r.ok) throw new Error('unread');
  expect(r.blank[0]).toBe(false);
  return r.blank[1]!;
}
const enc = (s: string) => new TextEncoder().encode(s);
const content = (s: string): Make => (doc, page) => page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.stream(enc(s))));
const flate = (bytes: Uint8Array): Make => (doc, page) => page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.stream(bytes, { Filter: 'FlateDecode' })));
const SET_ONLY = 'q 1 0 0 1 0 0 cm 0 g /GS0 gs 0 0 612 792 re W n BT /F1 12 Tf 10 10 Td ET /Span <</MCID 0>> BDC EMC Q\n'.repeat(3);

describe('STORY-007 AC1 a blank page', () => {
  it.each([
    ['no content at all', ((_d, _p) => {}) as Make],
    ['only state, clipping and an empty text object', content(SET_ONLY)],
    ['the same, compressed', flate(zlibSync(enc(SET_ONLY)))],
    ['an empty list of annotations', ((d, p) => p.node.set(PDFName.of('Annots'), d.context.obj([]))) as Make],
  ])('STORY-007 AC1 %s is blank', async (_n, make) => { expect(await second(make)).toBe(true); });
});

describe('STORY-007 AC1 a page that only looks blank is kept', () => {
  it.each<[string, Make]>([
    ['white text on white', async (d, p) => p.drawText('HIV Reactive', { x: 50, y: 700, color: rgb(1, 1, 1), font: await d.embedFont(StandardFonts.Helvetica) })],
    ['text never shown (render mode 3)', content('BT /F1 12 Tf 3 Tr 10 10 Td (Reactive) Tj ET')],
    ['text in a hidden layer (optional content)', (d, p) => {
      const layer = d.context.register(d.context.obj({ Type: 'OCG', Name: PDFString.of('hidden') }));
      d.catalog.set(PDFName.of('OCProperties'), d.context.obj({ OCGs: [layer], D: { OFF: [layer] } }));
      p.node.set(PDFName.of('Resources'), d.context.obj({ Properties: { oc1: layer } }));
      void content('/OC /oc1 BDC BT /F1 12 Tf 10 10 Td <48495620> Tj ET EMC')(d, p);
    }],
    ['a white fill', content('1 g 0 0 612 792 re f')],
    ['a drawn line', content('10 10 m 200 10 l S')],
    ['a form drawn by name', content('q /Fm0 Do Q')],
    ['a shading', content('/Sh0 sh')],
    ['an inline image', content('BI /W 1 /H 1 /CS /G /BPC 8 ID x EI')],
    ['a word this reader does not know', content('0 0 zz')],
    ['a stream with a filter that is not read', (d, p) => p.node.set(PDFName.of('Contents'), d.context.register(d.context.stream(enc('q Q'), { Filter: 'LZWDecode' })))],
    ['a compressed stream that is damaged', flate(Uint8Array.of(0x78, 0x9c, 1, 2, 3, 4, 5, 6))],
    ['a compressed stream that is cut short', flate(zlibSync(enc(`${SET_ONLY}BT (Reactive) Tj ET`)).slice(0, 30))],
    ['a content reference to nothing', (_d, p) => p.node.set(PDFName.of('Contents'), _d.context.nextRef())],
    ['one missing part of two', (d, p) => p.node.set(PDFName.of('Contents'), d.context.obj([d.context.register(d.context.stream(enc('q Q'))), d.context.nextRef()]))],
    ['an annotation with content', (d, p) => p.node.set(PDFName.of('Annots'), d.context.obj([d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'FreeText', Rect: [0, 0, 200, 50], Contents: PDFString.of('Reactive') }))]))],
    ['a form field with a value', async (d, p) => { const f = d.getForm().createTextField('r'); f.setText('Reactive'); f.addToPage(p, { font: await d.embedFont(StandardFonts.Helvetica) }); }],
    ['a form field with a value and no place on a page', (d) => { d.catalog.set(PDFName.of('AcroForm'), d.context.obj({ Fields: [d.context.register(d.context.obj({ FT: 'Tx', T: PDFString.of('r'), V: PDFString.of('Reactive') }))] })); }],
    ['an XFA form', (d) => { d.catalog.set(PDFName.of('AcroForm'), d.context.obj({ Fields: [], XFA: PDFString.of('x') })); }],
  ])('STORY-007 AC1 %s', async (_n, make) => { expect(await second(make)).toBe(false); });

  it('STORY-007 AC1 a file that cannot be read has no blank page', async () => {
    expect(await blankPages(Uint8Array.of(1, 2, 3))).toEqual({ ok: false });
    expect(await blankPages(new Uint8Array(0))).toEqual({ ok: false });
  });
});
