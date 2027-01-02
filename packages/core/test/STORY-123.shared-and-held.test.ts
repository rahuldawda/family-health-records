// STORY-123 (asked for by the qa-lead, 1 Jan 2027): every name two tests print is decided by its unit or its section and by nothing else, and the added tests without a unit are not accepted on their
// name and number. Synthetic numbers only.
import { describe, expect, it } from 'vitest';
import { holdReason } from '../src/extraction/auto-accept-gate.ts';
import { matchMarker } from '../src/extraction/matching.ts';
import { routeValue } from '../src/extraction/route.ts';
import { foldUnit } from '../src/extraction/units.ts';
import { byCode, collisions, dict, entries, key, vocabulary } from './helpers/dictionary.ts';

const unitsOf = (c: string): string[] => byCode.get(c)!.accepted_units.map((u) => u.unit);
/** The units of `c` that no other of `codes` accepts. */
const ownUnits = (c: string, codes: string[]): string[] => unitsOf(c).filter((u) => foldUnit(u) !== '' && !codes.some((d) => d !== c && unitsOf(d).some((w) => foldUnit(w) === foldUnit(u))));

describe('STORY-123 the 57 names that two tests print', () => {
  it('STORY-123 there are 57, each printed by exactly two tests, and none is matched without a unit or a section', () => {
    expect(collisions).toHaveLength(57);
    for (const n of collisions) {
      expect(vocabulary.get(n)!.size, n).toBe(2);
      expect(matchMarker(n).marker_code, n).toBeNull();
    }
  });

  it('STORY-123 a unit only one of the two accepts never gives the other one', () => {
    const bad: string[] = []; let asked = 0;
    for (const n of collisions) { const codes = [...vocabulary.get(n)!]; for (const c of codes) for (const unit of ownUnits(c, codes)) {
      asked++;
      const got = matchMarker(n, { unit }).marker_code;
      if (got !== null && got !== c) bad.push(`${n} in ${unit}: ${got}, want ${c}`);
    } }
    expect(asked).toBeGreaterThan(400);
    expect(bad).toEqual([]);
  });

  it('STORY-123 each of the two tests of a name is reached: by every unit of its own, or by every section a rule names for it', () => {
    const rules = dict.context_rules ?? [];
    const bad: string[] = []; const by = { unit: 0, section: 0 };
    for (const n of collisions) { const codes = [...vocabulary.get(n)!]; for (const c of codes) {
      const ruled = rules.filter((r) => r.names.map(key).includes(n));
      const sections = ruled.filter((r) => r.target === c).flatMap((r) => r.section_any ?? []);
      if (ruled.length > 0) {
        by.section++;
        if (sections.length === 0) bad.push(`${n}: no section for ${c}`);
        for (const section of sections) { const got = matchMarker(n, { section, unit: unitsOf(c)[0]! }).marker_code; if (got !== c) bad.push(`${n} under ${section}: ${got}, want ${c}`); }
      } else {
        by.unit++;
        const own = ownUnits(c, codes);
        if (own.length === 0) bad.push(`${n}: no unit of its own for ${c}`);
        for (const unit of own) { const got = matchMarker(n, { unit }).marker_code; if (got !== c) bad.push(`${n} in ${unit}: ${got}, want ${c}`); }
      }
    } }
    expect(bad).toEqual([]);
    expect(by.section).toBeGreaterThan(0);
    expect(by.unit + by.section).toBe(114);
  });
});

describe('STORY-123 the added tests without a unit', () => {
  const unitless = entries.slice(56).filter((e) => (e as unknown as { unitless?: boolean }).unitless === true).map((e) => e.code);
  const open = { version: 'test', autoAccept: { digital: 0, 'embedded-ocr': 0, ocr: 0 } };
  const sure = { origin: 'parser', source: 'digital', confidence: 1, unit_recognised: true, plausible: true, hold: null } as const;

  it('STORY-123 none of the 47 is accepted automatically, at any floor, and each has a hold reason', () => {
    expect(unitless).toHaveLength(47);
    for (const code of unitless) {
      expect(routeValue({ ...sure, marker_code: code }, open).verification_status, code).toBe('pending');
      expect(holdReason({ marker_code: code, unit_recognised: true, value_text: '6.0', label: 'x', unit_text: null }), code).not.toBeNull();
    }
  });
});
