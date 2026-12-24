// STORY-108 (golden): a printed range on more than one line is kept whole, joined in the page's order, or says with "…" that it is not; it never gives a bound, a status or an
// auto-accepted value. The synthetic reports of fixtures/range-lines are read as the web reads a PDF, with the auto-accept switch ON.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import raw from '../../src/extraction/thresholds.json' with { type: 'json' };
import { parseThresholds } from '../../src/extraction/route.ts';
import { readLayouts } from '../../src/extraction/values.ts';
import { statusOf } from '../../src/insights/status.ts';
import { pageImages, pdfMetadata } from '../../src/pdf/graphics.ts';
import { ROOT, textLayer, ws } from './harness.ts';

const ON = parseThresholds({ ...raw, autoAcceptOn: true });
const root = join(ROOT, 'fixtures/range-lines');
interface Expected { marker_code: string; value_text: string; ref_range_text: string | null; ref_low: number | null; ref_high: number | null; range_continues: boolean; status: string; routing: string }
const ids = readdirSync(root).sort();
const expectedOf = (id: string): Expected[] => (JSON.parse(readFileSync(join(root, id, 'expected.json'), 'utf8')) as { values: Expected[] }).values;

async function read(id: string) {
  const pdf = join(root, id, 'report.pdf');
  const bytes = new Uint8Array(readFileSync(pdf));
  const found = await pageImages(bytes);
  if (!found.ok) throw new Error(found.reason);
  const pages = (await textLayer({ pdf } as never)).map((p, i) => ({ ...p, images: found.pages[i]?.images, invisibleText: found.pages[i]?.invisibleText }));
  const r = await readLayouts({ pages, metadata: await pdfMetadata(bytes) }, ON);
  return r!.values;
}

describe('STORY-108 a range on more than one line (web)', () => {
  it.each(ids)('STORY-108 %s', async (id) => {
    const got = (await read(id)).map((v) => ({
      marker_code: v.marker_code, value_text: v.value_original, ref_range_text: v.ref_range_text === null ? null : ws(v.ref_range_text), ref_low: v.ref_low, ref_high: v.ref_high,
      status: statusOf({ flag: v.flag, value: v.value, refLow: v.ref_low, refHigh: v.ref_high, refText: v.ref_range_text }), routing: v.verification_status,
    }));
    // NFKC in `ws` writes "…" as three dots; what is stored is the one character
    const want = expectedOf(id).map(({ range_continues: _, ...e }) => ({ ...e, ref_range_text: e.ref_range_text === null ? null : ws(e.ref_range_text) }));
    expect(got).toEqual(want);
  });
});
