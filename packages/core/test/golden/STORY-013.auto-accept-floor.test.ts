// STORY-013 / STORY-012 AC-6 (golden, owner decision O1): with the shipped floors, over every synthetic digital fixture, no value that reaches the charts without a person is wrong, and the
// floor still lets most right values through (the number is in docs/architecture/auto-accept-floors.md). A change that makes one wrong value auto-accepted fails here.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../../src/extraction/extract.ts';
import { goldenRuns, wilsonLower } from './harness.ts';

const runs = () => goldenRuns((pages) => extractValues(pages, { source: 'digital' }));

describe('STORY-013 golden: the auto-accept floor on the digital fixtures', () => {
  it('STORY-013 AC-1 every auto_accepted value on the golden set is right in every field (marker, name, value, unit, range, flag): zero wrong', async () => {
    const wrong: string[] = [];
    let accepted = 0;
    for (const r of await runs()) {
      for (const p of r.out.pairs) if (p.predicted.verification_status === 'auto_accepted') { accepted++; if (!p.fieldsOk) wrong.push(`${r.fx.id} ${p.expected.marker_code} ${p.wrong.join(',')}`); }
      for (const x of r.out.extra) if (x.verification_status === 'auto_accepted') wrong.push(`${r.fx.id} extra row ${x.marker_code}`);
    }
    expect(wrong).toEqual([]);
    expect(accepted).toBeGreaterThan(100);
  });

  it('STORY-013 AC-1 the floor plus the dictionary holds still let most of the expected values through (124 of 157 when set), and the Wilson 95 percent lower bound of their precision is at least 0.96', async () => {
    const rs = await runs();
    const expected = rs.reduce((s, r) => s + r.fx.expected.values.length, 0);
    const accepted = rs.reduce((s, r) => s + r.out.pairs.filter((p) => p.predicted.verification_status === 'auto_accepted' && p.fieldsOk).length, 0);
    expect(accepted / expected, `${accepted}/${expected}`).toBeGreaterThanOrEqual(0.75);
    expect(wilsonLower(accepted, accepted)).toBeGreaterThanOrEqual(0.96);
  });

  it('STORY-013 AC-1 (O1 round 2) no value the dictionary holds (lookalike, review context, ambiguous label, inequality, an unverified label or unit) is ever auto-accepted on the golden set', async () => {
    for (const r of await runs()) for (const v of r.values) if (v.hold !== null) expect(v.verification_status, `${r.fx.id} ${v.raw_name} ${v.hold}`).toBe('pending');
  });

  it('STORY-013 AC-1 a fuzzy match is never auto-accepted: no auto_accepted value has a marker the matcher only suggested (every such value has marker_code null)', async () => {
    for (const r of await runs()) for (const v of r.values) if (v.marker_code === null) expect(v.verification_status, `${r.fx.id} ${v.raw_name}`).toBe('pending');
  });

  it('STORY-013 AC-2 a value that is not auto-accepted stays pending with a reason to look: nothing is dropped', async () => {
    for (const r of await runs()) for (const v of r.values) if (v.verification_status !== 'auto_accepted') expect([v.verification_status, v.review, v.chart_eligible], `${r.fx.id} ${v.raw_name}`).toEqual(['pending', true, false]);
  });
});
