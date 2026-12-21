// STORY-017 AC-4 (S5-A1): printed unit spellings are recognised as one unit only where the dictionary lists them as equivalent for that marker.
// Module under test: packages/core/src/extraction/units.ts, `parseUnit(rawUnit, markerCode) -> the unit string as the dictionary lists it, or null`. Contract: docs/testing/s5/S5-A1.md.
// Decision for the clinical-data-specialist (qa-lead's reading): spellings that differ from a listed unit only by letter case, spaces or the micro sign are the same listed unit
// ("mg/dl", "MG/DL" and "mg/dL"; "mg %" and "mg%"). Nothing else is folded: "mg per dl" is listed nowhere, "mg/L" is not "mg/dL".
import { describe, expect, it } from 'vitest';
import { parseUnit } from '../src/extraction/units.ts';
import { entries } from './helpers/dictionary.ts';

describe('STORY-017 AC-4 unit spellings', () => {
  it.each([['mg/dL', 'mg/dL'], ['mg/dl', 'mg/dL'], ['MG/DL', 'mg/dL'], ['mg / dL', 'mg/dL'], ['mg %', 'mg%'], ['mg%', 'mg%'], ['mg/100ml', 'mg/100ml'], ['mg/100 ml', 'mg/100ml']])(
    'STORY-017 AC-4 "%s" on fasting glucose is the listed unit "%s"', (raw, want) => { expect(parseUnit(raw, 'GLU_FASTING')).toBe(want); });

  it('STORY-017 AC-4 "mg per dl" is recognised for no marker: the dictionary lists it nowhere', () => {
    for (const e of entries) expect(parseUnit('mg per dl', e.code), e.code).toBeNull();
  });

  it('STORY-017 AC-4 "mg %" is recognised only for the markers whose entry lists "mg%" (fasting glucose yes, triglycerides no)', () => {
    for (const e of entries) {
      const listed = e.accepted_units.some((u) => u.unit === 'mg%');
      expect(parseUnit('mg %', e.code) !== null, `${e.code} lists mg%: ${listed}`).toBe(listed);
    }
    expect(parseUnit('mg %', 'TG')).toBeNull();
  });

  it('STORY-017 AC-4 "mg/dl" is recognised for the markers that list mg/dL, and for no other unit-by-case accident', () => {
    for (const e of entries) {
      const listed = e.accepted_units.some((u) => u.unit.toLowerCase() === 'mg/dl');
      expect(parseUnit('mg/dl', e.code) !== null, e.code).toBe(listed);
    }
  });

  it('STORY-017 AC-4 every unit the dictionary lists for a marker is recognised for that marker, and means a listed unit with the same factor, in lower and upper case too', () => {
    const bad: string[] = [];
    for (const e of entries) for (const u of e.accepted_units) {
      for (const v of [u.unit, u.unit.toLowerCase(), u.unit.toUpperCase()]) {
        const got = parseUnit(v, e.code);
        const hit = e.accepted_units.find((a) => a.unit === got);
        if (got === null || !hit || hit.factor_to_canonical !== u.factor_to_canonical || hit.formula !== u.formula) bad.push(`${e.code}: "${v}" -> ${got}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('STORY-017 AC-4 units that look alike but differ are not folded together', () => {
    expect(parseUnit('mg/L', 'TG')).toBeNull();
    expect(parseUnit('mg/L', 'GLU_FASTING')).toBeNull();
    expect(parseUnit('ng/dL', 'T3_TOTAL')).toBe('ng/dL');
    expect(parseUnit('ng/mL', 'T3_TOTAL')).toBe('ng/mL');
    expect(parseUnit('ng/dL', 'T3_TOTAL')).not.toBe(parseUnit('ng/mL', 'T3_TOTAL'));
    expect(parseUnit('mmol/L', 'TG')).toBe('mmol/L');
    expect(parseUnit('mmol', 'TG')).toBeNull();
    expect(parseUnit('mol/L', 'TG')).toBeNull();
    expect(parseUnit('g/L', 'HGB')).toBe('g/L');
    expect(parseUnit('g/dL', 'HGB')).toBe('g/dL');
  });

  it('STORY-017 AC-4 the micro sign has two code points and a letter u: all three are the same unit where the dictionary lists the micro form', () => {
    const e = entries.find((x) => x.code === 'T4_TOTAL')!;
    expect(e.accepted_units.map((u) => u.unit)).toContain('µg/dL');
    for (const v of ['µg/dL', 'μg/dL', 'ug/dL']) expect(parseUnit(v, 'T4_TOTAL'), v).not.toBeNull();
  });

  it('STORY-017 AC-4 a unit that is not listed for this marker, an empty unit where none is listed, and an unknown marker are all unrecognised', () => {
    expect(parseUnit('furlongs', 'TG')).toBeNull();
    expect(parseUnit('', 'TG')).toBeNull();
    expect(parseUnit('   ', 'TG')).toBeNull();
    expect(parseUnit('mg/dL', 'NOT_A_MARKER')).toBeNull();
    expect(parseUnit('mmol/L', 'HBA1C')).toBeNull();
  });

  it('STORY-017 edge: an empty unit is recognised where the dictionary lists the empty unit (a unitless result), and nowhere else', () => {
    const listed = entries.filter((e) => e.accepted_units.some((u) => u.unit === '')).map((e) => e.code);
    expect(listed.length).toBeGreaterThan(0);
    for (const e of entries) expect(parseUnit('', e.code) !== null, e.code).toBe(listed.includes(e.code));
  });
});
