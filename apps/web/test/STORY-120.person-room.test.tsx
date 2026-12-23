// STORY-120 AC5: the room of the person button is as high as the button when the name takes two lines, so the emergency card below does not move when the name arrives.
// A developer test: no layout here, so it reads the style sheet; no font is involved. The layout itself is measured by e2e/web/STORY-120-person-room.spec.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const narrow = css.match(/@container \(max-width: 25rem\) \{\n(?: {2}.*\n)+\}/)?.[0] ?? '';

describe('STORY-120 the person button on a narrow bar', () => {
  it.each([['.whose-button', '--type-label-line'], ["html[data-ui-mode='calm'] .whose-button", '--type-calm-label-line']])('STORY-120 AC5 %s and its room are two lines high', (selector, line) => {
    expect(narrow).toContain(`${selector} { min-height: calc(2 * var(${line}) + 2 * var(--space-3) + 4px); }`);
  });
});
