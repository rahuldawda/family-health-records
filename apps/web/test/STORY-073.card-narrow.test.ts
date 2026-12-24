// STORY-073 AC3 (developer test): the summary cards' narrow layout must not hang on a rem container query. Chromium can keep the old answer of one when only the root font size changes and the
// container's width does not, and marker names stay split (seen in e2e/web/STORY-073-card-names.spec.ts). The layout itself is measured there, in a browser.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
/** Every @container block, without its comment lines. */
const queries = css.match(/^@container[^\n]*\{(?:[^\n]*\}$|\n(?: {2}.*\n)+\})/gm) ?? [];

describe('STORY-073 summary cards at large text', () => {
  it('STORY-073 AC3 no @container block styles the summary cards or their names', () => {
    expect(queries.length).toBeGreaterThan(0);
    expect(queries.filter((q) => /\.summary-(grid|card|name|see)/.test(q))).toEqual([]);
  });
});
