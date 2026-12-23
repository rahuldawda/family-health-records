// STORY-007 (page removal) on the phone: optimise() removes only a page proven blank in the file as picked (packages/core/src/pdf/blank.ts), with the engine's text, the drawn area and the pictures as second
// locks. The text of each page is given by a fake of the native service (here PDF.js's, as the web has it). Synthetic fixtures only; nothing of a page is printed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { graphicsAreaFractions } from '@fhr/core/pdf/graphics';
import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { phoneUpload, type PhoneDeps } from '../src/upload/ports.ts';
import { pagesOf } from '../../../packages/core/test/golden/removal-harness.ts';

vi.mock('@fhr/core/pdf/graphics', async (orig) => { const m = await orig<typeof import('@fhr/core/pdf/graphics')>(); return { ...m, graphicsAreaFractions: vi.fn(m.graphicsAreaFractions) }; });

const E2E = JSON.stringify({ blankInkMax: 0.2, blankTextItemsMax: 20, graphAreaMin: 0.01, graphTextItemsMax: 100, minSignals: 2, maxRemovedFraction: 0.75, removalRateTarget: 0 });
const FX18 = new Uint8Array(readFileSync(join(import.meta.dirname, '../../../fixtures/reports/fx18-cover-summary-blank-removed-digital/report.pdf')));
afterEach(() => { vi.unstubAllEnvs(); vi.mocked(graphicsAreaFractions).mockClear(); });

async function harness(bytes: Uint8Array) {
  const kept: number[][] = []; const text = await pagesOf(bytes);
  const d: PhoneDeps = {
    api: {} as never, token: async () => 't',
    engines: {
      prepare: async (_p, o) => { kept.push(o?.keepPages ?? []); return { ok: true, bytes: Uint8Array.of(1), pageCount: o?.keepPages?.length ?? 0 }; },
      positioned: async () => text.map((p) => ({ page: p.text.page, width: p.text.width, height: p.text.height, items: p.text.items })),
    },
    writeTemp: async () => ({ path: '/tmp/engine-1', remove: async () => {} }), digest: async () => 'ab', put: async () => true,
  };
  return { ports: phoneUpload(d).ports, kept };
}

describe('STORY-007 the phone removes the pages the web removes', () => {
  it.each([['the shipped rule', false], ['the E2E thresholds, which cannot turn the other kinds back on', true]])('STORY-007 fx18 under %s: only the blank page goes', async (_n, e2e) => {
    if (e2e) { vi.stubEnv('EXPO_PUBLIC_E2E_STANDIN', '1'); vi.stubEnv('EXPO_PUBLIC_E2E_REMOVAL_THRESHOLDS', E2E); }
    const h = await harness(FX18);
    const r = await h.ports.engines.optimise(FX18, FX18);
    expect(r.ok && r.removedPages).toBe(1);
    expect(h.kept).toEqual([[1, 2, 4]]);
  });

  it('STORY-007 AC1 the file AS PICKED is asked: a stamp the strip takes off still keeps its page', async () => {
    const doc = await PDFDocument.load(FX18);
    doc.getPage(2).node.set(PDFName.of('Annots'), doc.context.obj([doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Stamp', Rect: [0, 0, 200, 50] }))]));
    const h = await harness(FX18);
    expect((await h.ports.engines.optimise(FX18, await doc.save())).ok).toBe(false);
    expect(h.kept).toEqual([]);
    expect(vi.mocked(graphicsAreaFractions)).not.toHaveBeenCalled();
  });

  it('STORY-007 when the file cannot be read (bytes that are not a PDF) every page is kept: a page is blank only when it is proven blank', async () => {
    const h = await harness(FX18);
    const r = await h.ports.engines.optimise(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 3)); // positioned still answers with fx18's text
    expect(r.ok).toBe(false);
    expect(h.kept).toEqual([]);
  });
});
