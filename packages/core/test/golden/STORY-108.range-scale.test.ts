// STORY-108 (golden): a value and a printed range in different scales never give a High or Low. The synthetic reports of fixtures/range-scale are read as the web reads a PDF, with the
// auto-accept switch ON. Rule and contract: docs/clinical/range-scale-mismatch.md.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import raw from '../../src/extraction/thresholds.json' with { type: 'json' };
import { parseThresholds } from '../../src/extraction/route.ts';
import { readLayouts } from '../../src/extraction/values.ts';
import { statusOf } from '../../src/insights/status.ts';
import { buildSeries, type ChartRow } from '../../src/insights/series.ts';
import { pageImages, pdfMetadata } from '../../src/pdf/graphics.ts';
import { ROOT, textLayer, ws } from './harness.ts';

const ON = parseThresholds({ ...raw, autoAcceptOn: true });
const root = join(ROOT, 'fixtures/range-scale');
interface Expected {
  control: boolean;
  value: { printed_name: string; value_text: string; unit: string; flag: 'H' | 'L' | null; ref_range_text: string; marker_code: string; ref_low: number | null; ref_high: number | null; status: string; routing: string };
}
const ids = readdirSync(root).sort();
const expectedOf = (id: string): Expected => JSON.parse(readFileSync(join(root, id, 'expected.json'), 'utf8')) as Expected;
async function read(id: string) {
  const pdf = join(root, id, 'report.pdf');
  const bytes = new Uint8Array(readFileSync(pdf));
  const found = await pageImages(bytes);
  if (!found.ok) throw new Error(found.reason);
  const pages = (await textLayer({ pdf } as never)).map((p, i) => ({ ...p, images: found.pages[i]?.images, invisibleText: found.pages[i]?.invisibleText }));
  const r = await readLayouts({ pages, metadata: await pdfMetadata(bytes) }, ON);
  return r!.values;
}

describe('STORY-108 range scale', () => {
  it('STORY-108 the fixtures are there: at least 31 mismatches and 25 controls', () => {
    expect(ids.filter((id) => !expectedOf(id).control).length).toBeGreaterThanOrEqual(31);
    expect(ids.filter((id) => expectedOf(id).control).length).toBeGreaterThanOrEqual(25);
  });

  it.each(ids)('STORY-108 %s: the value is read, with the bounds, status and routing expected', async (id) => {
    const e = expectedOf(id).value;
    const values = await read(id);
    expect(values.map((v) => [v.marker_code, v.value_original])).toEqual([[e.marker_code, e.value_text]]);
    const v = values[0]!;
    // the words printed in the range column are kept, so the screen can still show them
    expect(ws(v.ref_range_text)).toBe(e.ref_range_text);
    // what every screen reads, before and after "Yes, it matches" (that answer changes verification_status only)
    const status = statusOf({ flag: v.flag, value: v.value, refLow: v.ref_low, refHigh: v.ref_high, refText: v.ref_range_text });
    expect({ flag: v.flag, low: v.ref_low, high: v.ref_high, status, routing: v.verification_status })
      .toEqual({ flag: e.flag, low: e.ref_low, high: e.ref_high, status: e.status, routing: e.routing });
  });

  it.each(ids.filter((id) => !expectedOf(id).control))('STORY-108 %s: after it is confirmed, Trends has no band from that range and no High or Low from it', async (id) => {
    const e = expectedOf(id).value;
    const v = (await read(id))[0]!;
    const row = { ...v, id: 'r1', profile_id: 'p1', document_id: 'd1', page_no: 1, verification_status: 'confirmed', taken_on: '2026-01-05' } as unknown as ChartRow;
    for (const point of buildSeries([row]).flatMap((s) => s.points)) {
      expect(point.band).toBeNull();
      expect(point.status).toBe(e.status);
    }
  });
});
