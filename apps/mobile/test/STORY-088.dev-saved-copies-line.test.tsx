// STORY-088, OD-049 (P12): before a person deletes the account, the screen says that copies somebody saved earlier are out of our reach.
// The words are those the owner approved for the privacy text, so both places say the same.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { DeleteAccountScreen } = await import('../src/DeleteAccountScreen.tsx');

const i18n = createI18n({ locale: 'en-IN' });
const noop = () => {};
const LINE = "Copies that someone in your family saved earlier, for example the owner's copy of the whole family, are outside this app. We cannot remove them: ask that person to delete them.";

describe('STORY-088 OD-049 the line about saved copies (Android)', () => {
  it('STORY-088 OD-049 the first step shows it once, after the 7 days and before the buttons', () => {
    const html = renderToString(<I18nextProvider i18n={i18n.instance}><DeleteAccountScreen step="explain" onDownloadFirst={noop} onStart={noop} onKeep={noop} onConfirm={noop} onConfirmLast={noop} onTransfer={noop} onDone={noop} onRetry={noop} /></I18nextProvider>).replaceAll('&#x27;', "'");
    expect(html.split(LINE)).toHaveLength(2);
    expect(html.indexOf(LINE)).toBeGreaterThan(html.indexOf(i18n.t('del.b4')));
    expect(html.indexOf(LINE)).toBeLessThan(html.indexOf('data-testid="delete-download-first"'));
  });
});
