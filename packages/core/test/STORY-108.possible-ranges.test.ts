// STORY-108 (security M-D, and the data of the H-A, H-B and M-D fixtures). Synthetic numbers only. The ranges only ever make a value wait; see docs/clinical/s5-a12-accept-holds.md.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import data from '../src/extraction/possible-ranges.json' with { type: 'json' };
import words from '../src/extraction/specimen-words.json' with { type: 'json' };
import { nameKey } from '../src/extraction/matching.ts';
import { entries } from './helpers/dictionary.ts';

interface Range { unit: string; low: number; high: number; from: string; highFrom?: string; basis: { file: string; low?: number; high: number; quote?: string }[] }
const ranges = data.ranges as unknown as Record<string, Range>;
const outside = (code: string, v: number): boolean => v < ranges[code]!.low || v > ranges[code]!.high;

describe('STORY-108 possible ranges', () => {
  it('STORY-108 every marker has a range or is listed for a doctor, never both', () => {
    const withRange = Object.keys(ranges); const none = Object.keys(data.needsDoctor);
    expect(withRange.filter((c) => none.includes(c))).toEqual([]);
    expect([...withRange, ...none].sort()).toEqual(entries.map((e) => e.code).sort());
  });

  it('STORY-108 each range is in the marker\'s stored unit, names a source, and spans exactly its published rows', () => {
    for (const [code, r] of Object.entries(ranges)) {
      const e = entries.find((x) => x.code === code)!;
      const stored = e.canonical_unit.startsWith('ratio') ? 'ratio' : e.canonical_unit;
      expect(r.unit, code).toBe(stored);
      expect(Object.keys(data.sources), code).toContain(r.from);
      expect(r.low, code).toBeLessThan(r.high);
      if (r.from === 'PERCENT') { expect([r.unit, r.low, r.high], code).toEqual(['%', 0, 100]); continue; }
      expect(r.basis.length, code).toBeGreaterThan(0);
      // mimic-code gives upper limits only, each with the quoted line
      expect([r.low, r.high], code).toEqual([Math.min(...r.basis.flatMap((b) => (b.low === undefined ? [] : [b.low]))), Math.max(...r.basis.map((b) => b.high))]);
      if (r.highFrom) { expect(Object.keys(data.sources), code).toContain(r.highFrom); expect(r.basis.some((b) => b.high === r.high && (b.quote ?? '').includes('THEN null')), code).toBe(true); }
    }
  });

  it('STORY-108 a raised white count or glucose is possible: it does not wait for its size', () => {
    expect([outside('WBC', 100000), outside('GLU_FASTING', 600), outside('CREAT', 12), outside('HCT', 55)]).toEqual([false, false, false, false]);
  });

  it('STORY-108 the two impossible numbers of the finding are outside, the ordinary ones inside', () => {
    expect([outside('HGB', 132), outside('GLU_FASTING', 5.4), outside('HGB', 13.2), outside('GLU_FASTING', 98)]).toEqual([true, true, false, false]);
  });
});

const root = new URL('../../../fixtures/holds/', import.meta.url);
interface Case { fixture_id: string; synthetic: boolean; finding: 'H-A' | 'H-B' | 'M-D'; control: boolean; heading?: string; lone_line?: string; values: { value_text: string; marker_code: string | null; outcome: 'wait' | 'ok' }[] }
const cases = readdirSync(root).map((d) => JSON.parse(readFileSync(new URL(`${d}/expected.json`, root), 'utf8')) as Case);
function named(text: string): string[] {
  let k = ` ${nameKey(text)} `;
  for (const p of [...words.ignore].sort((a, b) => b.length - a.length)) k = k.split(` ${nameKey(p)} `).join(' ');
  return words.specimens.filter((s) => s.words.some((w) => k.includes(` ${nameKey(w)} `))).map((s) => s.specimen);
}

describe('STORY-108 the hold fixtures agree with the data', () => {
  it('STORY-108 all are synthetic and each finding has red cases', () => {
    expect(cases.every((c) => c.synthetic)).toBe(true);
    for (const f of ['H-A', 'H-B', 'M-D']) expect(cases.some((c) => c.finding === f && !c.control), f).toBe(true);
  });
  it('STORY-108 every H-A and H-B value is inside its range, so only its own finding makes it wait', () => {
    for (const c of cases.filter((x) => x.finding !== 'M-D')) for (const v of c.values) {
      // a two-line case has no marker to expect: the line the parser keeps reads as total cholesterol, today's wrong answer
      expect(outside(v.marker_code ?? 'CHOL_TOTAL', Number(v.value_text)), `${c.fixture_id} ${v.value_text}`).toBe(false);
    }
  });
  it.each(cases.filter((c) => c.finding === 'H-A'))('STORY-108 $fixture_id: the heading decides', (c) => {
    expect(named(c.heading!).length > 0).toBe(!c.control);
  });
  it.each(cases.filter((c) => c.finding === 'H-B'))('STORY-108 $fixture_id: the lone line is not a known heading', (c) => {
    expect(words.panelHeadings.map(nameKey)).not.toContain(nameKey(c.lone_line!));
  });
  it.each(cases.filter((c) => c.finding === 'M-D'))('STORY-108 $fixture_id: the range decides', (c) => {
    for (const v of c.values) expect(outside(v.marker_code!, Number(v.value_text))).toBe(v.outcome === 'wait');
  });
});
