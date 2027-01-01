// STORY-087 AC13, OD-050 (Android): the page of the family copy always says that people whose consent was withdrawn are not in it, in the words the owner approved. It names nobody.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ExportScreen } = await import('../src/ExportScreen.tsx');

const show = (scope: 'family' | 'mine', lastExport: Date | null) => renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ExportScreen scope={scope} view={{ k: 'idle' }} lastExport={lastExport as never} onStart={() => {}} onBack={() => {}} /></I18nextProvider>,
);
const LINE = 'People whose consent was withdrawn are not in this copy.';

describe('STORY-087 AC13 the family copy says who is not in it (Android)', () => {
  it('STORY-087 AC13 OD-050 once on the family page, before the button; not on "Download my data"', () => {
    const html = show('family', null);
    expect(html.split(LINE)).toHaveLength(2);
    expect(html.indexOf(LINE)).toBeLessThan(html.indexOf('export-start'));
    expect(show('mine', null)).not.toContain(LINE);
  });
});
