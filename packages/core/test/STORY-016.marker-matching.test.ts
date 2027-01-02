// STORY-016 AC-1 to AC-5 (S5-A1): a printed test name becomes one marker code, different tests never become one, and a guess is never made.
// Module under test: packages/core/src/extraction/matching.ts, `matchMarker(rawName, ctx?) -> { marker_code, review, suggestion, reason }`.
// The dictionary (packages/core/src/markers/dictionary-v0.json) is the only source of names and codes: the sweeps below read it, and the named examples are the ones the story prints.
// Contract: docs/testing/s5/S5-A1.md. Synthetic names only.
import { describe, expect, it } from 'vitest';
import { matchMarker } from '../src/extraction/matching.ts';
import { byCode, collisions, dict, editDistance, entries, hasWord, key, namesOf, vocabulary } from './helpers/dictionary.ts';

const code = (name: string, ctx = {}) => matchMarker(name, ctx).marker_code;
// names that need a section or a unit to be decided: the ones two markers print, the ones the context rules list, and the bare "Protein" of STORY-018 AC-2
const colliding = new Set([...collisions, ...(dict.context_rules ?? []).flatMap((r) => r.names.map(key)), 'protein', 'proteins']);

describe('STORY-016 AC-1 one test, many printings, one code', () => {
  it.each(['TG', 'Triglyceride', 'Triglycerides', 'TRIGLYCERIDES, SERUM'])('STORY-016 AC-1 "%s" is TG', (name) => {
    const r = matchMarker(name);
    expect(r.marker_code).toBe('TG');
    expect(r.review).toBe(false);
  });

  it('STORY-016 AC-1 case, spacing, trailing dots, punctuation and full-width or non-breaking characters do not change the answer, for every name in the dictionary', () => {
    const bad: string[] = [];
    for (const e of entries) for (const n of namesOf(e)) {
      if (colliding.has(key(n))) continue;
      const base = matchMarker(n).marker_code;
      for (const v of [n.toUpperCase(), n.toLowerCase(), `  ${n}  `, `${n}.`, n.replace(/ /g, '\u00a0'), n.replace(/ /g, '   ')]) {
        if (matchMarker(v).marker_code !== base) bad.push(`${e.code}: "${n}" vs "${v}"`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('STORY-016 AC-2 HDL, LDL and total cholesterol never merge', () => {
  it.each([
    ['HDL Cholesterol', 'HDL_C'], ['LDL Cholesterol', 'LDL_C'], ['Total Cholesterol', 'CHOL_TOTAL'], ['Cholesterol', 'CHOL_TOTAL'], ['VLDL', 'VLDL_C'], ['Non-HDL Cholesterol', 'NON_HDL_C'],
    ['HDL Cholestrol', 'HDL_C'],
  ])('STORY-016 AC-2 "%s" is %s', (name, want) => {
    expect(code(name)).toBe(want);
  });

  it('STORY-016 AC-2 HDL, LDL and total cholesterol are three different codes (and VLDL and non-HDL are two more)', () => {
    const codes = ['HDL Cholesterol', 'LDL Cholesterol', 'Total Cholesterol', 'VLDL', 'Non-HDL Cholesterol'].map((n) => code(n));
    expect(new Set(codes).size).toBe(5);
    expect(codes).not.toContain(null);
  });

  it('STORY-016 AC-2 a lipoprotein fraction or the word ratio in a cholesterol label never lets it become total cholesterol', () => {
    for (const label of ['Cholesterol HDL', 'Cholesterol LDL', 'Cholesterol VLDL', 'Cholesterol non-HDL', 'Total Cholesterol / HDL Ratio', 'Cholesterol HDL ratio', 'LDL/HDL Ratio']) {
      expect(code(label), label).not.toBe('CHOL_TOTAL');
    }
  });

  it('STORY-016 AC-2 an HDL label is never LDL or VLDL and the reverse, whatever the spelling (a one-letter change goes to review, not to the other marker)', () => {
    for (const [name, wrong] of [['HDL Cholesterol', ['LDL_C', 'VLDL_C', 'CHOL_TOTAL']], ['LDL Cholesterol', ['HDL_C', 'VLDL_C', 'CHOL_TOTAL']], ['VLDL Cholesterol', ['HDL_C', 'LDL_C', 'CHOL_TOTAL']]] as const) {
      for (const probe of [name, name.toUpperCase(), name.replace('Cholesterol', 'Cholestrol'), name.replace('Cholesterol', 'Chol')]) {
        expect(wrong, `${probe} -> ${code(probe)}`).not.toContain(code(probe));
      }
    }
    // a first letter the OCR or the typist got wrong sits one edit from several markers: unmatched and to review, never moved to one of them
    for (const swapped of ['XDL Cholesterol', 'IDL Cholesterol', 'DL Cholesterol', 'HDX Cholesterol']) {
      expect(code(swapped), swapped).toBeNull();
      expect(matchMarker(swapped).review, swapped).toBe(true);
    }
  });
});

describe('STORY-016 AC-3 vitamin D2, D3 and total 25-OH vitamin D stay apart', () => {
  it('STORY-016 AC-3 D2 and the total are two codes; "25-OH Vitamin D (Total)" is the total', () => {
    expect(code('Vitamin D2')).toBe('VITD2_25OH');
    expect(code('25-OH Vitamin D (Total)')).toBe('VITD_25OH');
  });

  it('STORY-016 AC-3 D3 is a code of its own when the same report prints a D2 row, and then the three are three codes', () => {
    const ctx = { reportNames: ['Vitamin D2', 'Vitamin D3', '25-OH Vitamin D (Total)'] };
    const d3 = matchMarker('Vitamin D3', ctx);
    expect(d3.marker_code).toBe('VITD3_25OH');
    expect(new Set([code('Vitamin D2', ctx), d3.marker_code, code('25-OH Vitamin D (Total)', ctx)]).size).toBe(3);
  });

  it('STORY-016 AC-3 / DICTIONARY_NOTES D1 (kept open, needs clinical confirmation): a lone "Vitamin D3" or "25 OH Vitamin D3" is mapped as the total with a review flag, never silently as D3', () => {
    for (const name of ['Vitamin D3', '25 OH Vitamin D3']) {
      const r = matchMarker(name, { reportNames: [name] });
      expect(r.marker_code, name).toBe('VITD_25OH');
      expect(r.review, name).toBe(true);
    }
  });

  it('STORY-016 AC-3 1,25-dihydroxy vitamin D (calcitriol) is not any of the three', () => {
    for (const label of ['1,25 Dihydroxy Vitamin D', 'Calcitriol', 'Vitamin D 1,25 Dihydroxy']) expect(['VITD_25OH', 'VITD2_25OH', 'VITD3_25OH'], label).not.toContain(code(label));
  });
});

describe('STORY-016 AC-4 free and total T3 and T4 are four markers', () => {
  it.each([['Free T3', 'FT3'], ['FT3', 'FT3'], ['Free T4', 'FT4'], ['FT4', 'FT4'], ['T3 Total', 'T3_TOTAL'], ['T4 Total', 'T4_TOTAL']])('STORY-016 AC-4 "%s" is %s', (name, want) => {
    expect(code(name)).toBe(want);
  });

  it('STORY-016 AC-4 the four codes are different', () => {
    expect(new Set(['Free T3', 'Free T4', 'T3 Total', 'T4 Total'].map((n) => code(n))).size).toBe(4);
  });

  it('STORY-016 AC-4 a label that says free is never the total, and a total is never free', () => {
    for (const label of ['T3 Free', 'T3, Free', 'Free Triiodothyronine', 'F.T3']) expect(code(label), label).not.toBe('T3_TOTAL');
    for (const label of ['T4 Free', 'T4, Free', 'Free Thyroxine', 'F.T4']) expect(code(label), label).not.toBe('T4_TOTAL');
    for (const label of ['Total T3', 'T3, Total', 'Total Triiodothyronine']) expect(code(label), label).not.toBe('FT3');
    for (const label of ['Total T4', 'T4, Total', 'Total Thyroxine']) expect(code(label), label).not.toBe('FT4');
  });

  it('STORY-016 AC-4 a bare "T3" printed in pg/mL (the free unit in the dictionary) is not read as the total: it goes to review', () => {
    const r = matchMarker('T3', { unit: 'pg/mL' });
    expect(r.marker_code).not.toBe('T3_TOTAL');
    expect(r.review).toBe(true);
  });
});

describe('STORY-016 AC-5 every listed misspelling maps, nothing is guessed', () => {
  it('STORY-016 AC-5 every misspelling in the dictionary maps to its own marker (names two markers print are left to the context tests)', () => {
    const bad: string[] = [];
    let n = 0;
    for (const e of entries) for (const m of e.misspellings) {
      if (colliding.has(key(m))) continue;
      n++;
      const got = matchMarker(m).marker_code;
      // D1 (open): a vitamin D3 label is the total with a review flag unless the report prints a D2 row, so it may answer VITD_25OH
      if (got !== e.code && !(e.code === 'VITD3_25OH' && got === 'VITD_25OH')) bad.push(`${e.code}: "${m}" -> ${got}`);
    }
    expect(n).toBeGreaterThan(150);
    expect(bad).toEqual([]);
  });

  it('STORY-016 AC-2, AC-5 every synonym and abbreviation maps to its own marker too', () => {
    const bad: string[] = [];
    for (const e of entries) for (const s of [e.name, ...e.synonyms, ...e.abbreviations]) {
      if (colliding.has(key(s))) continue;
      const got = matchMarker(s).marker_code;
      // two markers of the same dictionary can print a name only through `collisions`; the vitamin D3 labels are the flagged case (D1)
      if (got !== e.code && !(e.code === 'VITD3_25OH' && got === 'VITD_25OH')) bad.push(`${e.code}: "${s}" -> ${got}`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-016 AC-5 the story\'s example "Triglycride" is TG, or is left unmatched with TG suggested (a spelling the dictionary does not list is never auto-accepted)', () => {
    const r = matchMarker('Triglycride');
    expect(r.marker_code === 'TG' || (r.marker_code === null && r.suggestion === 'TG')).toBe(true);
  });

  it('STORY-016 AC-5 a name the dictionary does not list is never auto-accepted: marker_code null, review true; when exactly one marker is nearest, it is the suggestion', () => {
    const probes: { probe: string; code: string }[] = [];
    for (const e of entries) {
      const longest = [...e.synonyms].sort((a, b) => b.length - a.length)[0]!;
      if (longest.length < 12 || colliding.has(key(longest))) continue;
      const i = Math.floor(longest.length / 2);
      for (const probe of [longest.slice(0, i) + longest.slice(i + 1), longest.slice(0, i) + longest[i] + longest.slice(i)]) {
        if (vocabulary.has(key(probe))) continue;
        // the nearest names in the whole dictionary, by edit distance: unique marker only
        let best = 99; let near = new Set<string>();
        const p = key(probe);
        // only a distance of 0 or 1 counts below, so a name two letters longer or shorter cannot matter (STORY-123: the dictionary is five times as large)
        for (const [k, cs] of vocabulary) { if (Math.abs(k.length - p.length) > 1) continue; const d = editDistance(p, k); if (d < best) { best = d; near = new Set(cs); } else if (d === best) cs.forEach((c) => near.add(c)); }
        if (best <= 1 && near.size === 1 && near.has(e.code)) probes.push({ probe, code: e.code });
      }
    }
    expect(probes.length).toBeGreaterThan(20);
    const bad: string[] = [];
    for (const { probe, code: want } of probes) {
      const r = matchMarker(probe);
      if (r.marker_code !== null || r.review !== true || r.suggestion !== want) bad.push(`"${probe}" -> ${JSON.stringify(r)} want suggestion ${want}`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-016 AC-5 a name within edit distance of two different markers is unmatched with no suggestion (marker_code null), not guessed', () => {
    // probes made from two names of different markers that are two edits apart: the one name in between is one edit from both
    const names = [...vocabulary].filter(([, c]) => c.size === 1).map(([k, c]) => [k, [...c][0]!] as const).filter(([k]) => k.length >= 3 && k.length <= 14);
    const probes: { probe: string; a: string; b: string }[] = [];
    for (let i = 0; i < names.length && probes.length < 60; i++) for (let j = i + 1; j < names.length && probes.length < 60; j++) {
      const [ka, ca] = names[i]!; const [kb, cb] = names[j]!;
      if (ca === cb || ka.length !== kb.length) continue;
      const diff = [...ka].map((ch, p) => (ch === kb[p] ? -1 : p)).filter((p) => p >= 0);
      if (diff.length !== 2) continue;
      const probe = ka.slice(0, diff[0]!) + kb[diff[0]!] + ka.slice(diff[0]! + 1); // one change from a, one from b
      if (vocabulary.has(key(probe)) || probe.trim() === '') continue;
      probes.push({ probe, a: ca, b: cb });
    }
    expect(probes.length).toBeGreaterThan(10);
    const bad: string[] = [];
    for (const { probe, a, b } of probes) {
      const r = matchMarker(probe);
      if (r.marker_code !== null) bad.push(`"${probe}" (between ${a} and ${b}) -> ${r.marker_code}`);
      if (r.suggestion !== null) bad.push(`"${probe}" (between ${a} and ${b}) suggests ${r.suggestion}`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-016 AC-5 "XDL Cholesterol", one edit from HDL and from LDL, gets no suggestion at all', () => {
    const r = matchMarker('XDL Cholesterol');
    expect(r.marker_code).toBeNull();
    expect(r.suggestion).toBeNull();
    expect(r.review).toBe(true);
  });
});

describe('STORY-016 edge cases', () => {
  it.each(['', '   ', '...', '12345', 'Quantum Flux Level', '\u0928\u093e\u092e'])('STORY-016 edge: the unknown name %j is unmatched, to review, no suggestion', (name) => {
    expect(matchMarker(name)).toMatchObject({ marker_code: null, review: true, suggestion: null });
  });

  it('STORY-016 edge: a very long name and a name with control characters do not throw and match nothing', () => {
    expect(matchMarker('Triglycerides '.repeat(500)).marker_code).toBeNull();
    expect(() => matchMarker('Trig\u0000lycerides\n\t')).not.toThrow();
  });

  it('STORY-016 forbidden words: a label made of a marker\'s own name plus one of that marker\'s forbidden words is never that marker', () => {
    const bad: string[] = [];
    for (const e of entries) {
      const own = namesOf(e).map(key).join(' | ');
      const base = [...e.synonyms].sort((a, b) => a.length - b.length)[0]!;
      if (colliding.has(key(base))) continue;
      for (const r of e.context_rules) if (r.type === 'forbid_any_token') for (const t of r.tokens ?? []) {
        if (hasWord(own, key(t)) || key(t) === '') continue; // the word is part of the marker's own vocabulary: not a forbidden word for it
        const label = `${base} ${t}`;
        if (matchMarker(label).marker_code === e.code) bad.push(`${e.code}: "${label}"`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('STORY-016 negative patterns: a label that matches a marker\'s negative pattern is never that marker', () => {
    const probes: [string, string][] = [['TG', 'TG/HDL ratio'], ['HDL_C', 'Non-HDL Cholesterol'], ['GLU_FASTING', 'Fasting Glucose Tolerance Test'], ['URINE_PROTEIN', 'Urine Microalbumin'], ['HBA1C', 'Estimated Average Glucose']];
    for (const [c, label] of probes) expect(matchMarker(label).marker_code, label).not.toBe(c);
    expect(byCode.size).toBeGreaterThan(50);
  });
});
