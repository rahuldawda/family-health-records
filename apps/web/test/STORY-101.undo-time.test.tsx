// STORY-101 AC9 AC10 (web), compliance M3: the undo deadline is shown with the time in India time, "27 Dec 2026, 3:30 pm" (docs/testing/SLICE4_ACCEPTANCE.md, S4-4, "Undo deadline format").
// The server refuses undo from exactly t + 7 days, so a date alone is wrong on the last morning. Pins the zone (Asia/Kolkata, not UTC and not the browser's) and the 12-hour edge cases.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { PersonScreen } from '../src/PersonScreen.tsx';
import { WithdrawConsentDialog } from '../src/WithdrawConsentDialog.tsx';
import { byId, pageText, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const NANI = { id: 'p-x', name: 'Nani', age: 76, relationship: 'parent', hasLogin: false, waiting: false };
const CASES: [string, string][] = [
  ['2026-12-27T10:00:00Z', '27 Dec 2026, 3:30 pm'],
  ['2026-12-27T20:30:00Z', '28 Dec 2026, 2:00 am'], // India is already on the next day: the date moves with the time zone
  ['2026-12-27T06:30:00Z', '27 Dec 2026, 12:00 pm'], // noon
  ['2026-12-26T18:30:00Z', '27 Dec 2026, 12:00 am'], // midnight is 12:00 am, not 0:00
  ['2026-12-27T03:35:00Z', '27 Dec 2026, 9:05 am'], // no leading zero on the hour, two digits of minutes
];
describe.each(CASES)('STORY-101 AC10 M3 undo until %s is shown as "%s"', (iso, shown) => {
  it('STORY-101 AC10 M3 the banner says the date and the time in India time', () => {
    const html = render(<PersonScreen person={NANI} canWithdraw canUndo withdrawal={{ undoUntil: iso, deleteBy: '2027-01-12T10:00:00Z' }} now="2026-12-22T10:00:00Z" online onBack={noop} onWithdraw={noop} onUndo={noop} onRetry={noop} />);
    expect(text(byId(html, 'person-withdrawn-banner'))).toBe(`Consent withdrawn. You can undo this until ${shown}.`);
  });
  it('STORY-101 AC9 M3 the confirm step and the done step say the same', () => {
    const dates = { undoUntil: iso, deleteBy: '2027-01-12T10:00:00Z', backupsGoneBy: '2027-01-19T10:00:00Z' };
    const d = (state: 'ready' | 'done') => render(<WithdrawConsentDialog name="Nani" kind="adult" dates={dates} hasOpenInvite={false} state={state} online onCancel={noop} onConfirm={noop} onDone={noop} />);
    expect(pageText(d('ready'))).toContain(`You can undo this until ${shown}.`);
    expect(pageText(d('done'))).toContain(`Nani's consent is withdrawn. You can undo this until ${shown}.`);
  });
});

describe('STORY-101 AC10 M3 only the undo deadline gets a time', () => {
  it('STORY-101 AC9 M3 the deletion and backup dates stay dates', () => {
    const dates = { undoUntil: '2026-12-27T10:00:00Z', deleteBy: '2027-01-12T10:00:00Z', backupsGoneBy: '2027-01-19T10:00:00Z' };
    const t = pageText(render(<WithdrawConsentDialog name="Nani" kind="adult" dates={dates} hasOpenInvite={false} state="ready" online onCancel={noop} onConfirm={noop} onDone={noop} />));
    expect(t).toContain('deleted by 12 Jan 2027. Every backup copy will be gone by 19 Jan 2027.');
  });
});
