// STORY-016 AC-6 (S5-A1): the dictionary file is valid against its schema: unique codes, every name belongs to one marker, every fact has a citation. Reads
// packages/core/src/markers/dictionary-v0.json only (no module under test); schema in docs/clinical/DICTIONARY_NOTES.md. Contract: docs/testing/s5/S5-A1.md.
//
// "Every synonym belongs to exactly one marker" (the story's words) does not hold for dictionary v0: nine names (57 since STORY-123) are printed by two markers (a bare "Glucose" is a blood or a urine test, "Albumin" a
// serum or a urine one, "NEUT", "LYM" and "WBC" a count or a percentage, or blood or urine). They are listed below, so a NEW collision fails this test, and each listed one must be decided by a
// section, a specimen or a unit (STORY-018) and is never matched without one. Clinical-data-specialist to confirm the list.
import { describe, expect, it } from 'vitest';
import { collisions, dict, entries, key, namesOf, vocabulary } from './helpers/dictionary.ts';

// STORY-123: names two tests print in units they do not share ("Monocytes" in % and per uL, "CK-MB" in U/L and ng/mL): the unit decides, and without one the name is not matched
const BY_UNIT_123 = ['baso', 'basophil', 'basophil count', 'basophils', 'ck mb', 'ckmb', 'creatine kinase mb', 'creatine kinase mb ck mb', 'd dimer', 'd dimer quantitative', 'ddimer', 'eos', 'eosinophil',
  'eosinophil count', 'eosinophils', 'erythrocytes', 'fibrin d dimer', 'free psa', 'ig', 'immature granulocytes', 'immature granulocytes ig', 'lipoprotein a', 'lipoprotein a lp a', 'lp a', 'mono', 'monocyte',
  'monocyte count', 'monocytes', 'nrbc', 'nucleated rbc', 'nucleated rbcs', 'nucleated red blood cells', 'nucleated red blood cells nrbc', 'pct', 'pdw', 'plasma d dimer', 'platelet distribution width',
  'platelet distribution width pdw', 'psa free', 'rdw', 'red blood cells', 'red cell distribution width', 'red cell distribution width rdw', 'red cells', 'retic', 'reticulocyte count', 'reticulocytes'];
const KNOWN_COLLISIONS = ['alb', 'albumin', 'albumln', 'bilirubin', 'glucoes', 'glucose', 'lym', 'neut', 'sugar', 'wbc', ...BY_UNIT_123].sort();
// STORY-123: no LOINC code was found in a source that was opened. Exact list: a new one is a decision
const NO_LOINC_123 = ['ACTIVE_B12', 'CLOTTING_TIME', 'EL_CAESIUM', 'EL_URANIUM', 'FAI', 'GLYC_ALBUMIN', 'GREEN_KING', 'MENTZER', 'NLR', 'RDWI', 'URINE_BILE_SALTS', 'URINE_OTHERS'];
const sources = new Set(Object.keys(dict.sources));
const jsRegex = (p: string) => new RegExp(p.replace(/^\(\?i\)/, ''), 'i');
const unitless = /unitless|ordinal|ratio/i;

describe('STORY-016 AC-6 the dictionary file', () => {
  it('STORY-016 AC-6 every marker has a unique, non-empty code, a name, and a tier of core or lookalike', () => {
    const codes = entries.map((e) => e.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const e of entries) {
      expect(e.code, 'code').toMatch(/^[A-Z][A-Z0-9_]*$/);
      expect(e.name.trim().length, `${e.code} name`).toBeGreaterThan(0);
      expect(['core', 'lookalike'], e.code).toContain(e.tier);
    }
  });

  it('STORY-016 AC-6 no name (name, synonym, abbreviation, misspelling) is empty once normalised, and each is a short printed label', () => {
    for (const e of entries) for (const n of namesOf(e)) {
      expect(key(n).length, `${e.code}: ${JSON.stringify(n)}`).toBeGreaterThan(0);
      expect(n.length, `${e.code}: ${n}`).toBeLessThanOrEqual(80);
    }
  });

  it('STORY-016 AC-6 a name belongs to one marker, except the listed collisions (no new one may appear)', () => {
    expect(collisions).toEqual(KNOWN_COLLISIONS);
  });

  it('STORY-016 AC-6 each listed collision has both of its markers named in a context rule (STORY-018) or decidable by unit, so it is never matched bare', () => {
    const ruleNames = new Set((dict.context_rules ?? []).flatMap((r) => r.names.map(key)));
    const unitOnly = new Set(['lym', 'neut', 'wbc', ...BY_UNIT_123]);
    for (const name of KNOWN_COLLISIONS) {
      const codes = [...vocabulary.get(name)!];
      if (unitOnly.has(name)) {
        // the two markers must differ in the units they accept, or the unit cannot decide
        const units = codes.map((c) => new Set(entries.find((e) => e.code === c)!.accepted_units.map((u) => u.unit.toLowerCase())));
        expect([...units[0]!].some((u) => !units[1]!.has(u)), `${name}: ${codes.join(', ')} accept the same units`).toBe(true);
        if (BY_UNIT_123.includes(name)) expect([...units[0]!].filter((u) => units[1]!.has(u)), `${name}: ${codes.join(', ')} share a unit`).toEqual([]);
      } else {
        expect(ruleNames.has(name), `${name} (${codes.join(', ')}) is in no context rule`).toBe(true);
        const targets = new Set((dict.context_rules ?? []).filter((r) => r.names.map(key).includes(name)).map((r) => r.target));
        for (const c of codes) expect(targets.has(c), `${name}: no context rule decides for ${c}`).toBe(true);
      }
    }
  });

  it('STORY-016 AC-6 every fact has a citation: each marker, each unit, each LOINC code names sources that exist in the dictionary\'s source registry', () => {
    const bad: string[] = [];
    for (const e of entries) {
      if (!e.sources?.length || !e.sources.every((s) => sources.has(s))) bad.push(`${e.code}: sources ${JSON.stringify(e.sources)}`);
      for (const u of e.accepted_units) if (!u.src?.length || !u.src.every((s) => sources.has(s))) bad.push(`${e.code}: unit ${u.unit} has no citation`);
      for (const l of e.loinc) if (!l.src?.length || !l.src.every((s) => sources.has(s))) bad.push(`${e.code}: LOINC ${l.code} has no citation`);
      if (!Array.isArray(e.unverified)) bad.push(`${e.code}: no unverified list`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-016 AC-6 every source in the registry has a url, a title and an access date', () => {
    for (const [id, s] of Object.entries(dict.sources as Record<string, { url?: string; title?: string; accessed?: string }>)) {
      expect(s.title?.length, id).toBeGreaterThan(0);
      if (id !== 'AUTHORED') { expect(s.url, id).toMatch(/^https?:\/\//); expect(s.accessed, id).toMatch(/^\d{4}-\d{2}-\d{2}$/); }
    }
  });

  it('STORY-016 AC-6 every LOINC code has the LOINC shape, and no marker lists the same code twice', () => {
    for (const e of entries) {
      const codes = e.loinc.map((l) => l.code);
      if (NO_LOINC_123.includes(e.code)) { expect(codes, e.code).toEqual([]); expect(e.unverified.some((u) => u.startsWith('loinc:')), `${e.code} gives no reason`).toBe(true); continue; }
      expect(codes.length, `${e.code} has no LOINC code`).toBeGreaterThan(0);
      expect(new Set(codes).size, e.code).toBe(codes.length);
      for (const c of codes) expect(c, e.code).toMatch(/^\d{1,7}-\d$/);
    }
  });

  it('STORY-016 AC-6 units: each is listed once per marker, each factor is a positive number or the entry gives a formula, and a numeric marker with a unit lists its canonical unit with factor 1', () => {
    for (const e of entries) {
      const units = e.accepted_units.map((u) => u.unit);
      expect(new Set(units).size, `${e.code} lists a unit twice`).toBe(units.length);
      for (const u of e.accepted_units) {
        if (u.factor_to_canonical === null) expect(u.formula, `${e.code} ${u.unit}`).toMatch(/\S/);
        else { expect(Number.isFinite(u.factor_to_canonical), `${e.code} ${u.unit}`).toBe(true); expect(u.factor_to_canonical, `${e.code} ${u.unit}`).toBeGreaterThan(0); }
      }
      if (e.value_type === 'numeric' && !unitless.test(e.canonical_unit)) {
        expect(e.accepted_units.some((u) => u.unit === e.canonical_unit && u.factor_to_canonical === 1), `${e.code}: canonical unit ${e.canonical_unit} is not listed with factor 1`).toBe(true);
      }
    }
  });

  it('STORY-016 AC-6 negative patterns compile, and no marker\'s own names match its own negative patterns (a name the file prints cannot be refused by the same file)', () => {
    const bad: string[] = [];
    for (const e of entries) for (const p of e.negative_patterns) {
      let re: RegExp;
      try { re = jsRegex(p); } catch { bad.push(`${e.code}: ${p} does not compile`); continue; }
      for (const n of namesOf(e)) if (re.test(n)) bad.push(`${e.code}: "${n}" matches its own ${p}`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-016 AC-6 context rules of an entry have an id unique in the file, a known type, and tokens, headers or units where the type needs them', () => {
    const ids = new Set<string>();
    const types = new Set(Object.keys((dict.conventions as { context_rule_types: Record<string, string> }).context_rule_types));
    for (const e of entries) for (const r of e.context_rules) {
      expect(ids.has(r.id), `${r.id} is used twice`).toBe(false); ids.add(r.id);
      expect(types.has(r.type), `${r.id}: unknown type ${r.type}`).toBe(true);
      if (r.type === 'require_any_token' || r.type === 'forbid_any_token') expect(r.tokens?.length, r.id).toBeGreaterThan(0);
      if (r.type === 'boost_by_panel_header') expect(r.headers?.length, r.id).toBeGreaterThan(0);
      if (r.type === 'disambiguate_by_unit') expect(r.units?.length, r.id).toBeGreaterThan(0);
      expect(r.description?.trim().length, r.id).toBeGreaterThan(0);
    }
  });
});
