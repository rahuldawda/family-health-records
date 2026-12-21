// STORY-087 (design review of S4-9): progress is announced at most once a second; the owner is told when three months have passed.
import { describe, expect, it } from 'vitest';
import { exportIsDue, throttleProgress } from '../src/export/view.ts';

describe('STORY-087 progress throttle', () => {
  it('STORY-087 emits the first and the last, and at most one a second between them', () => {
    let t = 0; const got: number[] = [];
    const f = throttleProgress((p) => got.push(p.done), { now: () => t });
    for (let i = 1; i <= 200; i++) { t += 50; f({ done: i, total: 200 }); }
    expect(got[0]).toBe(1);
    expect(got.at(-1)).toBe(200);
    expect(got.length).toBeLessThanOrEqual(12);
  });
});

describe('STORY-087 SC-6 the quarterly line', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  it('STORY-087 90 days or more since the last export is due; fewer is not; none or garbage is not', () => {
    expect(exportIsDue('2026-09-21T00:00:00Z', now)).toBe(true);
    expect(exportIsDue('2026-09-22T00:00:00Z', now)).toBe(false);
    expect(exportIsDue(null, now)).toBe(false);
    expect(exportIsDue('not a date', now)).toBe(false);
  });
});
