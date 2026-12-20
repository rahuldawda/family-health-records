// STORY-101 (mobile), design review B2 and M1: the confirm and done lines do not promise an undo to someone who cannot undo; a failed preview shows the load failure with "Try again", not "Loading..." for ever.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byId, pageText } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { WithdrawConsentScreen } = await import('../src/WithdrawConsentScreen.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const dates = { undoUntil: '2026-12-27T10:00:00Z', deleteBy: '2027-01-12T10:00:00Z', backupsGoneBy: '2027-01-19T10:00:00Z' };
const scr = (o: Record<string, unknown>) => render(<WithdrawConsentScreen name="Nani" kind="adult" dates={dates} hasOpenInvite={false} state="ready" online onCancel={noop} onConfirm={noop} onDone={noop} {...o} />);

describe('STORY-101 B2 a caregiver who cannot undo is not promised an undo', () => {
  it('STORY-101 B2 the confirm step says who can undo, with the date and time', () => {
    const t = pageText(scr({ mayUndo: false }));
    expect(t).toContain("After this you will not see Nani's page. Only the owner or the person who added Nani can undo this, until 27 Dec 2026, 3:30 pm.");
    expect(t).not.toContain('You can undo this until');
  });
  it('STORY-101 B2 the done line says who can undo', () => {
    expect(pageText(scr({ mayUndo: false, state: 'done' }))).toContain("Nani's page is hidden. Only the owner or the person who added Nani can undo this, until 27 Dec 2026, 3:30 pm.");
  });
  it('STORY-101 B2 the owner and the creator keep the existing lines', () => {
    expect(pageText(scr({}))).toContain('You can undo this until 27 Dec 2026, 3:30 pm.');
  });
});

describe('STORY-101 M1 a failed preview', () => {
  it('STORY-101 M1 shows the load failure and Try again, not Loading...', () => {
    const html = scr({ dates: null, state: 'error' });
    expect(pageText(html)).not.toContain('Loading');
    expect(pageText(html)).toContain('Try again');
    expect(byId(html, 'withdraw-retry')).toBeDefined();
  });
});
