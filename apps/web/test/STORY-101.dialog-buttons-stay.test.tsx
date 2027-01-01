// STORY-101 AC9 (web): the withdraw text is longer than a small window (360x740, since the words of OD-051). The text scrolls; "Cancel" and "Withdraw consent" stay at the bottom edge,
// so they do not move when the server's dates arrive. The browser suite measures the positions and the keyboard focus (e2e/web/STORY-101-withdraw-dialog-focus.dev.spec.ts); here, without a layout:
// which buttons are in the part that stays, and the rules that keep the others clear of it.
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { WithdrawConsentDialog } from '../src/WithdrawConsentDialog.tsx';
import { all, byId } from './helpers/html.ts';

const noop = () => {};
const dates = { undoUntil: '2026-12-27T10:00:00Z', deleteBy: '2027-01-12T10:00:00Z', backupsGoneBy: '2027-01-19T10:00:00Z' };
const show = (d: typeof dates | null, state: 'ready' | 'saving' | 'error' = 'ready') => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><WithdrawConsentDialog name="Nani" kind="adult" dates={d} hasOpenInvite={false} state={state} online onCancel={noop} onConfirm={noop} onDone={noop} /></I18nextProvider>);
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const inWindow = /@media \(min-height: 480px\) \{\n( {2}\.dialog-actions \{[^}]*\}\n(?: {2}.*\n)*)\}/.exec(css)?.[1] ?? '';

describe('STORY-101 AC9 the buttons of the withdraw dialog stay in place (web)', () => {
  it.each([['loading', null, 'ready'], ['loaded', dates, 'ready'], ['failed to load', null, 'error'], ['loaded, the withdrawal failed', dates, 'error'], ['loaded, saving', dates, 'saving']] as const)('STORY-101 AC9 dates %s: Cancel and Withdraw are in the part that stays, and no text is', (_, d, state) => {
    const bar = all(show(d, state), (e) => e.attrs['class'] === 'dialog-actions');
    expect(bar).toHaveLength(1);
    expect(all(bar[0]!, () => true).map((e) => e.attrs['data-testid'])).toEqual(['withdraw-cancel', 'withdraw-confirm']);
  });
  it('STORY-101 AC9 that part is held at the bottom edge, with a background of its own, unless the window is low', () => {
    const rule = /\.dialog-actions \{([^}]*)\}/.exec(inWindow)?.[1] ?? '';
    expect(rule).toMatch(/position: sticky/);
    expect(rule).toMatch(/bottom: calc\(-1 \* var\(--space-5\)\)/);
    expect(rule).toMatch(/background: var\(--color-surface-container-high\)/);
  });
  it('STORY-101 AC9 the dates did not load: "Try again" is in the text, clear of the part that stays, also when the keyboard reaches it', () => {
    const html = show(null, 'error');
    expect(all(byId(html, 'withdraw-body')!, (e) => e.attrs['data-testid'] === 'withdraw-retry')).toHaveLength(1);
    expect(inWindow).toContain('#withdraw-body .btn { margin-bottom: var(--space-5); scroll-margin-bottom: calc(var(--dialog-actions-h, 0px) + 8px); }');
  });
  it('STORY-101 AC9 a line is drawn over that part only while text is hidden below; the dialog tells the stylesheet so, and how high the part is', () => {
    expect(inWindow).toMatch(/\.dialog-native\[data-more\] \.dialog-actions \{ box-shadow: /);
    const src = readFileSync(new URL('../src/WithdrawConsentDialog.tsx', import.meta.url), 'utf8');
    expect(src).toContain("el.style.setProperty('--dialog-actions-h', `${bar.offsetHeight}px`)");
    expect(src).toContain("el.toggleAttribute('data-more', ");
    expect(src).toContain('new ResizeObserver(follow)');
    expect(src).toContain('onScroll={follow}');
  });
});
