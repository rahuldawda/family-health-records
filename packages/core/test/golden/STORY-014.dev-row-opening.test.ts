// STORY-014 (design sec. 139, golden fixtures): with the row picture opened by the app's own rule, the whole printed number is in view. Only the row box is stored; the value box is
// used here to check the outcome, never to place the picture. Widths: the row picture at 320 and 360 dp/px, in the sheet, at 768 and full width, and the 1280 page pane.
import { describe, expect, it } from 'vitest';
import { cropView } from '../../src/extraction/crop.ts';
import { extractValues } from '../../src/extraction/extract.ts';
import { openingStep, rowScrollLeft } from '../../src/review/geometry.ts';
import config from '../../src/review/review-config.json' with { type: 'json' };
import { goldenRuns, textLayer } from './harness.ts';

const STEPS = config.zoomSteps;
const FLOOR = 158;

describe('STORY-014 the number is in view when a row picture opens (golden)', () => {
  it('STORY-014 at every width, for at least 158 of the golden values', async () => {
    const values: { row: number[]; value: number[]; aspect: number }[] = [];
    for (const r of await goldenRuns((pages) => extractValues(pages))) {
      const pages = await textLayer(r.fx);
      for (const v of r.values) { const pg = pages[v.page - 1]!; values.push({ row: v.bbox, value: v.value_bbox, aspect: pg.height / pg.width }); }
    }
    expect(values.length).toBeGreaterThanOrEqual(160);
    const misses = values.length - FLOOR;
    const small: string[] = []; // opened too small to read (design 139: 16 px or more, else the last step); the numbers are written here, not read from the app
    const inView = (width: number, pane: boolean) => values.filter((v) => {
      const [x, y, w, h] = v.row as [number, number, number, number];
      // the picture is the crop round the row, or in the pane the whole page
      const view = pane ? { crop: { x: 0, y: 0, w: 1, h: 1 }, row: { x, y, w, h } } : cropView(v.row)!;
      const rowPx = width * ((view.crop.h * v.aspect) / view.crop.w) * view.row.h;
      const zoom = STEPS[openingStep(rowPx, STEPS)]!;
      if (!(rowPx * zoom >= 16 || zoom === STEPS[STEPS.length - 1])) small.push(`${width}: ${(rowPx * zoom).toFixed(1)} px at ${zoom}`);
      const content = width * zoom;
      const left = rowScrollLeft(view.row, width, content, pane ? undefined : zoom);
      const from = ((v.value[0]! - view.crop.x) / view.crop.w) * content;
      const to = from + (v.value[2]! / view.crop.w) * content;
      return from >= left - 0.5 && to <= left + width + 0.5;
    }).length;
    const got = [...[294, 334, 574, 734, 1182].map((width) => ({ width, n: inView(width, false) })), { width: 629, n: inView(629, true) }];
    expect(got.filter((g) => values.length - g.n > misses), JSON.stringify({ total: values.length, got })).toEqual([]);
    expect(small).toEqual([]);
  });
});
