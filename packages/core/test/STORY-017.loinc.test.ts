// STORY-017 AC-5 (S5-A1): the LOINC code of a value is the one the dictionary lists for its marker; a marker the dictionary does not know gets none; no code is written in the source.
// Module under test: packages/core/src/extraction/units.ts, `normaliseValue({markerCode, value, unit}).loinc`. Contract: docs/testing/s5/S5-A1.md.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normaliseValue } from '../src/extraction/units.ts';
import { entries } from './helpers/dictionary.ts';

const SRC = new URL('../src/extraction/', import.meta.url).pathname;
const canonicalUnit = (e: (typeof entries)[number]) => (e.accepted_units.find((u) => u.factor_to_canonical === 1 && /^canonical/.test(u.derivation)) ?? e.accepted_units[0]!).unit;

describe('STORY-017 AC-5 LOINC codes', () => {
  it('STORY-017 AC-5 every marker\'s value carries the first LOINC code the dictionary lists for it', () => {
    const bad: string[] = [];
    for (const e of entries) {
      const r = normaliseValue({ markerCode: e.code, value: '5', unit: canonicalUnit(e) });
      const want = e.loinc[0]?.code ?? null; // STORY-123: a few tests have no sourced code
      if (r.loinc !== want) bad.push(`${e.code}: ${r.loinc} want ${want}`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-017 AC-5 the code is attached also when the unit is unrecognised or the value is not a number (the marker is known; only the conversion is not)', () => {
    for (const e of entries) {
      expect(normaliseValue({ markerCode: e.code, value: '5', unit: 'furlongs' }).loinc, e.code).toBe(e.loinc[0]?.code ?? null);
      expect(normaliseValue({ markerCode: e.code, value: 'Nil', unit: null }).loinc, e.code).toBe(e.loinc[0]?.code ?? null);
    }
  });

  it('STORY-017 AC-5 total 25-OH vitamin D carries 62292-8, the code DICTIONARY_NOTES lists first (1989-3 is D3 only, with a warning)', () => {
    expect(normaliseValue({ markerCode: 'VITD_25OH', value: '30', unit: 'ng/mL' }).loinc).toBe('62292-8');
    expect(normaliseValue({ markerCode: 'VITD3_25OH', value: '30', unit: 'ng/mL' }).loinc).not.toBe('62292-8');
  });

  it('STORY-017 AC-5 a marker code the dictionary does not have carries no LOINC code, and nothing is invented', () => {
    for (const code of ['NOT_A_MARKER', '', 'chol_total', 'CHOL_TOTAL ']) expect(normaliseValue({ markerCode: code, value: '5', unit: 'mg/dL' }).loinc, JSON.stringify(code)).toBeNull();
  });

  it('STORY-017 AC-5 the extraction source holds no LOINC code literal: the codes come from the dictionary file only', () => {
    const files = readdirSync(SRC).filter((f) => f.endsWith('.ts'));
    expect(files).toEqual(expect.arrayContaining(['matching.ts', 'units.ts', 'context.ts']));
    for (const f of files) expect(readFileSync(join(SRC, f), 'utf8'), f).not.toMatch(/['"`]\d{3,7}-\d['"`]/);
  });
});
