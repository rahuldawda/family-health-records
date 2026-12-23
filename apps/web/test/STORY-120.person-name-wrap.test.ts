// STORY-120 AC5: a long name of one word wraps inside the button it stands in, at 360 and large text; it is never cut off or pushed off the screen.
// A developer test: no layout here, so it reads the style sheet. Buttons never split a word otherwise (styles.css), so each button that carries a name says so.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const rule = /^([^{}\n]+) \{ overflow-wrap: anywhere; word-break: normal; \}$/m.exec(css);
const selectors = rule?.[1]?.split(', ') ?? [];

describe('STORY-120 a name in a button', () => {
  it.each(['.whose-button', '.ec-call', '.upload-repeat .btn'])('STORY-120 AC5 %s may break a long name', (selector) => {
    expect(selectors).toContain(selector);
  });
  it('STORY-120 AC5 the rule comes after the one that keeps words whole in every button, so it wins', () => {
    expect(rule?.index ?? -1).toBeGreaterThan(css.indexOf('.btn, .appnav-item { overflow-wrap: normal;'));
  });
});
