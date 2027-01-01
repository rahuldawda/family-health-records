// STORY-133 (web): Home on a laptop while it reads, and when it can't.
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import type { SummaryView } from '@fhr/core';
import { SummaryRegion } from '../src/summary/SummaryRegion.tsx';

const i18n = createI18n({ locale: 'en-IN' });
const draw = (view: SummaryView, laptop = true) => renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}><SummaryRegion view={view} laptop={laptop} online /></I18nextProvider>);
const text = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

describe('STORY-133 the states of Home on a laptop (web)', () => {
  it('STORY-133 AC23 while it reads: one line for a screen reader, and still grey lines that say nothing', () => {
    const html = draw({ kind: 'loading' } as SummaryView);
    expect(text(html)).toBe('Getting the results...'); expect(html).toMatch(/aria-hidden="true" data-testid="look-loading"/);
    expect(html).not.toMatch(/animat/); expect(draw({ kind: 'loading' } as SummaryView, false)).not.toContain('look-loading');
  });
  it('STORY-133 AC23 a read that failed or had no connection says so and can be tried again', () => {
    const failed = draw({ kind: 'error' } as SummaryView); const offline = draw({ kind: 'offline' } as SummaryView);
    for (const html of [failed, offline]) { expect(html).toContain('data-testid="summary-retry"'); expect(html).toContain('look-icon'); }
    expect(failed).toContain('role="alert"'); expect(text(offline)).toContain('Needs a connection');
  });
});
