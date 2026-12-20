// S5-A1 test helpers (qa-lead): the marker dictionary seen as the tests need it. The dictionary file is the source of truth; nothing here is a medical fact.
import { markerDictionary } from '../../src/markers/index.ts';

export interface Entry {
  code: string; name: string; tier: 'core' | 'lookalike'; canonical_unit: string; value_type: string; specimen: string[]; panels: string[];
  synonyms: string[]; abbreviations: string[]; misspellings: string[];
  accepted_units: { unit: string; factor_to_canonical: number | null; formula?: string; derivation: string; src: string[] }[];
  loinc: { code: string; src: string[] }[];
  context_rules: { id: string; type: string; tokens?: string[]; headers?: string[]; units?: string[]; description: string }[];
  negative_patterns: string[]; sources: string[]; unverified: string[];
}
export const dict = markerDictionary as unknown as { entries: Entry[]; sources: Record<string, unknown>; context_rules?: ContextRule[]; conventions: Record<string, unknown> };
export interface ContextRule { id: string; names: string[]; section_any?: string[]; specimen_any?: string[]; target: string; review?: boolean; sources: string[]; description: string }
export const entries = dict.entries;
export const byCode = new Map(entries.map((e) => [e.code, e] as const));

/** The test's own spelling-insensitive key (lower case, NFKC, micro signs, every run of non-alphanumerics is one space). Used only to find collisions and to build probes. */
export const key = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/[µμ]/g, 'u').replace(/[^a-z0-9]+/g, ' ').trim();
export const namesOf = (e: Entry): string[] => [e.name, ...e.synonyms, ...e.abbreviations, ...e.misspellings];

/** key -> codes that print that name (name, synonym, abbreviation or misspelling) */
export const vocabulary = (() => {
  const m = new Map<string, Set<string>>();
  for (const e of entries) for (const n of namesOf(e)) { const k = key(n); if (k) (m.get(k) ?? m.set(k, new Set()).get(k)!).add(e.code); }
  return m;
})();
/** names (as keys) that more than one marker prints */
export const collisions = [...vocabulary].filter(([, c]) => c.size > 1).map(([k]) => k).sort();

export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
  }
  return d[a.length]![b.length]!;
}
export const hasWord = (label: string, token: string): boolean => new RegExp(`(^|[^a-z0-9])${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`, 'i').test(label);
