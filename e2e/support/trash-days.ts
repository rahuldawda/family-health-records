// STORY-009: no imports here, so that a browser test can use it without loading the Android seeds (qa-lead).
/** A report moved to the Trash five days before the run, at 10:00 UTC (the same day in India), and the day it is deleted for good: 30 days later. Both are 'YYYY-MM-DD'. */
export function trashDays(now: number = Date.now()): { moved: string; gone: string } {
  const day = (n: number) => new Date(now + n * 86_400_000).toISOString().slice(0, 10);
  return { moved: day(-5), gone: day(25) };
}
