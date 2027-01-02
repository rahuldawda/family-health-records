// STORY-123: the tests that left the look-alike tier (GGT, ESR, MCH, MCHC and the two absolute counts) are accepted from a digital page only under their own name with their own unit; the names and units
// of their neighbours still give the neighbour, or wait. BUN and the estimated average glucose stay in the tier. And which Trends group each added test stands in. Synthetic numbers only.
import { describe, expect, it } from 'vitest';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { matchMarker } from '../src/extraction/matching.ts';
import { parseThresholds } from '../src/extraction/route.ts';
import { foldUnit } from '../src/extraction/units.ts';
import { extractValues } from '../src/extraction/extract.ts';
import { groupOf } from '../src/insights/trend-model.ts';
import { byCode, collisions, entries, key, namesOf } from './helpers/dictionary.ts';
import { cells, pageOf } from './helpers/page.ts';

const ON = parseThresholds({ ...raw, autoAcceptOn: true });
const read = (label: string, value: string, unit: string, range: string, source: 'digital' | 'embedded-ocr' | 'ocr' = 'digital') => {
  const v = extractValues([pageOf([cells(label, value, unit, range)])], { source, thresholds: ON });
  expect(v, `${label} ${unit}`).toHaveLength(1);
  return { code: v[0]!.marker_code, status: v[0]!.verification_status, hold: v[0]!.hold };
};

// code, a value, its range, and the units of the tests it could be taken for
const MOVED: [string, string, string, string, string[]][] = [
  ['GGT', '31', 'U/L', '10 - 50', ['mg/dL', 'g/dL', '%']],
  ['ESR', '12', 'mm/hr', '0 - 20', ['mg/dL', 'mL/min/1.73m2', '%']],
  ['MCH', '29.4', 'pg', '27 - 32', ['g/dL', '%', 'fL', 'g/L']],
  ['MCHC', '33.1', 'g/dL', '32 - 36', ['pg', 'fL']],
  ['NEUT_ABS', '4200', '/cumm', '2000 - 7000', ['%', 'fL']],
  ['LYMPH_ABS', '2100', '/cumm', '1000 - 3000', ['%', 'fL']],
];
const printed = (code: string): string[] => { const e = byCode.get(code)!; return [...e.synonyms, ...e.abbreviations].filter((n) => !collisions.includes(key(n))); };

describe('STORY-123 tests that left the look-alike tier', () => {
  it.each(MOVED)('STORY-123 %s is accepted from a digital page under each of its names, with its own unit', (code, value, unit, range) => {
    expect(printed(code).length).toBeGreaterThan(3);
    for (const n of printed(code)) expect(read(n, value, unit, range), n).toEqual({ code, status: 'auto_accepted', hold: null });
  });

  it.each(MOVED)('STORY-123 %s waits without a unit, and with the unit of a neighbour', (code, value, _unit, range, others) => {
    for (const n of printed(code)) for (const u of ['', ...others]) expect(read(n, value, u, range).status, `${n} ${u}`).toBe('pending');
  });

  it.each(MOVED)('STORY-123 %s waits on a scan, where one wrong letter makes SGPT into SGGT or ANC into ALC', (code, value, unit, range) => {
    for (const n of printed(code)) for (const s of ['ocr', 'embedded-ocr'] as const) expect(read(n, value, unit, range, s).status, `${n} ${s}`).toBe('pending');
  });

  it('STORY-123 every name that is one letter away from one of theirs, with a unit both tests accept, gives its own test', () => {
    const near = (a: string, b: string): boolean => a !== b && a.length === b.length && [...a].filter((x, i) => x !== b[i]).length === 1;
    const seen: string[] = []; const bad: string[] = [];
    for (const [code] of MOVED) for (const o of entries) {
      if (o.code === code) continue;
      const unit = o.accepted_units.find((u) => byCode.get(code)!.accepted_units.some((w) => foldUnit(w.unit) === foldUnit(u.unit)))?.unit;
      if (unit === undefined) continue;
      for (const n of namesOf(o)) for (const mine of namesOf(byCode.get(code)!)) if (near(key(n).replaceAll(' ', ''), key(mine).replaceAll(' ', ''))) {
        seen.push(`${n}/${mine}`);
        if (matchMarker(n, { unit, section: null }).marker_code !== o.code) bad.push(`${n} ${unit}`);
      }
    }
    expect(seen).toEqual(expect.arrayContaining(['SGPT/SGGT', 'SGOT/SGGT', 'ALC/ANC', 'TLC/ALC']));
    expect(bad).toEqual([]);
  });

  it('STORY-123 BUN and the estimated average glucose stay in it: without a printed range, or beside the range of urea, a BUN waits (in mg/dL the two differ about 2.14 times)', () => {
    for (const c of ['BUN', 'EAG']) expect(byCode.get(c)!.tier, c).toBe('lookalike');
    for (const [label, unit, range] of [['BUN', 'mg/dL', '15 - 40'], ['Blood Urea Nitrogen', 'mg/dL', '10 - 50'], ['BUN', 'mg/dL', '']] as const) expect(read(label, '18', unit, range), label).toMatchObject({ code: 'BUN', status: 'pending' });
    expect(read('Estimated Average Glucose', '118', 'mg/dL', '')).toMatchObject({ code: 'EAG', status: 'pending' });
  });
});

describe('STORY-123 the Trends group of an added test', () => {
  const added = entries.slice(56);
  // tumour markers stay here on purpose, so that no heading frightens anyone (team lead, 1 Jan 2027); the other six fit no group
  const TUMOUR = ['PSA_TOTAL', 'PSA_FREE', 'PSA_FREE_PCT', 'CEA', 'CA125', 'CA199', 'CA153', 'AFP'];
  const OTHER = [...TUMOUR, 'AMMONIA', 'AMYLASE', 'LACTATE', 'LIPASE', 'LITHIUM', 'STOOL_BLOOD'];

  it.each([['APO_B', 'cholesterol'], ['INSULIN_FASTING', 'sugar'], ['ANTI_TPO', 'thyroid'], ['LDH', 'liver'], ['EGFR', 'kidney'], ['MONO_PCT', 'bloodCount'], ['HBA2', 'bloodCount'], ['FOLATE', 'vitamins'],
    ['CA', 'electrolytes'], ['MG', 'electrolytes'], ['PHOS', 'electrolytes'], ['URINE_SG', 'urine'], ['IRON', 'iron'], ['CK', 'heart'], ['TESTO_TOTAL', 'hormones'], ['CRP', 'immunity'], ['HBSAG', 'infections'],
    ['MALARIA', 'infections'], ['INR', 'clotting'], ['ZN', 'minerals'], ['EL_LEAD', 'minerals']])('STORY-123 %s stands under %s', (code, group) => { expect(groupOf(code)).toBe(group); });

  it('STORY-123 only the tumour markers and the six tests that fit no group stand under "Other tests"', () => {
    expect(added.filter((e) => groupOf(e.code) === 'other').map((e) => e.code).sort()).toEqual([...OTHER].sort());
  });
});
