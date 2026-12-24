// STORY-108, STORY-007 AC4: an image-only page inside a digital PDF (a scanned page of results) is never removed. With the shipped thresholds nothing is removed by signals at all; with thresholds
// set, a page that paints an image, or that cannot be looked at, is kept whatever its text says. Synthetic data only.
import { describe, expect, it } from 'vitest';
import { classifyPages, evidenceOf, removalThresholds, type RemovalThresholds } from '../src/extraction/classify.ts';
import { planRemoval } from '../src/extraction/removal.ts';
import { cells, pageOf } from './helpers/page.ts';

/** Thresholds of the kind a calibration could set: as loose as they can be, so only the picture holds a page. */
const loose: RemovalThresholds = { blankInkMax: 1, blankTextItemsMax: 20, graphAreaMin: 0, graphTextItemsMax: 100, minSignals: 1, maxRemovedFraction: 1, removalRateTarget: null };
const values = () => pageOf([cells('Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0')], { page: 1 });
const bare = (page: number) => pageOf([], { page, header: false });
const titled = (page: number) => pageOf([], { page, header: false, title: 'Synthetic Lab' });
const plan = (second: ReturnType<typeof bare>, pictures: boolean | null, cfg: RemovalThresholds) =>
  planRemoval(classifyPages([values(), second].map((text, i) => evidenceOf({ text, graphicsAreaFraction: 0, inkCoverage: null, textState: 'ok', pictures: i === 0 ? false : pictures })), cfg), cfg).remove;

describe('STORY-108 the release build', () => {
  it('STORY-108 STORY-007 the shipped thresholds remove only provably blank pages, and an image-only page is not removed', () => {
    expect(removalThresholds).toEqual({ blankOnly: true, blankInkMax: null, blankTextItemsMax: null, graphAreaMin: null, graphTextItemsMax: null, minSignals: 2, maxRemovedFraction: 0.5, removalRateTarget: 0.5 });
    for (const pictures of [true, false, null]) expect(plan(bare(2), pictures, removalThresholds)).toEqual([]);
  });
});

describe('STORY-108 STORY-007 AC4 with thresholds set', () => {
  it.each([['no text at all', bare], ['a line of typed text', titled]] as const)('STORY-108 a page with a picture and %s is kept', (_n, page) => {
    expect(plan(page(2), true, loose)).toEqual([]);
    expect(plan(page(2), null, loose)).toEqual([]);
  });
  it('STORY-108 a page known to hold no picture is still removed when blank', () => {
    expect(plan(bare(2), false, loose)).toEqual([2]);
  });
});
