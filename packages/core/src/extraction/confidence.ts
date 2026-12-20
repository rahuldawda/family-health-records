// S5-A2 (STORY-012 AC-5): the confidence of one extracted value, from its evidence. DOCUMENT_PIPELINE 9.1 and 9.2: the score is limited by its weakest field, never a plain mean,
// and a worse piece of evidence never scores higher with all else equal. The numbers below are the model's own weights, not decision thresholds: what score is "confident enough" to
// auto-accept lives in thresholds.json only (route.ts) and is set from golden results (STORY-013 AC-7).
export interface ConfidenceFeatures {
  source: 'digital' | 'embedded-ocr' | 'ocr';
  /** OCR confidence of the cells, 0..1; 1 for born-digital text */
  ocr: number;
  dict: 'exact' | 'context' | 'misspelling' | 'fuzzy' | 'none';
  unit: 'recognised' | 'unrecognised' | 'missing';
  range: 'parsed' | 'unparsed' | 'none';
  flag: 'agree' | 'disagree' | 'unknown';
  plausibility: 'ok' | 'implausible';
}

// Each table maps a better setting to a cap that is at least as high as a worse one's.
const SOURCE = { digital: 1, 'embedded-ocr': 0.8, ocr: 0.6 } as const;
const DICT = { exact: 1, context: 0.9, misspelling: 0.8, fuzzy: 0.4, none: 0.3 } as const;
const UNIT = { recognised: 1, missing: 0.7, unrecognised: 0.5 } as const;
const RANGE = { parsed: 1, none: 0.95, unparsed: 0.85 } as const;
const FLAG = { agree: 1, unknown: 0.97, disagree: 0.7 } as const;
const PLAUSIBILITY = { ok: 1, implausible: 0.4 } as const;

const clamp01 = (n: number): number => (Number.isNaN(n) ? 0 : n < 0 ? 0 : n > 1 ? 1 : n);

/** min of the caps, scaled slightly by their mean so that two values with the same weakest field still rank by their other evidence. Monotone in every feature. */
export function confidenceOf(f: ConfidenceFeatures): number {
  const caps = [SOURCE[f.source], clamp01(typeof f.ocr === 'number' ? f.ocr : 0), DICT[f.dict], UNIT[f.unit], RANGE[f.range], FLAG[f.flag], PLAUSIBILITY[f.plausibility]]
    .map((c) => (typeof c === 'number' ? c : 0));
  const weakest = Math.min(...caps);
  const mean = caps.reduce((s, c) => s + c, 0) / caps.length;
  return clamp01(weakest * (0.9 + 0.1 * mean));
}
