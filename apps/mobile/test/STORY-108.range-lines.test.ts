// STORY-108: a printed range on more than one line, on the Android text path (PDFium characters -> groupPdfiumChars -> the parser) over the synthetic reports of fixtures/range-lines,
// with the auto-accept switch ON. The characters are those PDFium reports for those files (boxes rounded to 0.01 pt), in data/pdfium-chars-range-lines.json.gz. Nothing of a real document.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import raw from '../../../packages/core/src/extraction/thresholds.json' with { type: 'json' };
import { parseThresholds } from '../../../packages/core/src/extraction/route.ts';
import { readLayouts } from '../../../packages/core/src/extraction/values.ts';
import { groupPdfiumChars } from '../modules/fhr-pdf/index.ts';

const ON = parseThresholds({ ...raw, autoAcceptOn: true });
const root = join(__dirname, '../../../fixtures/range-lines');
interface Dumped { page: number; width: number; height: number; chars: [string, number, number, number, number][] }
const dump = JSON.parse(gunzipSync(readFileSync(join(__dirname, 'data/pdfium-chars-range-lines.json.gz'))).toString('utf8')) as Record<string, Dumped[]>;
interface Expected { marker_code: string | null; value_text: string; ref_range_text: string; ref_low: number | null; ref_high: number | null; range_continues: boolean; routing: string }
const expectedOf = (id: string): Expected[] => (JSON.parse(readFileSync(join(root, id, 'expected.json'), 'utf8')) as { values: Expected[] }).values;
const pagesOf = (id: string) => dump[id]!.map((p) => {
  const height = Math.round(p.height);
  return { page: p.page, width: Math.round(p.width), height, images: [], items: groupPdfiumChars(p.chars.map(([c, left, right, bottom, top]) => ({ c, left, right, bottom, top })), height) };
});

describe('STORY-108 a range on more than one line (Android)', () => {
  it('STORY-108 every fixture has its characters', () => { expect(Object.keys(dump).sort()).toHaveLength(14); });

  it.each(Object.keys(dump).sort())('STORY-108 %s', async (id) => {
    const got = (await readLayouts({ pages: pagesOf(id) }, ON))!.values.map((v) => ({
      marker_code: v.marker_code, value_text: v.value_original, ref_range_text: v.ref_range_text?.replace(/\s+/g, ' ') ?? null, ref_low: v.ref_low, ref_high: v.ref_high, routing: v.verification_status,
    }));
    expect(got).toEqual(expectedOf(id).map(({ marker_code, value_text, ref_range_text, ref_low, ref_high, routing }) => ({ marker_code, value_text, ref_range_text, ref_low, ref_high, routing })));
  });
});
