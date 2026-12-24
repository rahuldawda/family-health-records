// STORY-104 AC1 (web): one large, left-aligned, wrapping h1 on every screen. Computed sizes at 200% are in e2e/web/STORY-104-layout-parts.spec.ts.
// The 16% of window width cap on the title stays (design ruling 23 Dec 2026; team lead ruling on the layout C check).
import { describe, expect, it } from 'vitest';
import { PageTitle } from '../src/Heading.tsx';
import { declsOf } from './helpers/css-rules.ts';
import { all, text } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

describe('STORY-104 AC1 large title', () => {
  it('STORY-104 AC1 the title is the page h1 and takes focus', () => {
    const h1 = all(render(<PageTitle>Settings</PageTitle>), (e) => e.tag === 'h1');
    expect(h1.map(text)).toEqual(['Settings']);
    expect(h1[0]!.attrs['tabindex']).toBe('-1');
  });
  it.each(['.page-title', '.home-title'])('STORY-104 AC1 %s uses type.headline, is not centred and is never truncated', (selector) => {
    const d = declsOf(selector);
    expect(d['font-size']).toContain('var(--type-headline-size)');
    expect(d['font-weight']).toBe('var(--type-headline-weight)');
    expect(d['text-align'] ?? 'start').not.toBe('center');
    expect([d['text-overflow'], d['white-space'], d['-webkit-line-clamp'], d['position']]).not.toContain('ellipsis');
    expect(d['white-space'] ?? 'normal').not.toBe('nowrap');
    expect(d['position'] ?? 'static').toBe('static');
  });
});
