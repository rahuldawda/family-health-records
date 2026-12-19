// Marker dictionary v0 (clinical-data-specialist; schema in docs/clinical/DICTIONARY_NOTES.md).
// The JSON is the source of truth; this module only types it and offers a lookup by code.
import dictionary from './dictionary-v0.json' with { type: 'json' };

export interface MarkerEntry {
  code: string;
  name: string;
  tier: 'core' | 'lookalike';
  canonical_unit: string | null;
  [field: string]: unknown;
}

export interface MarkerDictionary {
  schema_version: string;
  dictionary_version: string;
  entries: MarkerEntry[];
  [field: string]: unknown;
}

export const markerDictionary = dictionary as unknown as MarkerDictionary;

const byCode = new Map(markerDictionary.entries.map((m) => [m.code, m] as const));

export function getMarker(code: string): MarkerEntry | undefined {
  return byCode.get(code);
}

export function markerCodes(): string[] {
  return [...byCode.keys()];
}
