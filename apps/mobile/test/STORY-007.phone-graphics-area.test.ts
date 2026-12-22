// STORY-007 (page removal) on the phone, S5-A7: optimise() hands the page classifier the same evidence as the web, the drawn-area figure included (packages/core/src/pdf/graphics.ts), so fx18 (a cover, a values page,
// a blank page and a text-only overview) loses the same pages on the phone as on the web under the same thresholds. The text of each page is given by a fake of the native service (here PDF.js's, as the web has it).
// Synthetic fixtures only; nothing of a page is printed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { graphicsAreaFractions } from '@fhr/core/pdf/graphics';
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
  it('STORY-007 fx18 under the E2E thresholds: the blank page and the text-only overview go, the values page and the cover stay, as on the web (the cover reads as both cover and blank once the area is measured, so it is left alone)', async () => {
    vi.stubEnv('EXPO_PUBLIC_E2E_STANDIN', '1'); vi.stubEnv('EXPO_PUBLIC_E2E_REMOVAL_THRESHOLDS', E2E);
    const h = await harness(FX18);
    const r = await h.ports.engines.optimise(FX18);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.removedPages).toBe(2);
    expect(h.kept).toEqual([[1, 2]]);
    expect(vi.mocked(graphicsAreaFractions)).toHaveBeenCalledTimes(1);
  });

  it('STORY-007 with the shipped thresholds (none set) nothing is removed and the drawn area is not even measured', async () => {
    const h = await harness(FX18);
    expect((await h.ports.engines.optimise(FX18)).ok).toBe(false);
    expect(h.kept).toEqual([]);
    expect(vi.mocked(graphicsAreaFractions)).not.toHaveBeenCalled();
  });

  it('STORY-007 when the measurement cannot be made (bytes that are not a PDF) the figure is unknown: the phone then does what it did before (one page removed on fx18), and never removes a values page', async () => {
    vi.stubEnv('EXPO_PUBLIC_E2E_STANDIN', '1'); vi.stubEnv('EXPO_PUBLIC_E2E_REMOVAL_THRESHOLDS', E2E);
    const h = await harness(FX18);
    const r = await h.ports.engines.optimise(Uint8Array.of(1, 2, 3)); // positioned still answers with fx18's text
    // the device run that raised this: with no figure the phone removed one page ("1 page removed", the cover, which the classifier reads as a cover when it cannot also read it as blank), and kept the blank page and the overview
    expect(r.ok && r.removedPages).toBe(1);
    expect(h.kept).toEqual([[2, 3, 4]]);
  });
});
