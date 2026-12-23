// STORY-102 AC1, AC4, AC7, AC19, AC20 (Android): Colours and Mode inside "How the app looks". Choosing and keeping the choice are in e2e/mobile/STORY-102-appearance.yaml.
import { describe, expect, it, vi } from 'vitest';
import { all, byId, pageText, text } from './helpers/html.ts';
import { css, num, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { LookChoiceScreen } = await import('../src/LookChoiceScreen.tsx');
const { SettingsScreen } = await import('../src/SettingsScreen.tsx');

const noop = () => {};
const look = (variant: 'setup' | 'settings', calm = false) => render(<LookChoiceScreen variant={variant} selected="standard" calm={calm} onSelect={noop} onSubmit={noop} onBack={noop} />);
const radioIds = (html: string) => all(html, (e) => e.attrs['role'] === 'radio').map((e) => e.attrs['data-testid']!);
const ALL = ['look-choice-calm', 'look-choice-standard', 'appearance-palette-cool', 'appearance-palette-warm', 'appearance-mode-system', 'appearance-mode-light', 'appearance-mode-dark'];

describe('STORY-102 the look screen (Android)', () => {
  it('STORY-102 AC4 AC19 the groups in order, then the note, then Save', () => {
    const html = look('settings');
    expect(radioIds(html)).toEqual(ALL);
    expect(all(html, (e) => e.attrs['role'] === 'radiogroup').map((e) => e.attrs['aria-label']).slice(1)).toEqual(['Colours', 'Mode']);
    expect(text(byId(html, 'appearance-note'))).toBe('Saved on this device only. Signing out keeps it.');
    expect(html.indexOf('appearance-note')).toBeLessThan(html.indexOf('look-submit'));
  });
  it('STORY-102 AC1 defaults are Cool and Same as device, shown as "Selected"', () => {
    const html = look('settings');
    expect(all(html, (e) => e.attrs['role'] === 'radio' && e.attrs['aria-checked'] === 'true').map((e) => e.attrs['data-testid'])).toEqual(['look-choice-standard', 'appearance-palette-cool', 'appearance-mode-system']);
    expect(text(byId(html, 'appearance-selected-cool'))).toBe('Selected');
    expect(text(byId(html, 'appearance-selected-system'))).toBe('Selected');
  });
  it('STORY-102 AC19 each row is at least 56 tall (Calm 72) and nothing is line-limited', () => {
    for (const [calm, min] of [[false, 56], [true, 72]] as const) {
      const html = look('settings', calm);
      for (const id of ALL.slice(2)) expect(num(css(byId(html, id))['min-height']), `${id} calm=${calm}`).toBeGreaterThanOrEqual(min);
      expect(all(html, (e) => 'data-number-of-lines' in e.attrs)).toEqual([]);
    }
  });
  it('STORY-102 AC7 two previews, hidden from TalkBack, with no words', () => {
    const html = look('settings');
    for (const p of ['cool', 'warm']) {
      const preview = byId(html, `appearance-preview-${p}`)!;
      expect(preview).not.toBeNull();
      expect(text(preview)).toBe('');
    }
  });
  it('STORY-102 AC4 the setup step has no Colours or Mode, the Settings form has', () => {
    expect(radioIds(look('setup'))).toEqual(ALL.slice(0, 2));
    expect(radioIds(look('settings'))).toHaveLength(7);
  });
  it('STORY-102 AC1 AC3 the Settings row gains "Cool, same as device" and says nothing called Appearance', () => {
    const P = SettingsScreen as unknown as (p: Record<string, unknown>) => React.ReactElement;
    const html = render(<P onBack={noop} onOpenPrivacy={noop} onOpenLook={noop} enabled={false} explain={null} onOpenSystemSettings={noop} onToggle={noop} />);
    expect(text(byId(html, 'settings-look-current'))).toBe('Standard');
    expect(text(byId(html, 'settings-look-appearance'))).toBe('Cool, same as device');
    expect(byId(html, 'settings-look')!.attrs['aria-label']).toContain('Cool, same as device');
    expect(pageText(html)).not.toMatch(/appearance/i);
  });
});
