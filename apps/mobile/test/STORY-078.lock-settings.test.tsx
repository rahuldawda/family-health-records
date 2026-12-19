// STORY-078 AC6 and AC7 (screen). Settings shows the app lock switch; with no screen lock on the phone it explains and links to
// system settings. Contract: apps/mobile/src/LockSettings.tsx. The decision logic is in packages/core (STORY-078.lock-settings.test.ts).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { LockSettings } = await import('../src/LockSettings.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};

describe('STORY-078 app lock settings', () => {
  it('STORY-078 AC7 shows one switch for app lock that reflects the current state', () => {
    for (const enabled of [true, false]) {
      const html = render(<LockSettings enabled={enabled} explain={null} onToggle={noop} onOpenSystemSettings={noop} />);
      expect(html.match(/data-testid="lock-toggle"/g)).toHaveLength(1);
      expect(html).toMatch(new RegExp(`data-testid="lock-toggle"[^>]*aria-checked="${enabled}"|aria-checked="${enabled}"[^>]*data-testid="lock-toggle"`));
    }
  });

  it('STORY-078 AC6 with no screen lock on the phone it explains that a screen lock is needed first and links to system settings', () => {
    const html = render(<LockSettings enabled={false} explain="needs_screen_lock" onToggle={noop} onOpenSystemSettings={noop} />);
    expect(html).toMatch(/screen lock/i);
    expect(html).toContain('data-testid="lock-explain"');
    expect(html).toMatch(/<button[^>]*data-testid="lock-open-system-settings"/);
  });

  it('STORY-078 AC6 without the problem there is no explanation and no settings link', () => {
    const html = render(<LockSettings enabled={true} explain={null} onToggle={noop} onOpenSystemSettings={noop} />);
    expect(html).not.toContain('lock-explain');
    expect(html).not.toContain('lock-open-system-settings');
  });
});
