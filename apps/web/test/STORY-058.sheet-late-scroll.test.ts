// STORY-058: the browser's own scroll to a focused row may run after reveal() (WebKit scrolls from a timer), so the rows carry a scroll margin of the head's height.
// A developer test: no layout here, so it reads the source. The behaviour is measured by e2e/web/STORY-058-sheet-late-scroll.spec.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('STORY-058 a row stays clear of the head whenever the browser scrolls', () => {
  it('STORY-058 where the head is sticky, the rows have a scroll margin of its height', () => {
    const sticky = /@media \(min-height: 480px\) \{\n(?: {2}.*\n)+\}/.exec(read('../src/styles.css'))?.[0] ?? '';
    expect(sticky).toContain('.whose-row { scroll-margin-top: calc(var(--whose-head-h, 0px) + 8px); scroll-margin-bottom: 8px; }');
  });
  it('STORY-058 the sheet tells the stylesheet the height of its head, and again when it changes', () => {
    const src = read('../src/person/PersonSheet.tsx');
    expect(src).toContain("d.style.setProperty('--whose-head-h', `${head.offsetHeight}px`)");
    expect(src).toContain('new ResizeObserver(measure)');
  });
});
