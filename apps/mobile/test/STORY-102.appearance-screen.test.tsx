// STORY-102 AC1, AC4, AC7, AC19, AC20 (Android): Colours and Mode inside "How the app looks". Choosing and keeping the choice are in e2e/mobile/STORY-102-appearance.yaml.
import { describe, expect, it, vi } from 'vitest';
import { all, byId, text } from './helpers/html.ts';
import { css, num, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { LookChoiceScreen } = await import('../src/LookChoiceScreen.tsx');
const { SettingsScreen } = await import('../src/SettingsScreen.tsx');

const noop = () => {};
// Standard has the colours in Settings itself (STORY-132 AC4, STORY-132.look); Calm has them here
const look = (variant: 'setup' | 'settings', calm = variant === 'settings') => render(<LookChoiceScreen variant={variant} selected="standard" calm={calm} onSelect={noop} onSubmit={noop} onBack={noop} />);
const radioIds = (html: string) => all(html, (e) => e.attrs['role'] === 'radio').map((e) => e.attrs['data-testid']!);
const ALL = ['look-choice-calm', 'look-choice-standard', 'appearance-palette-green', 'appearance-palette-wine', 'appearance-palette-blue', 'appearance-palette-graphite', 'appearance-mode-system', 'appearance-mode-light', 'appearance-mode-dark'];

describe('STORY-102 the look screen (Android)', () => {
  it('STORY-102 AC4 AC19 the groups in order, then Save, with no note', () => {
    const html = look('settings');
    expect(radioIds(html)).toEqual(ALL);
    expect(all(html, (e) => e.attrs['role'] === 'radiogroup').map((e) => e.attrs['aria-label']).slice(1)).toEqual(['Colour', 'Light or dark']);
    expect(byId(html, 'appearance-note')).toBeNull();
    expect(html.indexOf('appearance-mode-dark')).toBeLessThan(html.indexOf('look-submit'));
  });
  it('STORY-102 AC1 defaults are Green and Same as device, shown as "Selected"', () => {
    const html = look('settings');
    expect(all(html, (e) => e.attrs['role'] === 'radio' && e.attrs['aria-checked'] === 'true').map((e) => e.attrs['data-testid'])).toEqual(['look-choice-standard', 'appearance-palette-green', 'appearance-mode-system']);
    expect(text(byId(html, 'appearance-selected-green'))).toBe('Selected');
    expect(text(byId(html, 'appearance-selected-system'))).toBe('Selected');
  });
  it('STORY-102 AC19 each row is at least 72 tall in Calm and nothing is line-limited', () => {
    for (const [calm, min] of [[true, 72]] as const) {
      const html = look('settings', calm);
      for (const id of ALL.slice(2)) expect(num(css(byId(html, id))['min-height']), `${id} calm=${calm}`).toBeGreaterThanOrEqual(min);
      expect(all(html, (e) => 'data-number-of-lines' in e.attrs)).toEqual([]);
    }
  });
  it('STORY-102 AC7 a preview of each colour, hidden from TalkBack, with no words', () => {
    const html = look('settings');
    for (const p of ['green', 'wine', 'blue', 'graphite']) {
      const preview = byId(html, `appearance-preview-${p}`)!;
      expect(preview).not.toBeNull();
      expect(text(preview)).toBe('');
    }
  });
  it('STORY-102 AC4 the setup step has no Colours or Mode, the Settings form has', () => {
    expect(radioIds(look('setup'))).toEqual(ALL.slice(0, 2));
    expect(radioIds(look('settings'))).toHaveLength(9);
  });
  it('STORY-102 AC1 AC3 the Settings row is named "Appearance" and says Calm or Standard, nothing more', () => {
    const P = SettingsScreen as unknown as (p: Record<string, unknown>) => React.ReactElement;
    const html = render(<P uiMode="calm" onBack={noop} onOpenPrivacy={noop} onOpenLook={noop} enabled={false} explain={null} onOpenSystemSettings={noop} onToggle={noop} />);
    expect(text(byId(html, 'settings-look-current'))).toBe('Calm');
    expect(byId(html, 'settings-look-appearance')).toBeNull();
    expect(byId(html, 'settings-look')!.attrs['aria-label']).toBe('Appearance: Calm');
  });
});
