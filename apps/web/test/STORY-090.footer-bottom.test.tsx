// STORY-090 / NAVIGATION 11.3 rule 4 (web, Calm Home): on a short page the footer sits at the bottom of the window, on a long page it follows the content. The browser decides the
// pixels; here: the free height has one taker (a spacer right before the footer), and the shell and the content are flex columns so the spacer can take it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { CalmTab } from '../src/CalmTab.tsx';

const css = readFileSync(resolve(import.meta.dirname, '../src/styles.css'), 'utf8');
const rule = (sel: string) => css.split('\n').filter((l) => l.trim().startsWith(sel) && /\{/.test(l)).join('\n');
const render = (tab: 'home' | 'reports') => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><CalmTab tab={tab} status="empty" role="member" onRetry={() => {}} /></I18nextProvider>);

describe('STORY-090 11.3 the Calm Home footer is at the bottom of a short page', () => {
  it('STORY-090 11.3 a spacer comes straight before the footer, with nothing between, and is hidden from the screen reader', () => {
    const html = render('home');
    expect(html).toMatch(/<div class="calm-grow" aria-hidden="true"><\/div><p class="disclaimer-footer disclaimer-footer--calm"/);
    expect(html.indexOf('calm-grow')).toBeLessThan(html.indexOf('data-testid="disclaimer-footer"'));
  });
  it('STORY-090 11.3 only Home has the footer, so only Home has the spacer', () => {
    expect(render('reports')).not.toContain('calm-grow');
  });
  it('STORY-090 11.3 the spacer grows, and the main area and the content are flex columns that fill the window, so the spacer has free height to take on a short page', () => {
    expect(rule('.calm-grow')).toMatch(/flex\s*:\s*1/);
    expect(rule('.calm-main, .calm-content')).toMatch(/display\s*:\s*flex/);
    expect(rule('.calm-main, .calm-content')).toMatch(/flex-direction\s*:\s*column/);
    expect(rule('.calm-content')).toMatch(/flex\s*:\s*1/);
    expect(rule('.calm {')).toMatch(/min-height\s*:\s*100vh/);
    expect(rule('.calm-main {')).toMatch(/flex\s*:\s*1/);
  });
  it('STORY-090 11.3 the spacer has no fixed or minimum height, so a long page is not pushed down and the footer never overlaps the content', () => {
    expect(rule('.calm-grow')).not.toMatch(/(^|[\s;{])(min-)?height\s*:|position\s*:\s*(absolute|fixed|sticky)/);
  });
});
