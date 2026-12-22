// STORY-011 AC-1, AC-3 (S5-A8) golden: date, patient name, lab and doctor from the text layer of every digital fixture (PDF.js, the web text path), against expected.json `document`. A non-empty value that differs counts as wrong.
// Precision = correct of non-empty, recall = correct of expected. fx38 prints three dates: the collection date must win. A fixture whose expected doctor is "N/A" (fx30: no doctor) expects an empty suggestion.
// Failure messages hold fixture id, field and kind (wrong or missing) only. Synthetic fixtures only; no private fixture path.
import { describe, expect, it } from 'vitest';
import { pageTextsOf, suggestMetadata } from '../../src/extraction/metadata.ts';
import { digitalFixtures, goldenConfig, textLayer } from './harness.ts';

const cfg = goldenConfig() as unknown as { suggest: { floors: Record<string, number>; targets: Record<string, number> } };
const target = (k: string): number => Math.max(cfg.suggest.floors[k]!, cfg.suggest.targets[k] ?? 0);
const PROFILES = [{ id: 'p-a', name: 'Test Patient A' }, { id: 'p-b', name: 'Test Patient B' }];
const NONE = new Set(['n/a']);
const FIELDS = [['date', 'date', 'date'], ['patient', 'patientName', 'patient_name'], ['lab', 'lab', 'lab_name'], ['doctor', 'doctor', 'doctor']] as const;
const runs = async () => Promise.all(digitalFixtures().map(async (fx) => ({ fx, m: suggestMetadata(pageTextsOf(await textLayer(fx)), PROFILES, undefined, '2026-12-22') })));
const expectedOf = (v: string): string => (NONE.has(v.trim().toLowerCase()) ? '' : v);

describe('STORY-011 AC-1 metadata suggestions on the digital fixtures', () => {
  it('STORY-011 precision and recall per field meet the targets; a miss is listed as fixture, field, kind', async () => {
    const all = await runs(); const misses: string[] = []; const rows: string[] = [];
    for (const [name, got, want] of FIELDS) {
      let nonEmpty = 0; let correct = 0; let expected = 0;
      for (const { fx, m } of all) {
        const g = ((m as unknown as Record<string, string | null>)[got] ?? '') as string; const w = expectedOf((fx.expected.document as unknown as Record<string, string>)[want]!);
        if (w !== '') expected++;
        if (g !== '') { nonEmpty++; if (g === w) correct++; else misses.push(`${fx.id} ${name} wrong`); } else if (w !== '') misses.push(`${fx.id} ${name} missing`);
      }
      const p = nonEmpty === 0 ? 1 : correct / nonEmpty; const r = expected === 0 ? 1 : correct / expected;
      rows.push(`${name} P=${p.toFixed(3)} R=${r.toFixed(3)} (${correct}/${nonEmpty}/${expected})`);
      const key = name === 'patient' ? 'patient' : name;
      expect(p, `${rows.join('; ')} misses: ${misses.join(', ')}`).toBeGreaterThanOrEqual(target(`${key}P`));
      expect(r, `${rows.join('; ')} misses: ${misses.join(', ')}`).toBeGreaterThanOrEqual(target(`${key}R`));
    }
  });
  it('STORY-011 AC-3 fx38 prints collected, reported and printed dates: the suggestion is the collection date (expected.json agrees)', async () => {
    const fx38 = (await runs()).find((r) => r.fx.id.startsWith('fx38'))!;
    expect(fx38.fx.expected.document.date).toBe('2026-07-08');
    expect(fx38.m.date).toBe('2026-07-08');
  });
  it('STORY-011 AC-4 a profile named on the report is matched on the fixtures that name one (Test Patient A, or B on the vaccination record)', async () => {
    for (const { fx, m } of await runs()) expect(m.personId, fx.id).toBe(fx.expected.document.patient_name === 'Test Patient B' ? 'p-b' : 'p-a');
  });
});
