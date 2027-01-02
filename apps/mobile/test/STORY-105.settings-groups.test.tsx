// STORY-105 AC1, AC3, AC4 (Android): the actions of Settings are rows of a group (STORY-104), in the same order; "Sign out" stays a text button.
import { describe, expect, it, vi } from 'vitest';
import { size } from '@fhr/ui';
import { all, byId, type El } from './helpers/html.ts';
import { css, num, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { SettingsScreen } = await import('../src/SettingsScreen.tsx');
const { ScaleProvider } = await import('../src/kit.tsx');
const noop = () => {};
const settings = (role: 'owner' | 'other', calm = false) => render(
  <ScaleProvider scale={calm ? 'calm' : 'standard'}>
    <SettingsScreen onBack={noop} onOpenPrivacy={noop} onOpenAbout={noop} onOpenLook={noop} onSignOut={noop} onLeave={role === 'owner' ? undefined : noop} enabled={false} explain={null} onOpenSystemSettings={noop} onToggle={noop} />
  </ScaleProvider>);
/** Standard has no blocks around its rows (STORY-132 AC5), so they are looked for on the whole page. */
const rows = (html: string): string[] => [html].flatMap((g) => all(g, (e) => /^settings-(look|privacy|leave|about)$/.test(e.attrs['data-testid'] ?? '')).map((e) => e.attrs['data-testid']!));

describe('STORY-105 Settings (Android)', () => {
  it.each([['owner', ['settings-look', 'settings-privacy', 'settings-about']], ['other', ['settings-look', 'settings-privacy', 'settings-leave', 'settings-about']]] as const)(
    'STORY-105 AC1 AC3 %s: the rows are in the same order, each with a chevron', (role, want) => {
      const html = settings(role);
      expect(rows(html)).toEqual([...want]);
      for (const id of want) expect(all(byId(html, id)!, (e: El) => e.attrs['data-testid'] === 'row-chevron'), id).toHaveLength(1);
    });
  it('STORY-105 AC1 "Sign out" is the last row and has no chevron: it opens nothing', () => {
    const html = settings('other');
    expect(rows(html).length).toBeGreaterThan(0);
    expect(html.indexOf('signout-button')).toBeGreaterThan(html.indexOf('settings-about'));
    expect(all(byId(html, 'signout-button')!, (e: El) => e.attrs['data-testid'] === 'row-chevron')).toEqual([]);
  });
  it('STORY-105 AC4 Calm rows are at least 72 tall', () => {
    const html = settings('other', true);
    for (const id of ['settings-look', 'settings-privacy', 'settings-leave', 'settings-about']) expect(num(css(byId(html, id))['min-height']), id).toBeGreaterThanOrEqual(72);
    expect(size.targetCalm).toBe(64);
  });
});
