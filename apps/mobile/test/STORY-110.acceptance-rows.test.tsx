// STORY-110 AC12 AC15 (Android, qa-lead): both screens offer "Download my data" and "Delete my account" below the emergency card, and say who the owner is after a transfer.
// Proposed props, one place to change: `again.onDownload`, `again.onDelete`, `again.newOwner`; the same names on UpdateNeededScreen.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { CONSENT_VERSIONS } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { byId, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { ConsentFlowScreen } = await import('../src/ConsentFlowScreen.tsx');
const { UpdateNeededScreen } = await import('../src/UpdateNeededScreen.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const rows = { onDownload: noop, onDelete: noop };
const again = (newOwner?: string) => render(<ConsentFlowScreen textVersions={CONSENT_VERSIONS} memberCount={3} onClosed={noop} onAcknowledged={noop} onOpenPolicy={noop} again={{ familyCanSee: true, withdrewBefore: false, saving: false, error: null, online: true, onAgree: noop, onEmergency: noop, ...rows, ...(newOwner ? { newOwner } : {}) }} />);
const update = () => render(<UpdateNeededScreen familyCanSee onSignOut={noop} onEmergency={noop} {...rows} />);
const id = (html: string, testId: string) => { const el = byId(html, testId); return el ? text(el) : null; };
const at = (html: string, testId: string) => html.indexOf(`data-testid="${testId}"`);

describe('STORY-110 AC12 "Your data" (Android)', () => {
  it('STORY-110 AC12 the "agree again" screen offers both rows, after the emergency card', () => {
    const html = again();
    expect(id(html, 'consent-again-data')).toBe('Your data');
    expect(id(html, 'consent-again-download')).toContain('Download my data');
    expect(id(html, 'consent-again-delete')).toContain('Delete my account');
    const order = ['consent-again-emergency', 'consent-again-data', 'consent-again-download', 'consent-again-delete'].map((i) => at(html, i));
    expect(order.every((v) => v >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('STORY-110 AC12 the "needs an update" screen offers both rows too', () => {
    const html = update();
    expect(id(html, 'consent-again-data')).toBe('Your data');
    expect(id(html, 'consent-again-download')).toContain('Download my data');
    expect(id(html, 'consent-again-delete')).toContain('Delete my account');
  });
  it('STORY-110 AC15 after a transfer the screen names the new owner and says the account can be deleted', () => {
    expect(id(again('Asha'), 'consent-again-can-delete')).toBe('Asha is now the owner. You can delete your account now.');
    expect(byId(again(), 'consent-again-can-delete')).toBeNull();
  });
});
