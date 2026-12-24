// STORY-013 AC-1 to AC-5, AC-7 (S5-A2): confident digital values go to the charts as `auto_accepted`; everything else waits as `pending`; thresholds come from thresholds.json only.
// Module under test: packages/core/src/extraction/route.ts: `routeValue(input, thresholds?) -> { verification_status, origin, chart_eligible }`,
//   input { origin 'parser' | 'gemini_nano', source 'digital' | 'embedded-ocr' | 'ocr', confidence, marker_code | null, unit_recognised, plausible? }, `parseThresholds(raw) -> Thresholds`
//   (a file that is missing or invalid reads as all-null), and thresholds.json `{ version: string, autoAccept: { digital, 'embedded-ocr', ocr }: number | null, ... }`; the composite `extractValues` of extract.ts
//   for the WBC case. Contract: docs/testing/s5/S5-A2.md. OD-006 (19 Dec 2026): only confident values from digital PDFs are auto-accepted.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractValues } from '../src/extraction/extract.ts';
import { parseThresholds, routeValue, type RoutingInput, type Thresholds } from '../src/extraction/route.ts';
import shipped from '../src/extraction/thresholds.json' with { type: 'json' };
import { cells, pageOf } from './helpers/page.ts';

const T = (digital: number | null, ocr: number | null = null): Thresholds => ({ version: 'test', autoAccept: { digital, 'embedded-ocr': ocr, ocr } });
const base: RoutingInput = { origin: 'parser', source: 'digital', confidence: 0.9, marker_code: 'TG', unit_recognised: true, hold: null };

describe('STORY-013 AC-1 and AC-2 the threshold decides', () => {
  it('STORY-013 AC-1 a digital parser value at or above the digital threshold is auto_accepted, origin parser, and chart eligible with no person\'s action', () => {
    for (const confidence of [0.8, 0.85, 0.99, 1]) expect(routeValue({ ...base, confidence }, T(0.8))).toEqual({ verification_status: 'auto_accepted', origin: 'parser', chart_eligible: true });
  });

  it('STORY-013 AC-2 a value below the threshold is pending and not chart eligible', () => {
    for (const confidence of [0, 0.5, 0.79, 0.7999]) expect(routeValue({ ...base, confidence }, T(0.8))).toEqual({ verification_status: 'pending', origin: 'parser', chart_eligible: false });
  });

  it('STORY-013 AC-1/2 the answer follows the threshold: the same value is accepted at one threshold and pending at a higher one', () => {
    expect(routeValue({ ...base, confidence: 0.9 }, T(0.9)).verification_status).toBe('auto_accepted');
    expect(routeValue({ ...base, confidence: 0.9 }, T(0.91)).verification_status).toBe('pending');
    expect(routeValue({ ...base, confidence: 0.4 }, T(0.3)).verification_status).toBe('auto_accepted');
  });

  it('STORY-013 AC-1/2 only two statuses come out of routing, never confirmed or rejected, and chart eligibility is exactly "auto_accepted"', () => {
    for (const confidence of [0, 0.3, 0.6, 0.9, 1]) for (const source of ['digital', 'embedded-ocr', 'ocr'] as const) for (const origin of ['parser', 'gemini_nano'] as const) {
      const r = routeValue({ ...base, confidence, source, origin }, T(0.5, 0.5));
      expect(['auto_accepted', 'pending']).toContain(r.verification_status);
      expect(r.chart_eligible).toBe(r.verification_status === 'auto_accepted');
      expect(r.origin).toBe(origin);
    }
  });
});

describe('STORY-013 AC-3, AC-4, AC-5 what is never auto-accepted, whatever the score', () => {
  it('STORY-013 AC-3 a value from OCR (a scan or a photo, or an embedded OCR layer) is pending regardless of score, even with a threshold set for it', () => {
    for (const source of ['ocr', 'embedded-ocr'] as const) for (const confidence of [0.5, 0.99, 1]) {
      expect(routeValue({ ...base, source, confidence }, T(0.1, 0.1)), `${source} ${confidence}`).toEqual({ verification_status: 'pending', origin: 'parser', chart_eligible: false });
    }
  });

  it('STORY-013 AC-4 a value suggested by Gemini Nano is pending regardless of score', () => {
    for (const confidence of [0.5, 1]) expect(routeValue({ ...base, origin: 'gemini_nano', confidence }, T(0.1))).toEqual({ verification_status: 'pending', origin: 'gemini_nano', chart_eligible: false });
    expect(routeValue({ ...base, origin: 'gemini_nano', source: 'ocr', confidence: 1 }, T(0.1, 0.1)).verification_status).toBe('pending');
  });

  it('STORY-013 AC-5 a value with marker_code null, or an unrecognised unit, is pending regardless of score', () => {
    expect(routeValue({ ...base, marker_code: null, confidence: 1 }, T(0.1)).verification_status).toBe('pending');
    expect(routeValue({ ...base, unit_recognised: false, confidence: 1 }, T(0.1)).verification_status).toBe('pending');
    expect(routeValue({ ...base, marker_code: null, unit_recognised: false, confidence: 1 }, T(0)).verification_status).toBe('pending');
  });

  it('STORY-013 (DOCUMENT_PIPELINE 6.5 and 9.2) an implausible value is never auto-accepted', () => {
    expect(routeValue({ ...base, plausible: false, confidence: 1 }, T(0.1)).verification_status).toBe('pending');
    expect(routeValue({ ...base, plausible: true, confidence: 1 }, T(0.1)).verification_status).toBe('auto_accepted');
  });

  it('STORY-013 a confidence that is not a number (NaN, undefined) is never auto-accepted', () => {
    for (const confidence of [Number.NaN, undefined as unknown as number, null as unknown as number]) expect(routeValue({ ...base, confidence }, T(0)).verification_status).toBe('pending');
  });
});

describe('STORY-013 AC-7 the threshold file is the only source', () => {
  it('STORY-013 AC-7 the shipped thresholds.json has a version, numbers only at autoAccept.digital, autoAcceptMaxErrorRate (O1, 22 Dec 2026) and the blank-pages-only removal rule, and nothing for scans or photos', () => {
    expect(typeof (shipped as { version: unknown }).version).toBe('string');
    const numbers: string[] = [];
    (function walk(v: unknown, path: string) { if (typeof v === 'number') numbers.push(path); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`); })(shipped, '');
    expect(numbers.sort()).toEqual(['.autoAccept.digital', '.autoAcceptMaxErrorRate', '.removal.maxRemovedFraction', '.removal.minSignals', '.removal.removalRateTarget']);
    const s = shipped as unknown as { autoAccept: Record<string, number | null>; removal: Record<string, unknown> };
    expect(s.autoAccept.digital!, 'a floor lowered to 0 must not pass').toBeGreaterThanOrEqual(0.99);
    expect(typeof (shipped as { autoAcceptMaxErrorRate?: unknown }).autoAcceptMaxErrorRate).toBe('number');
    expect(s.autoAccept['embedded-ocr']).toBeNull();
    expect(s.autoAccept.ocr).toBeNull();
    expect(s.removal).toEqual({ blankOnly: true, blankInkMax: null, blankTextItemsMax: null, graphAreaMin: null, graphTextItemsMax: null, minSignals: 2, maxRemovedFraction: 0.5, removalRateTarget: 0.5 });
    expect(Object.keys((shipped as { autoAccept: object }).autoAccept).sort()).toEqual(['digital', 'embedded-ocr', 'ocr']);
  });

  it('STORY-013 AC-7 with null thresholds (a missing or invalid file), every value goes to review, even a perfect one', () => {
    for (const confidence of [0, 0.5, 1]) expect(routeValue({ ...base, confidence }, parseThresholds(null))).toEqual({ verification_status: 'pending', origin: 'parser', chart_eligible: false });
    const page = pageOf([cells('Total Cholesterol', '212', 'mg/dL', '< 200', 'H')]);
    expect(extractValues([page], { thresholds: parseThresholds(null) }).map((v) => v.verification_status)).toEqual(['pending']);
  });

  it('STORY-013 edge: a threshold file that is missing, null, empty, a string, an array, or has bad numbers reads as all-null: everything pending', () => {
    for (const raw of [undefined, null, {}, 'x', 42, [], { version: 1 }, { autoAccept: null }, { autoAccept: { digital: 'high' } }, { autoAccept: { digital: -0.1 } }, { autoAccept: { digital: 1.5 } }, { autoAccept: { digital: Number.NaN } }, { autoAccept: { digital: '0.5' } }]) {
      const cfg = parseThresholds(typeof raw === 'object' && raw !== null && 'autoAccept' in raw ? { version: 'x', autoAcceptOn: true, ...raw } : raw);
      for (const confidence of [0, 0.5, 1]) expect(routeValue({ ...base, confidence }, cfg).verification_status, JSON.stringify(raw)).toBe('pending');
    }
  });

  it('STORY-013 AC-7 a valid file is read as written: a digital threshold of 0.8 accepts 0.8 and not 0.79', () => {
    const cfg = parseThresholds({ version: 'x', autoAcceptOn: true, autoAccept: { digital: 0.8, 'embedded-ocr': null, ocr: null } });
    expect(routeValue({ ...base, confidence: 0.8 }, cfg).verification_status).toBe('auto_accepted');
    expect(routeValue({ ...base, confidence: 0.79 }, cfg).verification_status).toBe('pending');
  });

  it('STORY-013 AC-7 route.ts holds no threshold number: it reads thresholds.json and has no numeric literal but 0 and 1, and the extraction source has no auto-accept constant', () => {
    const dir = new URL('../src/extraction/', import.meta.url).pathname;
    const route = readFileSync(`${dir}route.ts`, 'utf8');
    expect(route).toMatch(/thresholds\.json/);
    const code = route.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g, '""');
    const literals = [...code.matchAll(/(?<![\w.])\d+(?:\.\d+)?(?![\w.])/g)].map((m) => m[0]).filter((n) => n !== '0' && n !== '1');
    expect(literals).toEqual([]);
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts') && x !== 'route.ts')) {
      expect(readFileSync(`${dir}${f}`, 'utf8'), f).not.toMatch(/auto_?accept\w*\s*[:=]\s*0?\.\d/i);
    }
  });
});

describe('STORY-013 carry-over from the clinical review of S5-A1: WBC in thousands with /cumm goes to review', () => {
  // dictionary rule wbc-unit-magnitude: "Value 4-11 with 10^3/uL or 10^9/L unit is x1000; value in thousands with /cumm unit is invalid and goes to review."
  const run = (value: string, unit: string, cfg = T(0.01)) => extractValues([pageOf([cells('WBC', value, unit)])], { thresholds: cfg, source: 'digital' });

  it.each(['4', '7.5', '11'])('STORY-013 WBC %s /cumm (a value in thousands with the unit of whole cells) is pending, with the confidence still high enough that only the rule keeps it from the charts', (value) => {
    const [v] = run(value, '/cumm');
    expect(v).toMatchObject({ marker_code: 'WBC', value_original: value, unit_original: '/cumm', verification_status: 'pending', chart_eligible: false });
    expect(v!.confidence, 'a threshold of 0.01 would let any plausible value through').toBeGreaterThan(0.01);
  });

  it('STORY-013 WBC 7500 /cumm is an ordinary count and is auto-accepted at the same threshold; WBC 7.5 in 10^3/uL (x1000, from the dictionary) too', () => {
    expect(run('7500', '/cumm')[0]).toMatchObject({ verification_status: 'auto_accepted', chart_eligible: true });
    const k = run('7.5', '10^3/uL')[0]!;
    expect(k.verification_status).toBe('auto_accepted');
    expect(k.value_normalised).toBeCloseTo(7500, 6);
  });

  it('STORY-013 the implausible one scores lower than the same value printed plausibly, so it ranks below it in the review list', () => {
    expect(run('7.5', '/cumm')[0]!.confidence).toBeLessThan(run('7500', '/cumm')[0]!.confidence);
  });
});
