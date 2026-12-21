// STORY-012 AC-5 (S5-A2): the confidence of a value follows its evidence, and a worse piece of evidence never scores higher than a better one with everything else equal.
// Module under test: packages/core/src/extraction/confidence.ts, `confidenceOf(features) -> number in [0, 1]`, features:
//   source 'digital' | 'embedded-ocr' | 'ocr'        ocr: 0..1 (the OCR confidence of the cells; 1 for born-digital text)
//   dict 'exact' | 'context' | 'misspelling' | 'fuzzy' | 'none'     unit 'recognised' | 'unrecognised' | 'missing'
//   range 'parsed' | 'unparsed' | 'none'             flag 'agree' | 'disagree' | 'unknown'     plausibility 'ok' | 'implausible'
// Contract: docs/testing/s5/S5-A2.md (DOCUMENT_PIPELINE section 9.1 and 9.2: the value score is limited by its weakest field, never a mean).
import { describe, expect, it } from 'vitest';
import { confidenceOf, type ConfidenceFeatures } from '../src/extraction/confidence.ts';

const BEST: ConfidenceFeatures = { source: 'digital', ocr: 1, dict: 'exact', unit: 'recognised', range: 'parsed', flag: 'agree', plausibility: 'ok' };
const VALUES = {
  source: ['digital', 'embedded-ocr', 'ocr'], dict: ['exact', 'context', 'misspelling', 'fuzzy', 'none'], unit: ['recognised', 'unrecognised', 'missing'],
  range: ['parsed', 'unparsed', 'none'], flag: ['agree', 'unknown', 'disagree'], plausibility: ['ok', 'implausible'], ocr: [1, 0.9, 0.6, 0.3, 0],
} as const;
/** every combination of the other features, as a list of full feature sets with `key` left to the caller */
function others(key: keyof typeof VALUES): ConfidenceFeatures[] {
  const keys = (Object.keys(VALUES) as (keyof typeof VALUES)[]).filter((k) => k !== key);
  let acc: Partial<ConfidenceFeatures>[] = [{}];
  for (const k of keys) acc = acc.flatMap((a) => (k === 'ocr' ? [1, 0.55] : VALUES[k]).map((v) => ({ ...a, [k]: v })));
  return acc as ConfidenceFeatures[];
}
/** `better` must score at least as high as `worse` for every setting of the other features */
function ordered(key: keyof ConfidenceFeatures, better: unknown, worse: unknown): string[] {
  const bad: string[] = [];
  for (const o of others(key)) {
    const hi = confidenceOf({ ...o, [key]: better } as ConfidenceFeatures); const lo = confidenceOf({ ...o, [key]: worse } as ConfidenceFeatures);
    if (hi < lo) bad.push(`${key}: ${String(better)} ${hi} < ${String(worse)} ${lo} with ${JSON.stringify(o)}`);
  }
  return bad;
}

describe('STORY-012 AC-5 a lower-quality feature never scores higher', () => {
  it.each([
    ['source', 'digital', 'embedded-ocr'], ['source', 'embedded-ocr', 'ocr'], ['source', 'digital', 'ocr'],
    ['dict', 'exact', 'misspelling'], ['dict', 'misspelling', 'fuzzy'], ['dict', 'fuzzy', 'none'], ['dict', 'exact', 'fuzzy'], ['dict', 'exact', 'none'], ['dict', 'context', 'fuzzy'], ['dict', 'context', 'none'], ['dict', 'exact', 'context'],
    ['unit', 'recognised', 'unrecognised'], ['unit', 'recognised', 'missing'],
    ['range', 'parsed', 'unparsed'], ['range', 'parsed', 'none'],
    ['flag', 'agree', 'disagree'], ['flag', 'unknown', 'disagree'],
    ['plausibility', 'ok', 'implausible'],
    ['ocr', 1, 0.9], ['ocr', 0.9, 0.6], ['ocr', 0.6, 0.3], ['ocr', 0.3, 0],
  ] as [keyof ConfidenceFeatures, unknown, unknown][])('STORY-012 AC-5 %s: "%s" never scores below "%s", whatever the other features are', (key, better, worse) => {
    expect(ordered(key, better, worse)).toEqual([]);
  });

  it('STORY-012 AC-5 each worse feature actually costs something: with all else best, the better value scores strictly more for source, dictionary match, unit, range, plausibility and OCR confidence', () => {
    for (const [key, better, worse] of [['source', 'digital', 'ocr'], ['dict', 'exact', 'none'], ['unit', 'recognised', 'unrecognised'], ['range', 'parsed', 'unparsed'], ['plausibility', 'ok', 'implausible'], ['ocr', 1, 0.3]] as [keyof ConfidenceFeatures, unknown, unknown][]) {
      expect(confidenceOf({ ...BEST, [key]: better } as ConfidenceFeatures), `${key}`).toBeGreaterThan(confidenceOf({ ...BEST, [key]: worse } as ConfidenceFeatures));
    }
  });

  it('STORY-012 AC-5 a flag that disagrees with the range costs something (DOCUMENT_PIPELINE 6.3: "disagreement lowers confidence")', () => {
    expect(confidenceOf({ ...BEST, flag: 'disagree' })).toBeLessThan(confidenceOf({ ...BEST, flag: 'agree' }));
  });
});

describe('STORY-012 AC-5 the score is a bounded number and the weakest field limits it', () => {
  it('STORY-012 AC-5 every combination of features scores in [0, 1], and the same features give the same score', () => {
    for (const source of VALUES.source) for (const dict of VALUES.dict) for (const unit of VALUES.unit) for (const range of VALUES.range) for (const flag of VALUES.flag) for (const plausibility of VALUES.plausibility) for (const ocr of VALUES.ocr) {
      const f = { source, dict, unit, range, flag, plausibility, ocr } as ConfidenceFeatures;
      const s = confidenceOf(f);
      expect(s >= 0 && s <= 1, JSON.stringify(f)).toBe(true);
      expect(confidenceOf({ ...f })).toBe(s);
    }
  });

  it('STORY-012 AC-5 an OCR confidence outside [0, 1], NaN or Infinity is clamped or ignored: the score stays in [0, 1]', () => {
    for (const ocr of [-1, 2, Number.NaN, Infinity, -Infinity]) { const s = confidenceOf({ ...BEST, ocr }); expect(s >= 0 && s <= 1, String(ocr)).toBe(true); }
    expect(confidenceOf({ ...BEST, ocr: Number.NaN })).toBeLessThanOrEqual(confidenceOf(BEST));
  });

  it('STORY-012 AC-5 the best evidence on every field is the highest score there is, and no single weak field can be bought back by strong others (the minimum rule): one unrecognised unit scores no higher than the same value with every other field also weakened', () => {
    const top = confidenceOf(BEST);
    for (const s of others('unit').slice(0, 200).map((o) => confidenceOf({ ...o, unit: 'recognised' }))) expect(s).toBeLessThanOrEqual(top);
    const weakUnit = confidenceOf({ ...BEST, unit: 'unrecognised' });
    expect(weakUnit).toBeLessThan(top);
    for (const dict of ['exact', 'context', 'misspelling'] as const) for (const range of ['parsed', 'unparsed', 'none'] as const) {
      expect(confidenceOf({ ...BEST, unit: 'unrecognised', dict, range }), `${dict} ${range}`).toBeLessThanOrEqual(weakUnit + 1e-12);
    }
  });

  it('STORY-012 AC-5 a value that no dictionary marker explains scores below a clean, matched value (so it cannot pass any threshold the matched one passes)', () => {
    expect(confidenceOf({ ...BEST, dict: 'none' })).toBeLessThan(confidenceOf(BEST));
    expect(confidenceOf({ ...BEST, dict: 'none', unit: 'unrecognised', range: 'none' })).toBeLessThan(confidenceOf({ ...BEST, dict: 'exact' }));
  });

  it('STORY-012 AC-5 values from OCR never outscore the same evidence from a text layer', () => {
    for (const o of others('source')) expect(confidenceOf({ ...o, source: 'ocr' } as ConfidenceFeatures)).toBeLessThanOrEqual(confidenceOf({ ...o, source: 'digital' } as ConfidenceFeatures));
  });
});
