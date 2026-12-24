// STORY-010 AC-3 (golden, qa-lead): two different files of one synthetic report, each read by the product's own pipeline (PDF text, parser, metadata suggestions), are the same content.
// In v1 only digital PDFs are read, so the pair is fx01 and fx36 (the same report exported again as another file). The story's pair, the digital PDF and a PHOTO of the print, needs OCR and is owed with
// S6-A1 (SLICE5_6_PLAN): it is not covered here. Synthetic fixtures only.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { isContentDuplicate, type ContentKey } from '../../src/extraction/duplicates.ts';
import { extractValues } from '../../src/extraction/extract.ts';
import { suggestMetadata } from '../../src/extraction/metadata.ts';
import { GOLDEN_TODAY, POOL, POOL_IDS, textRuns, type TextRun } from './metadata-harness.ts';

const keyOf = (r: TextRun): ContentKey => {
  const m = suggestMetadata(r.texts, POOL, POOL_IDS, GOLDEN_TODAY);
  return { date: m.date || null, lab: m.lab || null, values: extractValues(r.pages).flatMap((v) => (v.marker_code !== null && v.value_normalised !== null ? [{ markerCode: v.marker_code, normalised: v.value_normalised }] : [])) };
};
let runs: TextRun[]; let keys: Map<string, ContentKey>;
beforeAll(async () => { runs = await textRuns(); keys = new Map(runs.map((r) => [r.fx.id.slice(0, 4), keyOf(r)])); }, 120_000);

describe('STORY-010 AC-3 the same report as another file is found by its content', () => {
  it('STORY-010 AC-3 the two files are different files, and each gives a date, a lab and at least five values', () => {
    const bytes = ['fx01', 'fx36'].map((s) => readFileSync(runs.find((r) => r.fx.id.startsWith(s))!.fx.pdf!));
    expect(bytes[0]!.equals(bytes[1]!), 'otherwise the same-file check of STORY-009 would do').toBe(false);
    for (const s of ['fx01', 'fx36']) { const k = keys.get(s)!; expect(k.date, s).not.toBeNull(); expect(k.lab, s).not.toBeNull(); expect(k.values.length, s).toBeGreaterThanOrEqual(5); }
  });
  it('STORY-010 AC-3 fx01 and fx36 are content duplicates, in both directions', () => {
    expect(isContentDuplicate(keys.get('fx01')!, keys.get('fx36')!)).toBe(true);
    expect(isContentDuplicate(keys.get('fx36')!, keys.get('fx01')!)).toBe(true);
  });
  it('STORY-010 AC-3 no other two digital fixtures are taken for the same report', () => {
    const ids = [...keys.keys()].sort(); const same: string[] = [];
    expect(ids.length).toBeGreaterThanOrEqual(30);
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (isContentDuplicate(keys.get(ids[i]!)!, keys.get(ids[j]!)!)) same.push(`${ids[i]} ${ids[j]}`);
    expect(same).toEqual(['fx01 fx36']);
  });
});
