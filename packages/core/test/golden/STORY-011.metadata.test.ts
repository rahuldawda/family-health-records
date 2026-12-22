// STORY-011 AC-1 (S5-A8), golden: the date of report, the patient name, the lab or hospital and the doctor suggested from the text layer of every digital synthetic fixture. A non-empty value either equals
// `expected.json` document.* (case, spacing and titles ignored) or counts as WRONG; precision (correct of the non-empty) and recall (correct of the expected) meet the floors of golden.config.json per field.
// fx38 prints three dates and the expected one is the collection date, so the date rule is proved on a real PDF text layer: the test fails if the suggester takes the reporting or the printing date.
// Failure messages are lists of "<fixture id> <field> <wrong|missing>": never a value, never report text (security 2.9). Synthetic data only; no path or variable of the private folder.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { suggestForUpload, suggestMetadata } from '../../src/extraction/metadata.ts';
import { GOLDEN_TODAY, POOL, POOL_IDS, poolIdOf, precision, recall, score, targetOf, textRuns, type Field, type Metric, type TextRun } from './metadata-harness.ts';

type Suggested = ReturnType<typeof suggestForUpload>['metadata'];
let runs: TextRun[] = [];
let got: Map<string, Suggested> = new Map();
beforeAll(async () => {
  runs = await textRuns();
  // the one call of the upload screens, on the positioned text of the PDF engine
  got = new Map(runs.map((r) => [r.fx.id, suggestForUpload(r.pages, POOL, POOL_IDS, GOLDEN_TODAY).metadata]));
}, 120_000);

const rowsFor = (field: Field) => runs.map((r) => {
  const s = got.get(r.fx.id)!; const d = r.fx.expected.document;
  return field === 'date' ? { id: r.fx.id, expected: d.date, predicted: s.date ?? '' }
    : field === 'patient' ? { id: r.fx.id, expected: d.patient_name, predicted: s.patientName ?? '' }
      : field === 'lab' ? { id: r.fx.id, expected: d.lab_name, predicted: s.lab ?? '' }
        : { id: r.fx.id, expected: d.doctor, predicted: s.doctor ?? '' };
});
const FIELDS: Array<[Field, Metric, Metric]> = [['date', 'dateP', 'dateR'], ['patient', 'patientP', 'patientR'], ['lab', 'labP', 'labR'], ['doctor', 'doctorP', 'doctorR']];

describe('STORY-011 AC-1 golden: metadata suggestions meet the floors', () => {
  it('STORY-011 AC-1 the harness found at least 30 digital fixtures and every one got an answer', () => {
    expect(runs.length).toBeGreaterThanOrEqual(30);
    expect(got.size).toBe(runs.length);
  });

  for (const [field, pName, rName] of FIELDS) {
    it(`STORY-011 AC-1 ${field}: precision (correct of the non-empty) meets ${pName} and recall (correct of the expected) meets ${rName}; the failure lists fixture, field and kind only`, () => {
      const s = score(field, rowsFor(field));
      expect(s.expected, `${field}: the fixtures expect some values`).toBeGreaterThanOrEqual(25);
      const msg = `${field}: precision ${precision(s).toFixed(3)} (${s.correct}/${s.predicted}), recall ${recall(s).toFixed(3)} (${s.correct}/${s.expected}); first misses: ${s.misses.slice(0, 8).join('; ') || 'none'}`;
      expect(precision(s), msg).toBeGreaterThanOrEqual(targetOf(pName));
      expect(recall(s), msg).toBeGreaterThanOrEqual(targetOf(rName));
    });
  }

  it('STORY-011 AC-1 a suggestion is never an empty guess dressed as a value: no field is a bare "N/A", "-", "null" or "undefined" on any fixture', () => {
    const bad: string[] = [];
    for (const r of runs) {
      const s = got.get(r.fx.id)!;
      for (const [k, v] of [['lab', s.lab], ['doctor', s.doctor], ['patient', s.patientName]] as const) if (typeof v === 'string' && /^\s*(n\/a|na|-+|null|undefined|none)\s*$/i.test(v)) bad.push(`${r.fx.id.slice(0, 4)} ${k}`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-011 AC-1 the fixture with no doctor (fx30, "Referred By: N/A") gets no doctor suggestion', () => {
    const r = runs.find((x) => x.fx.id.startsWith('fx30'))!;
    expect((got.get(r.fx.id)!.doctor ?? '').trim()).toBe('');
  });
});

describe('STORY-011 AC-3 golden: the date on a real report that prints three of them (fx38)', () => {
  it('STORY-011 AC-3 fx38 prints the collection, reporting and printing dates; the suggested date is the collection date, not the reporting date and not the printing date', () => {
    const r = runs.find((x) => x.fx.id.startsWith('fx38'))!;
    const dates = (r.fx.expected.document as unknown as { dates: { collection: string; reporting: string; printed: string } }).dates;
    expect(new Set([dates.collection, dates.reporting, dates.printed]).size, 'the three dates differ').toBe(3);
    const d = got.get(r.fx.id)!.date;
    expect(d === dates.collection, 'fx38 date is the collection date').toBe(true);
    expect(d === dates.reporting, 'fx38 date is not the reporting date').toBe(false);
    expect(d === dates.printed, 'fx38 date is not the printing date').toBe(false);
    expect(d).toBe(r.fx.expected.document.date);
  });
  it('STORY-011 AC-3 the same text with the collection line removed gives the reporting date, and with only the printing line gives nothing', () => {
    const r = runs.find((x) => x.fx.id.startsWith('fx38'))!;
    const dates = (r.fx.expected.document as unknown as { dates: { reporting: string } }).dates;
    const dd = (iso: string) => iso.split('-').reverse().join('-');
    const withoutCollected = r.texts.map((t) => t.replace(/Sample Collected:\s*\d{2}-\d{2}-\d{4}/, ''));
    expect(suggestMetadata(withoutCollected, POOL, POOL_IDS, GOLDEN_TODAY).date).toBe(dates.reporting);
    expect(withoutCollected.join(' ')).toContain(dd(dates.reporting));
    const printedOnly = r.texts.map((t) => t.replace(/Sample Collected:\s*\d{2}-\d{2}-\d{4}/, '').replace(/Reported:\s*\d{2}-\d{2}-\d{4}/, ''));
    expect((suggestMetadata(printedOnly, POOL, POOL_IDS, GOLDEN_TODAY).date ?? '') === '', 'a printing date alone is not suggested').toBe(true);
  });
});

describe('STORY-011 AC-4 golden: the person is the allowed profile that bears the printed name', () => {
  it('STORY-011 AC-4 where the printed patient is one of the allowed people, the suggested person is that profile; never another one', () => {
    const wrong: string[] = []; let right = 0; let expected = 0;
    for (const r of runs) {
      const want = poolIdOf(r.fx.expected.document.patient_name);
      const id = got.get(r.fx.id)!.personId ?? null;
      if (want !== null) { expected++; if (id === want) right++; }
      if (id !== null && id !== want) wrong.push(`${r.fx.id.slice(0, 4)} person wrong`);
    }
    expect(wrong, 'a wrong person is never suggested').toEqual([]);
    expect(expected).toBeGreaterThanOrEqual(25);
    expect(right / expected, `person recall ${right}/${expected}`).toBeGreaterThanOrEqual(targetOf('patientR'));
  });
  it('STORY-011 AC-4 with no allowed person named like the report (the pool lacks Test Patient A) no person is suggested on any fixture', () => {
    const pool = POOL.filter((p) => p.name !== 'Test Patient A');
    const ids = pool.map((p) => p.id);
    const hit: string[] = [];
    for (const r of runs) {
      if (r.fx.expected.document.patient_name !== 'Test Patient A') continue;
      if (suggestMetadata(r.texts, pool, ids, GOLDEN_TODAY).personId) hit.push(r.fx.id.slice(0, 4));
    }
    expect(hit).toEqual([]);
  });
});

describe('STORY-011 security 2.9 the golden tests read the synthetic fixtures only', () => {
  it('STORY-011 2.9 no golden test or harness of S5-A8 names the private fixtures folder or a variable for it', () => {
    const needle = new RegExp(`private${'-'}fixtures|PRIVATE${'_'}FIXTURES`, 'i');
    for (const f of ['STORY-008.type-suggestion.test.ts', 'STORY-011.metadata.test.ts', 'STORY-011.log-capture.test.ts', 'metadata-harness.ts']) {
      expect(readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'), f).not.toMatch(needle);
    }
  });
  it('STORY-011 2.9 a failing message of the field scorer names fixture id, field and kind and no value', () => {
    const s = score('lab', [{ id: 'fx99-x', expected: 'Secret Lab Name', predicted: 'Wrong Value Here' }, { id: 'fx98-y', expected: 'Another Lab', predicted: '' }]);
    expect(s.misses).toEqual(['fx99 lab wrong', 'fx98 lab missing']);
    expect(s.misses.join(' ')).not.toMatch(/Secret|Wrong Value|Another/);
  });
});
