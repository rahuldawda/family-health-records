// STORY-015 AC-4 (golden, S5-A2): every value carries the page and the box of the row it came from. expected.json holds no boxes yet (DOCUMENT_PIPELINE 15.5 asks the fixture generator for them),
// so the check is against the text layer itself: the page is the expected page, and the value box lies on the printed value on that page. When `bbox` is added to expected.json, this test
// compares with it as well (overlap target in golden.config.json). Module under test: extract.ts `extractValues(pages)`; the boxes are [x, y, w, h] fractions of the page, origin top-left.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../../src/extraction/extract.ts';
import { goldenRuns, targetOf, textLayer, ws } from './harness.ts';

const runs = () => goldenRuns((pages) => extractValues(pages));
const inter = (a: number[], b: number[]) => Math.max(0, Math.min(a[0]! + a[2]!, b[0]! + b[2]!) - Math.max(a[0]!, b[0]!)) * Math.max(0, Math.min(a[1]! + a[3]!, b[1]! + b[3]!) - Math.max(a[1]!, b[1]!));
const area = (b: number[]) => b[2]! * b[3]!;

describe('STORY-015 AC-4 source page and box on the golden run', () => {
  it('STORY-015 AC-4 every value found is on the page the report prints it on', async () => {
    const wrong: string[] = []; let n = 0;
    for (const r of await runs()) for (const p of r.out.pairs) { n++; if (p.predicted.page !== p.expected.page) wrong.push(`${r.fx.id}: ${p.expected.marker_code} "${p.expected.value_text}" page ${p.predicted.page}, expected ${p.expected.page}`); }
    expect(n).toBeGreaterThanOrEqual(120);
    expect(wrong).toEqual([]);
  });

  it('STORY-015 AC-4 every box is inside the page (0 to 1 each way), has an area, and the row box contains the value box', async () => {
    const bad: string[] = [];
    for (const r of await runs()) for (const v of r.values) {
      for (const [name, b] of [['bbox', v.bbox], ['value_bbox', v.value_bbox]] as const) {
        if (b.length !== 4 || b.some((x) => !Number.isFinite(x) || x < 0) || b[0] + b[2] > 1.001 || b[1] + b[3] > 1.001 || b[2] <= 0 || b[3] <= 0) bad.push(`${r.fx.id} ${v.raw_name}: ${name} ${JSON.stringify(b)}`);
      }
      if (inter(v.value_bbox, v.bbox) < 0.95 * area(v.value_bbox)) bad.push(`${r.fx.id} ${v.raw_name}: the value box is not inside the row box`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-015 AC-4 the value box overlaps the printed value on its page: at least the location target of the found values have a box that covers the text of the value and is no bigger than a few cells', async () => {
    const rs = await runs(); let n = 0; let ok = 0; const bad: string[] = [];
    for (const r of rs) {
      const pages = await textLayer(r.fx);
      for (const p of r.out.pairs) {
        n++;
        const pg = pages[p.expected.page - 1]!;
        const body = ws(p.expected.value_text).replace(/^[<>]=?\s*/, '');
        const cands = pg.items.filter((i) => ws(i.text).includes(body)).map((i) => [i.x / pg.width, i.y / pg.height, i.w / pg.width, i.h / pg.height]);
        const box = p.predicted.value_bbox;
        const hit = cands.some((c) => inter(box, c) >= 0.5 * area(c) && area(box) <= 12 * area(c));
        if (hit) ok++; else bad.push(`${r.fx.id}: ${p.expected.marker_code} "${p.expected.value_text}" box ${box.map((x) => x.toFixed(3)).join(',')}`);
      }
    }
    expect(ok / n, `${ok}/${n}; first misses: ${bad.slice(0, 6).join(' | ')}`).toBeGreaterThanOrEqual(targetOf('locationRate'));
  });

  it('STORY-015 AC-4 the row box is a row, not a page: its area is under a tenth of the page, and it holds the row\'s name', async () => {
    const rs = await runs();
    for (const r of rs) {
      const pages = await textLayer(r.fx);
      for (const p of r.out.pairs) {
        expect(area(p.predicted.bbox), `${r.fx.id} ${p.expected.raw_name}`).toBeLessThan(0.1);
        const pg = pages[p.expected.page - 1]!;
        const names = pg.items.filter((i) => ws(i.text).includes(ws(p.expected.raw_name))).map((i) => [i.x / pg.width, i.y / pg.height, i.w / pg.width, i.h / pg.height]);
        if (names.length > 0) expect(Math.max(...names.map((n) => inter(p.predicted.bbox, n))), `${r.fx.id} ${p.expected.raw_name}: the row box misses every place the name is printed`).toBeGreaterThan(0);
      }
    }
  });

  it('STORY-015 AC-4 two values of the same page do not share a value box', async () => {
    for (const r of await runs()) {
      const byPage = new Map<number, string[]>();
      for (const v of r.values) { const k = `${v.value_bbox.map((x) => x.toFixed(4)).join(',')}`; (byPage.get(v.page) ?? byPage.set(v.page, []).get(v.page)!).push(k); }
      for (const [page, keys] of byPage) expect(new Set(keys).size, `${r.fx.id} page ${page}`).toBe(keys.length);
    }
  });
});
