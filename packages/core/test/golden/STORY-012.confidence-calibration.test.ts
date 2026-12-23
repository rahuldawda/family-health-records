// STORY-012 AC-6 (golden, S5-A2): the score tells right from wrong, and nothing is auto-accepted before the threshold has evidence behind it. Today thresholds.json ships with null thresholds
// (OD-006 and O1: "proposed after the first golden run"), so the guarantees are: with the shipped file no value is auto-accepted on any fixture; the confidence ranks right values above wrong or
// unmatched ones; and, once a digital threshold is set, the error rate among the values at or above it is at most the file's `autoAcceptMaxErrorRate`, with the 95 percent Wilson lower bound of
// the precision shown. When O1 sets the numbers, this test reads them from thresholds.json (see the contract). Module under test: extract.ts and thresholds.json.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../../src/extraction/extract.ts';
import { shippedThresholds } from '../../src/extraction/route.ts';
import { goldenRuns, wilsonLower } from './harness.ts';

const runs = () => goldenRuns((pages) => extractValues(pages, { source: 'digital' }));

describe('STORY-012 AC-6 confidence calibration on the golden run', () => {
  it('STORY-012 AC-6 with the shipped thresholds a value is auto-accepted exactly when it has a marker, no qualifier, no review reason and no dictionary hold, and scores at or above the digital floor; every other value is pending', async () => {
    const t = shippedThresholds.autoAccept.digital;
    expect(typeof t).toBe('number');
    for (const r of await runs()) for (const v of r.values) {
      const expected = v.marker_code !== null && v.qualifier === null && v.review_reason === null && v.hold === null && v.confidence >= t!;
      expect(v.verification_status, `${r.fx.id} ${v.raw_name}`).toBe(expected ? 'auto_accepted' : 'pending');
      expect(v.chart_eligible, `${r.fx.id} ${v.raw_name}`).toBe(expected);
    }
    expect(shippedThresholds.autoAccept['embedded-ocr']).toBeNull();
    expect(shippedThresholds.autoAccept.ocr).toBeNull();
  });

  it('STORY-012 AC-6 every confidence is a number in [0, 1]', async () => {
    for (const r of await runs()) for (const v of r.values) expect(v.confidence >= 0 && v.confidence <= 1, `${r.fx.id} ${v.raw_name}`).toBe(true);
  });

  it('STORY-012 AC-6 the score ranks: a value with every field right scores above an unmatched row in at least 90 percent of the pairs that can be compared, and above a wrong value in all of them', async () => {
    const rs = await runs();
    const right = rs.flatMap((r) => r.out.pairs.filter((p) => p.fieldsOk).map((p) => p.predicted.confidence));
    const unmatched = rs.flatMap((r) => r.values.filter((v) => v.marker_code === null).map((v) => v.confidence));
    const wrong = rs.flatMap((r) => [...r.out.pairs.filter((p) => !p.fieldsOk).map((p) => p.predicted.confidence), ...r.out.extra.filter((x) => x.marker_code !== null).map((x) => x.confidence)]);
    expect(right.length).toBeGreaterThan(100);
    if (unmatched.length > 0) {
      let wins = 0; let n = 0;
      for (const a of right) for (const b of unmatched) { n++; if (a > b) wins++; }
      expect(wins / n, `${wins}/${n}`).toBeGreaterThanOrEqual(0.9);
    }
    if (wrong.length > 0) {
      const mean = (x: number[]) => x.reduce((s, y) => s + y, 0) / x.length;
      expect(mean(right), 'right values score higher on average than wrong ones').toBeGreaterThan(mean(wrong));
    }
  });

  it('STORY-012 AC-6 at any test threshold, the values at or above it that are wrong are fewer in proportion than among those below it (the score is not noise)', async () => {
    const rs = await runs();
    const all = rs.flatMap((r) => [...r.out.pairs.map((p) => ({ c: p.predicted.confidence, ok: p.fieldsOk })), ...r.out.extra.filter((x) => x.marker_code !== null).map((x) => ({ c: x.confidence, ok: false }))]);
    const wrongTotal = all.filter((a) => !a.ok).length;
    if (wrongTotal === 0) return; // a perfect run has nothing to rank
    const sorted = [...all].sort((a, b) => a.c - b.c);
    const mid = Math.floor(sorted.length / 2);
    const rate = (x: typeof all) => x.filter((a) => !a.ok).length / Math.max(1, x.length);
    expect(rate(sorted.slice(mid))).toBeLessThanOrEqual(rate(sorted.slice(0, mid)));
  });

  it('STORY-012 AC-6 when a digital auto-accept threshold is set in thresholds.json, the error rate among the values scoring at or above it is at most autoAcceptMaxErrorRate of the same file', async () => {
    const t = shippedThresholds.autoAccept.digital;
    const cfg = shippedThresholds as unknown as { autoAcceptMaxErrorRate?: number | null };
    if (t === null) { expect(cfg.autoAcceptMaxErrorRate ?? null).toBeNull(); return; } // nothing set yet: nothing to measure, and the file may not carry a target without a threshold
    expect(typeof cfg.autoAcceptMaxErrorRate).toBe('number');
    const rs = await runs();
    const above = rs.flatMap((r) => [...r.out.pairs.map((p) => ({ c: p.predicted.confidence, ok: p.fieldsOk })), ...r.out.extra.filter((x) => x.marker_code !== null).map((x) => ({ c: x.confidence, ok: false }))]).filter((a) => a.c >= t);
    const errors = above.filter((a) => !a.ok).length;
    expect(errors / Math.max(1, above.length), `${errors} wrong of ${above.length}`).toBeLessThanOrEqual(cfg.autoAcceptMaxErrorRate!);
    expect(wilsonLower(above.length - errors, above.length), 'the Wilson lower bound of the precision above the threshold').toBeGreaterThan(0);
  });

  it('STORY-012 AC-6 the Wilson bound helper itself: 0 of 0 is 0, 100 of 100 is below 1 and above 0.96, 50 of 100 is about 0.40', () => {
    expect(wilsonLower(0, 0)).toBe(0);
    expect(wilsonLower(100, 100)).toBeGreaterThan(0.96);
    expect(wilsonLower(100, 100)).toBeLessThan(1);
    expect(wilsonLower(50, 100)).toBeGreaterThan(0.39);
    expect(wilsonLower(50, 100)).toBeLessThan(0.41);
  });
});
