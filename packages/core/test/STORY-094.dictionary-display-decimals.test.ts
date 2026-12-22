// STORY-094 AC1 (S5-B6, core): the dictionary field `display_decimals` and its source list, added by 39b9dd7 (the STORY-016 schema test is protected, so this is a new file). Plan: docs/testing/s5/S5-B6.md.
// Rule (conventions.display_decimals in packages/core/src/markers/dictionary-v0.json): an optional integer 0..4 on an entry; round half away from zero; present only where a published source states the precision;
// `display_decimals_src` lists the source ids; an entry without the field lists the gap in `unverified`.
import { describe, expect, it } from 'vitest';
import { dict, entries } from './helpers/dictionary.ts';

type E = (typeof entries)[number] & { display_decimals?: unknown; display_decimals_src?: unknown };
const all = entries as E[];
const withField = all.filter((e) => 'display_decimals' in e || 'display_decimals_src' in e);
/** The only markers allowed to have the field today. A second marker is added to this list by the qa-lead with the clinical-data-specialist's source. */
const ALLOWED_WITH_FIELD = ['HBA1C'];

describe('STORY-094 the display_decimals field of the dictionary', () => {
  it('STORY-094 the dictionary has entries (so the checks below cannot pass by finding none)', () => expect(all.length).toBeGreaterThanOrEqual(50));
  it('STORY-094 display_decimals, where present, is an integer from 0 to 4', () => {
    for (const e of withField) {
      const v = e.display_decimals;
      expect(typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 4, `${e.code}: ${String(v)}`).toBe(true);
    }
  });
  it('STORY-094 display_decimals and display_decimals_src come together, and the source list is a non-empty list of ids that exist in sources', () => {
    for (const e of withField) {
      expect('display_decimals' in e, `${e.code} has a source list but no decimals`).toBe(true);
      expect(Array.isArray(e.display_decimals_src) && (e.display_decimals_src as unknown[]).length > 0, `${e.code} has decimals but no source list`).toBe(true);
      for (const id of e.display_decimals_src as string[]) expect(Object.keys(dict.sources), `${e.code}: source ${id}`).toContain(id);
    }
  });
  it('STORY-094 every entry WITHOUT display_decimals lists the gap in unverified, as a string that starts "display_decimals:"', () => {
    for (const e of all.filter((x) => !('display_decimals' in x))) expect(e.unverified.some((u) => u.startsWith('display_decimals:')), e.code).toBe(true);
  });
  it('STORY-094 an entry WITH display_decimals does not list that gap any more', () => {
    for (const e of withField) expect(e.unverified.some((u) => u.startsWith('display_decimals:')), e.code).toBe(false);
  });
  it('STORY-094 only the listed markers have the field today; HbA1c is in percent with one decimal and the source HBA1C_CONSENSUS', () => {
    expect(withField.map((e) => e.code).sort()).toEqual(ALLOWED_WITH_FIELD);
    const h = all.find((e) => e.code === 'HBA1C')!;
    expect(h.canonical_unit).toBe('%');
    expect(h.display_decimals).toBe(1);
    expect(h.display_decimals_src).toEqual(['HBA1C_CONSENSUS']);
  });
  it('STORY-094 the convention text exists and states the rounding rule and the fallback', () => {
    const t = String((dict.conventions as Record<string, unknown>).display_decimals ?? '');
    expect(t).toMatch(/half away from zero/i);
    expect(t).toMatch(/falls back|fall back|report printed/i);
  });
});
