// STORY-110 AC12 AC15 (web, qa-lead): both screens offer "Download my data" and "Delete my account", on every step, and say who the owner is after a transfer.
// Proposed props, one place to change: `again.onDownload`, `again.onDelete`, `again.newOwner`; the same names on UpdateNeededScreen.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { CONSENT_VERSIONS } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { ConsentFlowScreen } from '../src/ConsentFlowScreen.tsx';
import { UpdateNeededScreen } from '../src/UpdateNeededScreen.tsx';
import { byId, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const rows = { onDownload: noop, onDelete: noop };
const again = (extra: { newOwner?: string; online?: boolean } = {}) => render(<ConsentFlowScreen textVersions={CONSENT_VERSIONS} memberCount={3} onClosed={noop} onAcknowledged={noop} again={{ familyCanSee: true, withdrewBefore: false, saving: false, error: null, online: extra.online ?? true, onAgree: noop, ...rows, ...(extra.newOwner ? { newOwner: extra.newOwner } : {}) }} />);
const update = () => render(<UpdateNeededScreen familyCanSee onReload={noop} onSignOut={noop} {...rows} />);
const id = (html: string, testId: string) => { const el = byId(html, testId); return el ? text(el) : null; };
const inOrder = (html: string, ids: string[]) => ids.map((i) => html.indexOf(`data-testid="${i}"`));

describe('STORY-110 AC12 "Your data" (web)', () => {
  it('STORY-110 AC12 the "agree again" screen offers both rows under "Your data", after the way out', () => {
    const html = again();
    expect(id(html, 'consent-again-data')).toBe('Your data');
    expect(id(html, 'consent-again-download')).toBe('Download my data');
    expect(id(html, 'consent-again-delete')).toBe('Delete my account');
    const at = inOrder(html, ['consent-next', 'consent-not-now', 'consent-again-data', 'consent-again-download', 'consent-again-delete']);
    expect(at.every((v) => v >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it('STORY-110 AC12 the "needs an update" screen offers both rows too', () => {
    const html = update();
    expect(id(html, 'consent-again-data')).toBe('Your data');
    expect(id(html, 'consent-again-download')).toBe('Download my data');
    expect(id(html, 'consent-again-delete')).toBe('Delete my account');
  });
  it('STORY-110 AC15 after a transfer the screen names the new owner and says the account can be deleted', () => {
    expect(id(again({ newOwner: 'Asha' }), 'consent-again-can-delete')).toBe('Asha is now the owner. You can delete your account now.');
    expect(byId(again(), 'consent-again-can-delete')).toBeNull();
  });
});
