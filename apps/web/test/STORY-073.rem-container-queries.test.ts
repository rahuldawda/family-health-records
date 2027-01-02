// STORY-073 AC3 (developer test): Chromium can keep the old answer of a @container query with a rem length when only the root font size changes and the container's width does not. Two were seen to:
// the summary cards (17rem) and the initials in the person sheet (14rem). Both are now clamp() on cqi. A new rem container query has to be probed in a real page first (100% to 200% text and back,
// with the element already on screen) and then listed here with what was found.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = new URL('../src/', import.meta.url);
const found = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css')).sort().flatMap((f) =>
  [...readFileSync(new URL(f.replaceAll('\\', '/'), src), 'utf8').matchAll(/^\s*@container\s+([^{]*\drem[^{]*?)\s*\{/gm)].map((m) => `${f.replaceAll('\\', '/')}: ${m[1]}`));

/** Probed on 24 Dec 2026 in Chromium, 50 loads at CPU 1x and 4x, none stale. reports.css was probed with layout C, 100% to 200% and back, at 900, 1184 and 1280 (at 1184 its box keeps 864 px while the
 *  text grows); the others before layout C. */
const PROBED = [
  // marker names in the trends and on report cards: the same mechanism; STORY-073-marker-names draws them after the text size changes with the page open
  'reports/reports.css: (max-width: 13.5rem)', // probed with the trends one below at 320: 25 cycles of 100, 200, 100% at CPU 1x and 4x, none stale
  // the new look (STORY-133): Home and the emergency card at 768, 1024, 1280 and 1440, 100 to 400% and back with the page open, CPU 1x and 4x, 2 Jan 2027: 5,600 checks, none stale. The rows on a phone
  // had a query at 16.99rem that was stale at 390 (360 of 3,988 checks); they are clamped on cqi now (35,560 checks, none stale)
  'look.css: (max-width: 67.49rem)',
  'look.css: (max-width: 61.99rem)', // the rows of Home on two lines, probed like the others
  'look.css: (max-width: 51.99rem)',
  'look.css: (max-width: 33.99rem)',
  'look.css: (max-width: 67.99rem)',
  'look.css: (max-width: 29.99rem)', // the values of a report beside the paper, the same four widths and sizes
  'trends/trends.css: (max-width: 13.5rem)', // the legend and the point details, apart from the list row and the title at 17rem
  'trends/trends.css: (max-width: 17rem)',
  'styles.css: (max-width: 13.5rem)', // marker names on "Check this value": 50 loads at 1x and 4x, both looks at 360, 100 to 200% and back, none stale
  'corrections/corrections.css: (max-width: 17rem)', // the same mechanism, on the value sheet's title; STORY-014-words-whole draws it at 200%
  'reports/reports.css: (max-width: 53.99rem)',
  'styles.css: calm (inline-size >= 48rem)',
  'styles.css: calm (inline-size < 20rem)',
  'styles.css: calm (inline-size < 48rem)',
  'styles.css: (max-width: 25rem)',
  'styles.css: (max-width: 12.5rem)',
  'styles.css: (max-width: 17rem)',
  'styles.css: (max-width: 25rem)',
];

describe('STORY-073 rem container queries', () => {
  it('STORY-073 AC3 there is no rem @container query that was not probed for a stale answer', () => {
    expect([...found].sort()).toEqual([...PROBED].sort());
  });
});
