import { describe, expect, it } from 'vitest';
import { getMarker, markerCodes, markerDictionary } from '../src/index.ts';

describe('STORY-016 marker dictionary is packaged in core', () => {
  it('STORY-016 STORY-123 loads dictionary v0 with 312 entries, 299 of them core (56 and 40 before STORY-123)', () => {
    expect(markerDictionary.dictionary_version).toBe('v0');
    expect(markerDictionary.entries).toHaveLength(312);
    expect(markerDictionary.entries.filter((e) => e.tier === 'core')).toHaveLength(299);
  });

  it('STORY-016 marker codes are unique and look up by code', () => {
    const codes = markerCodes();
    expect(new Set(codes).size).toBe(codes.length);
    expect(getMarker('CHOL_TOTAL')?.canonical_unit).toBe('mg/dL');
    expect(getMarker('NOT_A_MARKER')).toBeUndefined();
  });
});
