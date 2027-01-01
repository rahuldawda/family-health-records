// STORY-101 AC9 (web): the withdraw text is longer than a small window (360x740, since the words of OD-051). The text scrolls; "Cancel" and "Withdraw consent" stay at the bottom edge,
// so they do not move when the server's dates arrive. The browser suite measures the positions; here: both buttons, and only they, are in the part that stays.
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { WithdrawConsentDialog } from '../src/WithdrawConsentDialog.tsx';
import { all } from './helpers/html.ts';

const noop = () => {};
const dates = { undoUntil: '2026-12-27T10:00:00Z', deleteBy: '2027-01-12T10:00:00Z', backupsGoneBy: '2027-01-19T10:00:00Z' };

describe('STORY-101 AC9 the buttons of the withdraw dialog stay in place (web)', () => {
  it.each([['loading', null], ['loaded', dates]] as const)('STORY-101 AC9 dates %s: Cancel and Withdraw are in the part that stays, and no text is', (_, d) => {
    const html = renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><WithdrawConsentDialog name="Nani" kind="adult" dates={d} hasOpenInvite={false} state="ready" online onCancel={noop} onConfirm={noop} onDone={noop} /></I18nextProvider>);
    const bar = all(html, (e) => e.attrs['class'] === 'dialog-actions');
    expect(bar).toHaveLength(1);
    expect(all(bar[0]!, () => true).map((e) => e.attrs['data-testid'])).toEqual(['withdraw-cancel', 'withdraw-confirm']);
  });
  it('STORY-101 AC9 that part is held at the bottom edge, with a background of its own, unless the window is low', () => {
    const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
    const rule = /@media \(min-height: 480px\) \{\n\s*\.dialog-actions \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/position: sticky/);
    expect(rule).toMatch(/bottom: calc\(-1 \* var\(--space-5\)\)/);
    expect(rule).toMatch(/background: var\(--color-surface-container-high\)/);
  });
});
