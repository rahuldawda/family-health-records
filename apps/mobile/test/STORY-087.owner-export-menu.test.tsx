// STORY-087 AC8 (mobile): Settings, Your privacy offers "Download my data" to everyone and "Export the family's records" to the owner only (SC-6, CN-6). The row is not rendered for the
// other roles. Contract: apps/mobile/src/ConsentSettings.tsx gains props `role`, `onDownloadMine`, `onExportFamily` (docs/testing/s4/S4-9.md).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ConsentSettings } = await import('../src/ConsentSettings.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const base = { agreedAt: '2026-12-19T10:00:00Z', policyVersion: 'privacy-v1', onOpenPolicy: noop, onDeleteAccount: noop, onDownloadMine: noop, onExportFamily: noop };

describe('STORY-087 AC8 the owner export in the mobile settings', () => {
  it('STORY-087 AC8 the owner sees both rows, as buttons', () => {
    const html = render(<ConsentSettings {...base} role="owner" />);
    expect(html).toMatch(/<button[^>]*data-testid="export-mine"/);
    expect(html).toMatch(/<button[^>]*data-testid="export-family"/);
    expect(html).toContain('Export the family&#x27;s records');
  });

  it.each(['caregiver', 'member', 'viewer'] as const)('STORY-087 AC8 the %s sees "Download my data" and no family export, even when the handler is passed', (role) => {
    const html = render(<ConsentSettings {...base} role={role} />);
    expect(html).toMatch(/<button[^>]*data-testid="export-mine"/);
    expect(html).not.toMatch(/export-family/);
    expect(html).not.toContain('Export the family&#x27;s records');
  });

  it('STORY-087 AC8 a role that is not known offers no family export (fail closed)', () => {
    expect(render(<ConsentSettings {...base} role={undefined as never} />)).not.toMatch(/export-family/);
  });
});
