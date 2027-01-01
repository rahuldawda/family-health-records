// STORY-028 (developer tests, web): the design-review fixes. The qa-lead's acceptance tests are separate, protected files.
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { SummaryRegion } from '../src/summary/SummaryRegion.tsx';
import { content, fine, high } from './helpers/summary-fixtures.ts';
import { LICENCES } from '../src/disclaimer/licences.generated.ts';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const render = (look: 'standard' | 'calm') => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><SummaryRegion view={content([high('K', '6.1', '2026-03-01', 'mmol/L'), fine('GLU_FASTING', '90', '2026-02-01')])} look={look} /></I18nextProvider>);

describe('STORY-028 design fixes (web)', () => {
  it('STORY-028 AC-6 Calm has one column below 64rem; Standard has two from 48rem', () => {
    // at most two, one where a card would be under 15rem (design, section 153); measured in e2e/web/STORY-073-design-153.dev.spec.ts
    expect(css).toContain('@media (min-width: 48rem) { .summary--standard .summary-grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, max(15rem, calc((100% - var(--space-3)) / 2))), 1fr)); } }');
    expect(css).toMatch(/@media \(min-width: 64rem\) \{ \.summary--calm \.summary-grid \{ grid-template-columns: repeat\(2/);
    expect(css).not.toMatch(/48rem\) \{[^}]*\.summary--calm \.summary-grid/);
  });
  it('STORY-028 AC-6 STORY-120 AC3 at 1280 only Values to check goes right; the rest stays in the main flow, and the layout hangs on the wrapper that is there from the start', () => {
    const block = css.slice(css.indexOf('@media (min-width: 80rem) {\n  .home:has'));
    expect(block).toContain('.home:has(> .home-results) > *, .home > .home-results > * { grid-column: 1 / -1; }');
    expect(block.match(/grid-column: 2/g)!.length).toBe(1);
    expect(css).not.toContain(':has(> .summary)');
  });
  it('STORY-028 a plain card is read in browse mode: its label is real text, its role is group (so aria-label is allowed), and the visual copy is hidden', () => {
    const html = render('standard');
    const card = /<div[^>]*data-testid="summary-card-K"[^>]*>/.exec(html)![0];
    expect(card).toContain('role="group"');
    expect(card).toContain('aria-label=');
    expect(html).toMatch(/data-testid="summary-card-K"[^>]*><span class="summary-sr">Potassium[^<]*High[^<]*<\/span>/);
    expect(html).toContain('aria-hidden="true"');
  });
  it('STORY-028 Calm range and change use the Calm body token; date and "Reported as" use the Calm body-small token, as on Android', () => {
    expect(css).toMatch(/\.summary--calm \.summary-body, \.summary--calm \.summary-change \{ font-size: var\(--type-calm-body-size\)/);
    expect(css).toMatch(/\.summary--calm \.summary-small \{ font-size: var\(--type-calm-body-small-size\)/);
    const html = render('calm');
    expect(html).toMatch(/class="summary-body" data-testid="summary-range-/);
    expect(html).toMatch(/class="summary-small summary-date" data-testid="summary-date-/);
  });
  it('STORY-028 the Material Icons notice (Apache-2.0, source and licence URL) is in the About licence list', () => {
    expect(LICENCES).toContain('Material Icons by Google');
    expect(LICENCES).toContain('https://github.com/google/material-design-icons');
    expect(LICENCES).toContain('Apache-2.0');
    expect(LICENCES).toContain('https://www.apache.org/licenses/LICENSE-2.0');
  });
});
