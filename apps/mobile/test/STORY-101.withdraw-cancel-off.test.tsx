// STORY-101 AC9 (mobile): while the withdrawal is being saved, Cancel is off. Pressing it would close the screen as if nothing had happened, although the consent may be withdrawn.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byId, isDisabled } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { WithdrawConsentScreen } = await import('../src/WithdrawConsentScreen.tsx');

const DATES = { undoUntil: '2026-12-27T10:00:00Z', deleteBy: '2027-01-12T10:00:00Z', backupsGoneBy: '2027-01-19T10:00:00Z' };
const noop = () => {};
const cancelIsOff = (state: 'ready' | 'saving' | 'error', online = true) => isDisabled(byId(renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>
    <WithdrawConsentScreen name="Nani" kind="adult" dates={DATES} hasOpenInvite={false} state={state} online={online} onCancel={noop} onConfirm={noop} onDone={noop} />
  </I18nextProvider>), 'withdraw-cancel'));

it('STORY-101 AC9 Cancel is off only while the withdrawal is being saved', () => {
  expect(cancelIsOff('saving')).toBe(true);
  expect(cancelIsOff('ready')).toBe(false);
  expect(cancelIsOff('error')).toBe(false);
  expect(cancelIsOff('ready', false), 'offline').toBe(false);
});
