// STORY-123: the marker dictionary grew from 56 tests to the tests of an ordinary Indian health check-up. No name changed its meaning, no name has two owners that nothing decides between, and a test
// without a sourced possible range is recognised, typed in and drawn, but never accepted on its name and unit alone. Synthetic numbers only.
import { describe, expect, it } from 'vitest';
import possible from '../src/extraction/possible-ranges.json' with { type: 'json' };
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { matchMarker } from '../src/extraction/matching.ts';
import { parseThresholds } from '../src/extraction/route.ts';
import { foldUnit, normaliseValue } from '../src/extraction/units.ts';
import { readLayouts } from '../src/extraction/values.ts';
import { allowedUnits, validateChange } from '../src/review/answer.ts';
import { buildSeries, type ChartRow } from '../src/insights/series.ts';
import { collisions, dict, entries, key, namesOf, vocabulary, byCode } from './helpers/dictionary.ts';
import old from './helpers/STORY-123.old-names.json' with { type: 'json' };
import { cells, pageOf } from './helpers/page.ts';

const oldNames = old.names as unknown as Record<string, string | [string, Record<string, number[]>]>;
const FIRST = 56; // the entries of the first dictionary stand first, in their old order
const added = entries.slice(FIRST);
const numeric = added.filter((e) => e.value_type === 'numeric' && !(e as unknown as { unitless?: boolean }).unitless);
const ranges = possible.ranges as unknown as Record<string, { low: number; high: number; from: string }>;
const m = (name: string, unit?: string, section?: string) => matchMarker(name, { unit: unit ?? null, section: section ?? null });

describe('STORY-123 the old names keep their meaning', () => {
  it('STORY-123 every label the dictionary of 56 tests matched gives the same code, with every unit, section and sample it was tried with', () => {
    const changed: string[] = [];
    let tried = 0;
    for (const [name, answer] of Object.entries(oldNames)) {
      const [usual, other] = Array.isArray(answer) ? answer : [answer, {} as Record<string, number[]>];
      old.units.forEach((unit, u) => (old.places as [string, string][]).forEach(([section, specimen], p) => {
        const n = u * old.places.length + p;
        const was = Object.entries(other).find(([, cases]) => cases.includes(n))?.[0] ?? usual;
        if (was === '-') return;
        tried++;
        const now = matchMarker(name, { unit: unit || null, section: section || null, specimen: specimen || null }).marker_code;
        if (now !== was) changed.push(`"${name}" ${unit} ${section}${specimen}: ${was} -> ${now}`);
      }));
    }
    expect(Object.keys(oldNames).length).toBe(741);
    expect(tried).toBeGreaterThan(40000);
    expect(changed).toEqual([]);
  });

  it('STORY-123 the first 56 entries keep their place, so the order of the tests on Home does not change for them; 46 of them are core (40 before six left the look-alike tier)', () => {
    expect(entries.slice(0, FIRST).map((e) => e.code).join(' ')).toMatch(/^CHOL_TOTAL TG HDL_C LDL_C .*ESR$/);
    expect(entries.slice(0, FIRST).filter((e) => e.tier === 'core')).toHaveLength(46);
    expect(entries.length).toBeGreaterThanOrEqual(300);
  });
});

describe('STORY-123 one name, one test', () => {
  const rules = dict.context_rules ?? [];
  it('STORY-123 a name two tests print is decided by a section rule for both of them, or by units they do not share; without the cue it is never matched', () => {
    const bad: string[] = [];
    for (const k of collisions) {
      const codes = [...vocabulary.get(k)!];
      const targets = new Set(rules.filter((r) => r.names.map(key).includes(k)).map((r) => r.target));
      const units = codes.map((c) => new Set(byCode.get(c)!.accepted_units.map((u) => foldUnit(u.unit))));
      const apart = units.every((a, i) => units.every((b, j) => i === j || ![...a].some((u) => b.has(u))));
      // "WBC" of the first dictionary: a count of blood and of urine, told apart by units
      if (!(targets.size > 0 ? codes.every((c) => targets.has(c)) : apart)) bad.push(`${k}: ${codes.join(', ')}`);
      if (m(k).marker_code !== null) bad.push(`${k} is matched without a cue`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-123 every name of an added test, with the test\'s own unit, gives that test, or waits for its section', () => {
    const ruled = new Set(rules.flatMap((r) => r.names.map(key)));
    const bad: string[] = [];
    for (const e of added) for (const n of namesOf(e)) {
      const r = m(n, e.accepted_units[0]!.unit);
      if (ruled.has(key(n)) ? r.marker_code !== null : r.marker_code !== e.code) bad.push(`"${n}": ${r.marker_code} (${r.reason}), want ${e.code}`);
    }
    expect(bad).toEqual([]);
  });

  it.each([
    ['CPK CREATINE PHOSPHOKINASE - (CPK)', 'U/L', 'CK'], ['CPK', 'U/L', 'CK'], ['CK-MB', 'U/L', 'CK_MB'], ['CK-MB', 'ng/mL', 'CK_MB_MASS'], ['CK-MB', '', null], ['Creatinine', 'mg/dL', 'CREAT'],
    ['Iron', 'ug/dL', 'IRON'], ['TIBC', 'ug/dL', 'TIBC'], ['UIBC', 'ug/dL', 'UIBC'], ['Transferrin', 'mg/dL', 'TRANSFERRIN'], ['Transferrin Saturation', '%', 'TSAT'], ['Ferritin', 'ng/mL', 'FERRITIN'],
    ['Testosterone Total', 'ng/dL', 'TESTO_TOTAL'], ['Free Testosterone', 'pg/mL', 'TESTO_FREE'], ['PSA', 'ng/mL', 'PSA_TOTAL'], ['Free PSA', 'ng/mL', 'PSA_FREE'], ['% Free PSA', '%', 'PSA_FREE_PCT'], ['Free PSA', '', null],
    ['S. Creatinine', 'mg/dL', 'CREAT'], ['Urine Creatinine', 'mg/dL', 'URINE_CREATININE'], ['S. Calcium', 'mg/dL', 'CA'], ['Ionised Calcium', 'mmol/L', 'CA_ION'], ['Urine Calcium', 'mg/dL', 'URINE_CALCIUM'],
    ['Microalbumin', 'mg/L', 'URINE_ALBUMIN'], ['Albumin/Creatinine Ratio', 'mg/g', 'ACR'], ['A/G Ratio', '', 'AG_RATIO'], ['Apo B', 'mg/dL', 'APO_B'], ['Apo B/Apo A1 Ratio', '', 'APO_B_A1'],
    ['LDL/HDL Ratio', '', 'LDL_HDL_RATIO'], ['HDL/LDL Ratio', '', 'HDL_LDL_RATIO'], ['AST/ALT Ratio', '', 'AST_ALT_RATIO'], ['BUN/Creatinine Ratio', '', 'BUN_CREAT_RATIO'], ['Urea/Creatinine Ratio', '', 'UREA_CREAT_RATIO'],
    ['Monocytes', '%', 'MONO_PCT'], ['Monocytes', '/cumm', 'MONO_ABS'], ['Monocytes', '', null], ['Absolute Eosinophil Count', '/cumm', 'EOS_ABS'], ['Basophils', '10^3/uL', 'BASO_ABS'], ['RDW', '%', 'RDW_CV'], ['RDW', 'fL', 'RDW_SD'], ['RDW', '', null],
    ['PCT', '%', 'PLATELETCRIT'], ['PCT', 'ng/mL', 'PROCALCITONIN'], ['PCT', '', null], ['CRP', 'mg/L', 'CRP'], ['hs-CRP', 'mg/L', 'HS_CRP'], ['Troponin I', 'ng/mL', 'TROP_I'], ['hs-Troponin I', 'ng/L', 'TROP_I_HS'],
    ['Lp(a)', 'mg/dL', 'LPA'], ['Lp(a)', 'nmol/L', 'LPA_MOLAR'], ['D-Dimer', 'ng/mL', 'D_DIMER'], ['D-Dimer', 'ng/mL FEU', 'D_DIMER_FEU'], ['Prothrombin Time', 'sec', 'PT'], ['INR', '', 'INR'], ['Vitamin B1', 'ng/mL', 'VIT_B1'], ['Vit B12', 'pg/mL', 'VITB12'],
    ['Red Blood Cells', '/HPF', 'URINE_RBC'], ['Red Blood Cells', 'million/cumm', 'RBC'], ['Red Blood Cells', '', null], ['HBsAg', '', 'HBSAG'], ['Anti HBs', 'mIU/mL', 'ANTI_HBS'], ['Bilirubin', '', null], ['Occult Blood', '', null],
  ] as const)('STORY-123 look-alikes: "%s" in "%s" is %s', (name, unit, code) => {
    expect(m(name, unit || undefined).marker_code).toBe(code);
  });

  it('STORY-123 bare labels follow their section: bilirubin of the liver or the urine', () => {
    expect(m('Bilirubin', undefined, 'Urine Routine').marker_code).toBe('URINE_BILIRUBIN');
    expect(m('Bilirubin', 'mg/dL', 'Liver Function Test').marker_code).toBe('BILI_TOTAL');
    expect(m('Occult Blood', undefined, 'Stool Examination').marker_code).toBe('STOOL_BLOOD');
  });
});

describe('STORY-123 a test without a sourced possible range', () => {
  const without = numeric.filter((e) => !(e.code in ranges));
  const ON = parseThresholds({ ...raw, autoAcceptOn: true });
  const routed = async (code: string, unit: string, range: string) => {
    const e = byCode.get(code)!;
    const r = await readLayouts({ pages: [pageOf([cells(e.synonyms[0]!, '5', unit, range)])], metadata: { producer: 'Synthetic', creator: null } }, ON);
    return r!.values.map((v) => ({ code: v.marker_code, hold: v.hold, status: v.verification_status }));
  };

  it('STORY-123 is recognised on a page, and waits when no range is printed beside it or its value is outside the printed one', async () => {
    const bad: string[] = [];
    expect(without.length).toBeGreaterThan(60);
    for (const e of without) for (const range of ['', '6 - 9']) {
      const r = (await routed(e.code, e.accepted_units[0]!.unit, range))[0];
      if (r?.code !== e.code || r.status !== 'pending' || !r.hold) bad.push(`${e.code} ${range}: ${JSON.stringify(r)}`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-123 every added test with a number can be typed in, in each unit its list offers, and is drawn on one line', () => {
    const bad: string[] = [];
    for (const e of numeric) {
      const rows = allowedUnits(e.code).map((unit, i): ChartRow => {
        if (!validateChange({ markerCode: e.code, value: '5', unit }).ok) bad.push(`${e.code} ${unit}`);
        const n = normaliseValue({ markerCode: e.code, value: '5', unit });
        return { id: `r${i}`, profile_id: 'p', document_id: 'd', page_no: 1, marker_code: e.code, value_normalised: n.value_normalised, unit_normalised: n.unit_normalised, value_original: '5', unit_original: unit,
          ref_low: 1, ref_high: 9, ref_range_text: '1 - 9', flag: null, taken_on: `20${10 + i}-01-05`, verification_status: 'confirmed', source_deleted: false };
      });
      const series = buildSeries(rows);
      if (series.length !== 1 || series[0]!.points.length !== rows.length || series[0]!.unit !== e.canonical_unit) bad.push(`${e.code}: ${series.length} lines`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-123 says which added tests have no LOINC code, and gives each a reason', () => {
    const none = added.filter((e) => e.loinc.length === 0);
    expect(none.map((e) => e.code).sort()).toEqual(['ACTIVE_B12', 'CLOTTING_TIME', 'EL_CAESIUM', 'EL_URANIUM', 'FAI', 'GLYC_ALBUMIN', 'GREEN_KING', 'MENTZER', 'NLR', 'RDWI', 'URINE_BILE_SALTS', 'URINE_OTHERS']);
    for (const e of none) expect(e.unverified.some((u) => u.startsWith('loinc:')), e.code).toBe(true);
  });
});
