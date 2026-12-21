// STORY-018 AC-4 (S5-A1): the context rules of the dictionary are well formed: each names the labels it decides, its section or specimen triggers, its target marker and a citation.
// The rules are the new top-level array `context_rules` of packages/core/src/markers/dictionary-v0.json, written by the clinical-data-specialist (the entries' own typed `context_rules` stay as they are):
//   { id, names: [bare labels], section_any?: [header phrases], specimen_any?: [specimens], target: marker code, review?: true, sources: [registry ids], description }
// Contract: docs/testing/s5/S5-A1.md.
import { describe, expect, it } from 'vitest';
import { byCode, dict, entries, key } from './helpers/dictionary.ts';

const rules = dict.context_rules ?? [];
const sources = new Set(Object.keys(dict.sources));
const words = (s: string) => key(s);
const contains = (hay: string, needle: string) => ` ${words(hay)} `.includes(` ${words(needle)} `) || ` ${words(needle)} `.includes(` ${words(hay)} `);

describe('STORY-018 AC-4 the context rules', () => {
  it('STORY-018 AC-4 the dictionary has context rules, with unique ids', () => {
    expect(rules.length).toBeGreaterThanOrEqual(4);
    expect(new Set(rules.map((r) => r.id)).size).toBe(rules.length);
    for (const r of rules) expect(r.id, 'id').toMatch(/^[a-z0-9][a-z0-9-]*$/);
  });

  it('STORY-018 AC-4 each rule names the labels it decides (non-empty, no label empty once normalised)', () => {
    for (const r of rules) {
      expect(Array.isArray(r.names) && r.names.length > 0, `${r.id}: names`).toBe(true);
      for (const n of r.names) expect(typeof n === 'string' && words(n).length > 0, `${r.id}: ${JSON.stringify(n)}`).toBe(true);
    }
  });

  it('STORY-018 AC-4 each rule names its triggers: at least one section phrase or one specimen, each a non-empty string', () => {
    for (const r of rules) {
      const sec = r.section_any ?? []; const spec = r.specimen_any ?? [];
      expect(sec.length + spec.length, `${r.id}: no trigger`).toBeGreaterThan(0);
      for (const t of [...sec, ...spec]) expect(typeof t === 'string' && words(t).length > 0, `${r.id}: ${JSON.stringify(t)}`).toBe(true);
    }
  });

  it('STORY-018 AC-4 each rule names its target marker, and the target exists in the dictionary', () => {
    for (const r of rules) expect(byCode.has(r.target), `${r.id}: target ${r.target}`).toBe(true);
  });

  it('STORY-018 AC-4 each rule has a citation: sources that exist in the dictionary\'s registry, and a description', () => {
    for (const r of rules) {
      expect(r.sources?.length, `${r.id}: sources`).toBeGreaterThan(0);
      for (const s of r.sources) expect(sources.has(s), `${r.id}: unknown source ${s}`).toBe(true);
      expect(r.description?.trim().length, `${r.id}: description`).toBeGreaterThan(0);
    }
  });

  it('STORY-018 AC-4 a rule\'s triggers are the target\'s own: each section phrase is a panel, a panel-header boost, a name or a synonym of the target, and each specimen is one of its specimens', () => {
    const bad: string[] = [];
    for (const r of rules) {
      const t = byCode.get(r.target)!;
      const known = [...t.panels, t.name, ...t.synonyms, ...t.abbreviations, ...t.context_rules.filter((c) => c.type === 'boost_by_panel_header').flatMap((c) => c.headers ?? [])];
      for (const p of r.section_any ?? []) if (!known.some((k) => contains(k, p))) bad.push(`${r.id}: section "${p}" is not a panel, header or name of ${r.target}`);
      const specs = t.specimen.flatMap((s) => s.split('/').map(words));
      for (const s of r.specimen_any ?? []) if (!words(s).split(' ').some((w) => specs.includes(w)) && !specs.includes(words(s))) bad.push(`${r.id}: specimen "${s}" is not a specimen of ${r.target}`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-018 AC-4 two rules for the same label with the same trigger never disagree on the target', () => {
    const bad: string[] = [];
    for (let i = 0; i < rules.length; i++) for (let j = i + 1; j < rules.length; j++) {
      const a = rules[i]!; const b = rules[j]!;
      if (a.target === b.target) continue;
      const sharedName = a.names.some((n) => b.names.map(words).includes(words(n)));
      if (!sharedName) continue;
      const shareSection = (a.section_any ?? []).some((p) => (b.section_any ?? []).some((q) => words(p) === words(q)));
      const shareSpecimen = (a.specimen_any ?? []).some((p) => (b.specimen_any ?? []).some((q) => words(p) === words(q)));
      if (shareSection || shareSpecimen) bad.push(`${a.id} and ${b.id} decide the same label on the same trigger for ${a.target} and ${b.target}`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-018 AC-4 the labels the rules decide are labels some marker prints (a rule cannot be about a name nobody uses)', () => {
    const printed = new Set(entries.flatMap((e) => [e.name, ...e.synonyms, ...e.abbreviations, ...e.misspellings].map(words)));
    for (const r of rules) for (const n of r.names) expect(printed.has(words(n)), `${r.id}: ${n}`).toBe(true);
    const bare = new Set(rules.flatMap((r) => r.names.map(words)));
    expect(['glucose', 'protein'].every((n) => bare.has(n)), 'the story\'s two examples, Glucose and Protein, are decided by rules').toBe(true);
  });
});
