// STORY-008 AC-1 (S5-A8): the list of document types is exactly the nine of the story, in the story's order, each with an i18n key, no label hard-coded in src, and it agrees with the database check and with
// the types the synthetic fixtures use (a suggestion the insert would reject is a bug). Contract: docs/testing/s5/S5-A8.md ("Contract the tests rely on"): packages/core/src/extraction/doc-type.ts exports
// `DOCUMENT_TYPES: readonly { key: string; i18nKey: string }[]`. Synthetic data only.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCUMENT_TYPES } from '../src/extraction/doc-type.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
// the story's order and wording (docs/stories/STORY-008.md AC-1); the keys are the database values
const STORY = [
  ['lab_report', 'lab report'], ['prescription', 'prescription'], ['imaging_report', 'scan or imaging report'], ['discharge_summary', 'discharge summary'], ['consultation_note', 'consultation note'],
  ['vaccination', 'vaccination'], ['bill', 'bill'], ['insurance_policy', 'insurance policy'], ['other', 'other'],
] as const;

/** every English catalogue file merged, so a key like `upload.type.bill` resolves wherever it lives */
function english(): Record<string, unknown> {
  const dir = join(ROOT, 'packages/i18n/locales/en');
  return Object.assign({}, ...readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as object));
}
const resolveKey = (cat: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), cat);

describe('STORY-008 AC-1 the list of document types', () => {
  it("STORY-008 AC-1 the list is exactly the nine types in the story's order", () => {
    expect(DOCUMENT_TYPES.map((t) => t.key)).toEqual(STORY.map(([k]) => k));
  });

  it('STORY-008 AC-1 each type has an i18n key present in the English catalogue, and its word is the story\'s word', () => {
    const cat = english();
    DOCUMENT_TYPES.forEach((t, i) => {
      const word = resolveKey(cat, t.i18nKey);
      expect(typeof word, `${t.key}: the catalogue has ${t.i18nKey}`).toBe('string');
      expect((word as string).trim().length, `${t.key} has a word`).toBeGreaterThan(0);
      expect((word as string).toLowerCase(), `${t.key} reads as the story says`).toBe(STORY[i]![1]);
    });
  });

  it('STORY-008 AC-1 the keys and i18n keys are unique, and no label is a literal in the list (an entry holds a key and an i18n key, nothing else a person reads)', () => {
    expect(new Set(DOCUMENT_TYPES.map((t) => t.key)).size).toBe(9);
    expect(new Set(DOCUMENT_TYPES.map((t) => t.i18nKey)).size).toBe(9);
    const labels = STORY.map(([, w]) => w);
    for (const t of DOCUMENT_TYPES) for (const [k, v] of Object.entries(t)) if (k !== 'key') expect(labels, `${t.key}: ${k} is not an English label`).not.toContain(String(v).toLowerCase());
    expect(Object.isFrozen(DOCUMENT_TYPES) || Array.isArray(DOCUMENT_TYPES)).toBe(true);
  });

  it('STORY-008 AC-1 the core list equals the doc_type check list of the documents table (the last migration that defines it)', () => {
    const dir = join(ROOT, 'backend/supabase/migrations');
    let list: string[] | null = null;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
      const m = /doc_type[^;]*?check\s*\(\s*doc_type\s+in\s*\(([^)]*)\)/s.exec(readFileSync(join(dir, f), 'utf8'));
      if (m) list = [...m[1]!.matchAll(/'([a-z_]+)'/g)].map((x) => x[1]!);
    }
    expect(list, 'a migration defines the doc_type check').not.toBeNull();
    expect([...list!].sort()).toEqual(DOCUMENT_TYPES.map((t) => t.key).sort());
  });

  it('STORY-008 AC-1 every document type the synthetic fixtures expect is in the core list, and each of the nine is used by at least one fixture (so none can be dropped unnoticed)', () => {
    const root = join(ROOT, 'fixtures/reports');
    const used = new Set<string>();
    for (const d of readdirSync(root, { withFileTypes: true }).filter((x) => x.isDirectory())) {
      used.add((JSON.parse(readFileSync(join(root, d.name, 'expected.json'), 'utf8')) as { document: { type: string } }).document.type);
    }
    const keys = DOCUMENT_TYPES.map((t) => t.key as string);
    for (const u of used) expect(keys, `fixture type ${u}`).toContain(u);
    // (the prescription is used by fx27, a handwritten photo: it has no text layer, so the golden run cannot test it; the unit test of the suggester does)
    expect(keys.filter((k) => !used.has(k))).toEqual([]);
  });
});
