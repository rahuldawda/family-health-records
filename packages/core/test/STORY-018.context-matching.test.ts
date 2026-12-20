// STORY-018 AC-1, AC-2, AC-3, AC-6 and the edge cases (S5-A1): a bare name such as "Glucose" or "Protein" is matched with the section and specimen it sits under; with no cue it is
// unmatched and goes to review; a section carries across a page break until the next header.
// Modules under test: packages/core/src/extraction/matching.ts (`matchMarker(name, { section, specimen, unit, reportNames })`) and context.ts (`matchRows(items)`:
// items are { kind: 'header', text } or { kind: 'row', name, specimen?, unit?, page? }; the answer has one entry per row, in order, with `index` = the item's position).
// Rules come from the dictionary's top-level `context_rules` (see STORY-018.context-rules-schema.test.ts). Contract: docs/testing/s5/S5-A1.md.
import { describe, expect, it } from 'vitest';
import { matchRows, type ReportItem } from '../src/extraction/context.ts';
import { matchMarker } from '../src/extraction/matching.ts';
import { dict, key } from './helpers/dictionary.ts';

const rules = dict.context_rules ?? [];
const m = (name: string, ctx: Record<string, unknown> = {}) => matchMarker(name, ctx);

describe('STORY-018 AC-1 Glucose follows its section and specimen', () => {
  it.each(['URINE ROUTINE', 'Urine Routine', 'urine routine', 'URINE ROUTINE EXAMINATION', '  Urine   Routine  ', 'COMPLETE URINE EXAMINATION'])('STORY-018 AC-1 "Glucose" under "%s" is the urine glucose', (section) => {
    expect(m('Glucose', { section })).toMatchObject({ marker_code: 'URINE_GLUCOSE', review: false });
  });

  it('STORY-018 AC-1 "Glucose" with the specimen "Urine" and no section is the urine glucose', () => {
    expect(m('Glucose', { specimen: 'Urine' })).toMatchObject({ marker_code: 'URINE_GLUCOSE', review: false });
    expect(m('Glucose', { specimen: 'urine' }).marker_code).toBe('URINE_GLUCOSE');
  });

  it('STORY-018 AC-1 "Sugar" under a urine section is the urine glucose too', () => {
    expect(m('Sugar', { section: 'URINE ROUTINE' }).marker_code).toBe('URINE_GLUCOSE');
  });

  it('STORY-018 AC-1 "Glucose" under "FASTING BLOOD SUGAR" is the fasting blood glucose, with or without the specimen "Serum/Plasma"', () => {
    expect(m('Glucose', { section: 'FASTING BLOOD SUGAR' })).toMatchObject({ marker_code: 'GLU_FASTING', review: false });
    expect(m('Glucose', { section: 'FASTING BLOOD SUGAR', specimen: 'Serum/Plasma' })).toMatchObject({ marker_code: 'GLU_FASTING', review: false });
  });

  it('STORY-018 AC-1 / DICTIONARY_NOTES: under a blood sugar section that does not say fasting, a bare "Glucose" is the random glucose with a review flag, never silently the fasting one', () => {
    for (const ctx of [{ section: 'BLOOD SUGAR' }, { specimen: 'Serum/Plasma' }, { section: 'BLOOD SUGAR', specimen: 'Serum' }]) {
      const r = m('Glucose', ctx);
      expect(r.marker_code, JSON.stringify(ctx)).toBe('GLU_RANDOM');
      expect(r.review, JSON.stringify(ctx)).toBe(true);
    }
  });

  it('STORY-018 AC-1 the same bare name gives different markers in different sections, and never the other section\'s marker', () => {
    const urine = m('Glucose', { section: 'URINE ROUTINE' }).marker_code;
    const blood = m('Glucose', { section: 'FASTING BLOOD SUGAR' }).marker_code;
    expect(urine).not.toBe(blood);
    expect(urine).toBe('URINE_GLUCOSE');
    expect(blood).toBe('GLU_FASTING');
  });
});

describe('STORY-018 AC-2 Protein follows its section too', () => {
  it.each(['LIVER FUNCTION TEST', 'Liver Function Test', 'LFT'])('STORY-018 AC-2 "Protein" under "%s" is the serum total protein', (section) => {
    expect(m('Protein', { section })).toMatchObject({ marker_code: 'PROTEIN_TOTAL', review: false });
  });

  it.each(['URINE ROUTINE', 'Urine Examination'])('STORY-018 AC-2 "Protein" under "%s" is the urine protein', (section) => {
    expect(m('Protein', { section })).toMatchObject({ marker_code: 'URINE_PROTEIN', review: false });
  });

  it('STORY-018 AC-2 "Protein" with the specimen Urine or Serum and no section follows the specimen', () => {
    expect(m('Protein', { specimen: 'Urine' }).marker_code).toBe('URINE_PROTEIN');
    expect(m('Protein', { specimen: 'Serum' }).marker_code).toBe('PROTEIN_TOTAL');
  });

  it('STORY-018 AC-2 "Albumin" is the serum albumin under a liver section and the urine protein under a urine section', () => {
    expect(m('Albumin', { section: 'LIVER FUNCTION TEST' }).marker_code).toBe('ALBUMIN');
    expect(m('Albumin', { section: 'URINE ROUTINE' }).marker_code).toBe('URINE_PROTEIN');
  });

  it('STORY-018 AC-2 an unambiguous name is matched whatever section it sits under: "Total Protein" under "URINE ROUTINE" is not turned into the urine protein', () => {
    expect(m('Total Protein', { section: 'URINE ROUTINE' }).marker_code).not.toBe('URINE_PROTEIN');
    expect(m('Total Protein', { section: 'LIVER FUNCTION TEST' }).marker_code).toBe('PROTEIN_TOTAL');
    expect(m('Total Protein').marker_code).toBe('PROTEIN_TOTAL');
  });
});

describe('STORY-018 every rule in the dictionary does what it says', () => {
  it('STORY-018 AC-1, AC-2 for every rule, every label and every section phrase it names: the label under that section is the rule\'s target (review as the rule says), in any letter case', () => {
    const bad: string[] = [];
    let n = 0;
    for (const r of rules) for (const name of r.names) for (const phrase of r.section_any ?? []) {
      // another rule for the same label whose trigger contains this phrase or is contained by it makes this a tie, which is a different test (conflicts)
      const clash = rules.some((o) => o !== r && o.target !== r.target && o.names.map(key).includes(key(name)) && (o.section_any ?? []).some((q) => ` ${key(q)} `.includes(` ${key(phrase)} `) || ` ${key(phrase)} `.includes(` ${key(q)} `)));
      if (clash) continue;
      for (const section of [phrase, phrase.toUpperCase(), `${phrase} Report`]) {
        n++;
        const got = m(name, { section });
        if (got.marker_code !== r.target || got.review !== Boolean(r.review)) bad.push(`${r.id}: "${name}" under "${section}" -> ${got.marker_code}/${got.review}, want ${r.target}/${Boolean(r.review)}`);
      }
    }
    expect(n).toBeGreaterThan(40);
    expect(bad).toEqual([]);
  });

  it('STORY-018 AC-1, AC-2 for every rule that names a specimen: the label with only that specimen is the rule\'s target', () => {
    const bad: string[] = [];
    for (const r of rules) for (const name of r.names) for (const specimen of r.specimen_any ?? []) {
      const clash = rules.some((o) => o !== r && o.target !== r.target && o.names.map(key).includes(key(name)) && (o.specimen_any ?? []).some((q) => key(q) === key(specimen) || key(q).split(' ').some((w) => key(specimen).split(' ').includes(w))));
      if (clash) continue;
      const got = m(name, { specimen });
      if (got.marker_code !== r.target) bad.push(`${r.id}: "${name}" with specimen "${specimen}" -> ${got.marker_code}, want ${r.target}`);
    }
    expect(bad).toEqual([]);
  });
});

describe('STORY-018 AC-3 an ambiguous name with no cue is never guessed', () => {
  it.each(['Glucose', 'Sugar', 'Protein', 'Proteins', 'Albumin', 'Alb'])('STORY-018 AC-3 "%s" with no section and no specimen: marker_code null, to review, no suggestion', (name) => {
    expect(m(name)).toMatchObject({ marker_code: null, review: true, suggestion: null });
    expect(m(name, { section: null, specimen: null })).toMatchObject({ marker_code: null, review: true });
    expect(m(name, { section: '', specimen: '  ' })).toMatchObject({ marker_code: null, review: true });
  });

  it('STORY-018 AC-3 every label any rule decides is null without a cue, and with a section that cues nothing for it ("LIPID PROFILE", "DEPARTMENT OF BIOCHEMISTRY", "COMPLETE BLOOD COUNT")', () => {
    const bad: string[] = [];
    for (const r of rules) for (const name of r.names) {
      for (const ctx of [{}, { section: 'LIPID PROFILE' }, { section: 'DEPARTMENT OF BIOCHEMISTRY' }, { section: 'COMPLETE BLOOD COUNT', specimen: 'EDTA whole blood' }]) {
        const got = m(name, ctx);
        if (got.marker_code !== null || !got.review) bad.push(`"${name}" with ${JSON.stringify(ctx)} -> ${got.marker_code}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('STORY-018 AC-3 names two markers print, decided by unit: "Neut" and "Lym" in % and in /cumm; "WBC" in /HPF and in /cumm; with no unit they are null and to review', () => {
    expect(m('Neut', { unit: '%' }).marker_code).toBe('NEUT_PCT');
    expect(m('Neut', { unit: '/cumm' }).marker_code).toBe('NEUT_ABS');
    expect(m('Lym', { unit: '%' }).marker_code).toBe('LYMPH_PCT');
    expect(m('Lym', { unit: '/cumm' }).marker_code).toBe('LYMPH_ABS');
    expect(m('WBC', { unit: '/HPF' }).marker_code).toBe('URINE_PUS_CELLS');
    expect(m('WBC', { unit: '/cumm' }).marker_code).toBe('WBC');
    for (const name of ['Neut', 'Lym', 'WBC']) expect(m(name), name).toMatchObject({ marker_code: null, review: true });
  });

  it('STORY-018 edge: conflicting cues are unmatched and go to review: the section says urine and the row says serum, or the section says blood and the row says urine', () => {
    expect(m('Serum Glucose', { section: 'URINE ROUTINE' })).toMatchObject({ marker_code: null, review: true });
    expect(m('Urine Glucose', { section: 'FASTING BLOOD SUGAR' })).toMatchObject({ marker_code: null, review: true });
    expect(m('Glucose', { section: 'URINE ROUTINE', specimen: 'Serum' })).toMatchObject({ marker_code: null, review: true });
    expect(m('Protein', { section: 'LIVER FUNCTION TEST', specimen: 'Urine' })).toMatchObject({ marker_code: null, review: true });
  });

  it('STORY-018 edge: a name that says its own specimen needs no section: "Urine Glucose" and "Serum Glucose" are matched anywhere', () => {
    expect(m('Urine Glucose').marker_code).toBe('URINE_GLUCOSE');
    expect(m('Glucose (Urine)').marker_code).toBe('URINE_GLUCOSE');
    expect(m('Serum Glucose').marker_code).toBe('GLU_RANDOM');
  });
});

describe('STORY-018 AC-6 a section carries across the page break', () => {
  const rowsOf = (items: ReportItem[]) => matchRows(items).map((r) => r.marker_code);

  it('STORY-018 AC-6 a header on page 1 still applies to rows on page 2 and 3 until a new header appears; the new header applies from there on', () => {
    const items: ReportItem[] = [
      { kind: 'header', text: 'URINE ROUTINE' },
      { kind: 'row', name: 'Glucose', page: 1 }, { kind: 'row', name: 'Protein', page: 1 },
      { kind: 'row', name: 'Sugar', page: 2 }, { kind: 'row', name: 'Protein', page: 2 },
      { kind: 'row', name: 'Protein', page: 3 },
      { kind: 'header', text: 'LIVER FUNCTION TEST' },
      { kind: 'row', name: 'Protein', page: 3 }, { kind: 'row', name: 'Albumin', page: 4 },
    ];
    expect(rowsOf(items)).toEqual(['URINE_GLUCOSE', 'URINE_PROTEIN', 'URINE_GLUCOSE', 'URINE_PROTEIN', 'URINE_PROTEIN', 'PROTEIN_TOTAL', 'ALBUMIN']);
  });

  it('STORY-018 AC-6 the answer has one entry per row in order, with the index of the row\'s position among all items (headers included)', () => {
    const items: ReportItem[] = [{ kind: 'header', text: 'URINE ROUTINE' }, { kind: 'row', name: 'Glucose' }, { kind: 'header', text: 'FASTING BLOOD SUGAR' }, { kind: 'row', name: 'Glucose' }];
    const out = matchRows(items);
    expect(out.map((r) => r.index)).toEqual([1, 3]);
    expect(out.map((r) => r.marker_code)).toEqual(['URINE_GLUCOSE', 'GLU_FASTING']);
  });

  it('STORY-018 AC-6 rows before the first header get no context: ambiguous names are null, unambiguous ones match (a report with no headers matches only the unambiguous)', () => {
    const out = matchRows([{ kind: 'row', name: 'Glucose' }, { kind: 'row', name: 'Triglycerides' }, { kind: 'row', name: 'Protein' }, { kind: 'row', name: 'HDL Cholesterol' }]);
    expect(out.map((r) => r.marker_code)).toEqual([null, 'TG', null, 'HDL_C']);
    expect(out[0]!.review).toBe(true);
  });

  it('STORY-018 AC-6 a header applies forward only: a row above it is not changed by it', () => {
    const out = matchRows([{ kind: 'row', name: 'Glucose' }, { kind: 'header', text: 'URINE ROUTINE' }, { kind: 'row', name: 'Glucose' }]);
    expect(out.map((r) => r.marker_code)).toEqual([null, 'URINE_GLUCOSE']);
  });

  it('STORY-018 AC-6 a row\'s own specimen is used with the carried section, and a conflict between them is unmatched', () => {
    const out = matchRows([{ kind: 'header', text: 'LIVER FUNCTION TEST' }, { kind: 'row', name: 'Protein', specimen: 'Serum' }, { kind: 'row', name: 'Protein', specimen: 'Urine' }]);
    expect(out.map((r) => r.marker_code)).toEqual(['PROTEIN_TOTAL', null]);
  });

  it('STORY-018 AC-6 a row\'s unit is used with the carried section (names decided by unit)', () => {
    const out = matchRows([{ kind: 'header', text: 'COMPLETE BLOOD COUNT' }, { kind: 'row', name: 'Neut', unit: '%' }, { kind: 'row', name: 'Neut', unit: '/cumm' }]);
    expect(out.map((r) => r.marker_code)).toEqual(['NEUT_PCT', 'NEUT_ABS']);
  });

  it('STORY-018 AC-6 / STORY-016 AC-3 the report\'s other rows are known to each row: a vitamin D3 row is D3 when the same report prints a D2 row, and the total with a review flag when it does not', () => {
    const with2 = matchRows([{ kind: 'row', name: 'Vitamin D2' }, { kind: 'row', name: 'Vitamin D3' }]);
    expect(with2.map((r) => r.marker_code)).toEqual(['VITD2_25OH', 'VITD3_25OH']);
    const alone = matchRows([{ kind: 'row', name: 'Vitamin D3' }]);
    expect(alone[0]).toMatchObject({ marker_code: 'VITD_25OH', review: true });
  });

  it('STORY-018 AC-6 the input list is not changed, and an empty report gives an empty answer', () => {
    const items: ReportItem[] = [{ kind: 'header', text: 'URINE ROUTINE' }, { kind: 'row', name: 'Glucose' }];
    const copy = JSON.stringify(items);
    matchRows(items);
    expect(JSON.stringify(items)).toBe(copy);
    expect(matchRows([])).toEqual([]);
    expect(matchRows([{ kind: 'header', text: 'URINE ROUTINE' }])).toEqual([]);
  });
});
