// STORY-072 AC1, AC3, AC5 (mobile): CM-1 setup step and Settings variant, and the way back to it from Calm Home (docs/design/mobile/calm-mode.md, CM-1, CM-5).
// Contract: apps/mobile/src/LookChoiceScreen.tsx, SettingsScreen.tsx (new props uiMode, onOpenLook), HomeScreen.tsx (onOpenSettings, unchanged).
//   <LookChoiceScreen variant="setup" | "settings" selected={'calm' | 'standard' | null} saving? onSelect(mode) onSubmit() onBack?() />
// Test ids as the web screen (look-choice-calm, look-choice-standard, look-picture-*, look-selected-*, look-submit, look-reason, look-note); the cards are radios.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { all, allById, byId, isDisabled, pageText, text, type El } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { LookChoiceScreen } = await import('../src/LookChoiceScreen.tsx');
const { SettingsScreen } = await import('../src/SettingsScreen.tsx');
const { CalmShell } = await import('../src/CalmShell.tsx');
const { HomeScreen } = await import('../src/HomeScreen.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const look = (p: Partial<React.ComponentProps<typeof LookChoiceScreen>> = {}) => render(<LookChoiceScreen variant="setup" selected={null} onSelect={noop} onSubmit={noop} {...p} />);
const css = (e: El | null): Record<string, string> => Object.fromEntries((e?.attrs.style ?? '').split(';').filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));
const px = (v: string | undefined) => (v ? parseFloat(v) : NaN);

describe('STORY-072 AC1 the setup step (mobile)', () => {
  it('STORY-072 AC1 says "Choose a look", offers "Calm", with what it gives, and "Standard" as two radio cards with a picture without a spoken label', () => {
    const html = look();
    expect(pageText(html)).toContain('Choose a look');
    for (const [m, name, hint] of [['calm', 'Calm', 'Large text, three big buttons'], ['standard', 'Standard', null]] as const) {
      const card = byId(html, `look-choice-${m}`);
      expect(card?.attrs.role, m).toBe('radio');
      expect(text(card), m).toContain(name);
      if (hint) expect(text(card), m).toContain(hint); else expect(text(card), m).toBe(name);
      const pic = byId(html, `look-picture-${m}`);
      expect(pic, m).not.toBeNull();
      expect(pic!.attrs['aria-label'] ?? pic!.attrs.alt ?? '', `${m}: the picture is not announced`).toBe('');
    }
    expect(all(html, (e) => e.attrs.role === 'radio')).toHaveLength(2);
  });

  it('STORY-072 AC1 nothing is selected at first: both radios unchecked, no "Selected"; Continue can be pressed, and nothing is asked before that', () => {
    const html = look();
    expect(byId(html, 'look-choice-calm')?.attrs['aria-checked']).toBe('false');
    expect(byId(html, 'look-choice-standard')?.attrs['aria-checked']).toBe('false');
    expect(pageText(html)).not.toContain('Selected');
    expect(text(byId(html, 'look-submit'))).toBe('Continue');
    expect(isDisabled(byId(html, 'look-submit'))).toBe(false);
    expect(byId(html, 'look-reason')).toBeNull();
  });

  it('STORY-072 AC1 a choice shows the word "Selected" on that card only and enables Continue', () => {
    const html = look({ selected: 'calm' });
    expect(byId(html, 'look-choice-calm')?.attrs['aria-checked']).toBe('true');
    expect(byId(html, 'look-choice-standard')?.attrs['aria-checked']).toBe('false');
    expect(text(byId(html, 'look-selected-calm'))).toBe('Selected');
    expect(allById(html, 'look-selected-standard')).toHaveLength(0);
    expect(isDisabled(byId(html, 'look-submit'))).toBe(false);
    expect(byId(html, 'look-reason')).toBeNull();
  });

  it('STORY-072 AC1 the step is in the Standard scale (OD-023): Continue is 48 dp, the cards at least 120 dp, nothing is 64 dp, and only the sample on the Calm card has the Calm letters, even with Calm selected', () => {
    for (const selected of [null, 'calm'] as const) {
      const html = look({ selected });
      expect(px(css(byId(html, 'look-submit'))['min-height']), 'Continue').toBe(48);
      for (const m of ['calm', 'standard']) expect(px(css(byId(html, `look-choice-${m}`))['min-height']), m).toBeGreaterThanOrEqual(120);
      expect(html).not.toMatch(/min-height:\s*64px/);
      // the title is 22 sp on a 28 line in Standard; Calm's own letters are 22 sp on another line
      const calmLetters = (root: string | El) => all(root, (e) => css(e)['font-size'] === '22px' && px(css(e)['line-height']) !== 28).length;
      const sample = calmLetters(byId(html, 'look-choice-calm')!);
      expect(sample, 'the Calm card shows its real letters').toBeGreaterThan(0);
      expect(calmLetters(html), 'Calm letters outside the Calm card').toBe(sample);
    }
  });

  it('STORY-072 AC1 cannot be skipped: the only button besides the two radios is Continue, and the setup variant has no Back; it says the choice can be changed in Settings', () => {
    const html = look({ selected: 'standard' });
    expect(all(html, (e) => e.tag === 'button' && e.attrs.role !== 'radio').map((b) => b.attrs['data-testid'])).toEqual(['look-submit']);
    expect(byId(html, 'look-back')).toBeNull();
    expect(pageText(html)).not.toMatch(/skip|not now/i);
    expect(text(byId(html, 'look-note'))).toBe('Change it any time in Settings.');
  });

  it('STORY-072 saving shows "Saving..." and a disabled button, and no error words when the save fails or the phone is offline', () => {
    const html = look({ selected: 'calm', saving: true });
    expect(text(byId(html, 'look-submit'))).toBe('Saving...');
    expect(isDisabled(byId(html, 'look-submit'))).toBe(true);
    expect(pageText(html)).not.toMatch(/error|failed|offline|try again|connection/i);
  });
});

describe('STORY-072 AC3 AC5 Settings and the way back from Calm Home (mobile)', () => {
  it('STORY-072 AC3 from Settings the current look is selected, the button says "Save", and a Back button leaves without changing', () => {
    const html = look({ variant: 'settings', selected: 'calm', onBack: noop });
    expect(byId(html, 'look-choice-calm')?.attrs['aria-checked']).toBe('true');
    expect(text(byId(html, 'look-submit'))).toBe('Save');
    expect(byId(html, 'look-back')).not.toBeNull();
    expect(byId(html, 'look-note')).toBeNull();
  });

  const lock = { enabled: false, explain: null, onToggle: noop, onOpenSystemSettings: noop };
  it('STORY-072 AC5 Settings has a row labelled in words, "Appearance" (Standard, whose colours stand beside it: "Size and layout"), with the current look as a sub-line', () => {
    for (const [mode, word] of [['calm', 'Calm'], ['standard', 'Standard']] as const) {
      const html = render(<SettingsScreen {...lock} uiMode={mode} onBack={noop} onOpenPrivacy={noop} onOpenLook={noop} />);
      const row = byId(html, 'settings-look');
      expect(row?.tag).toBe('button');
      expect(text(row)).toContain(mode === 'calm' ? 'Appearance' : 'Size and layout');
      expect(text(byId(html, 'settings-look-current'))).toBe(word);
    }
  });

  it('STORY-072 AC5 STORY-120 Calm Home has a Settings button with the word "Settings" (tap 1) and Settings has the row (tap 2): two taps from Home', () => {
    const home = render(<CalmShell tab="home" onTab={noop} onSettings={noop}><HomeScreen /></CalmShell>);
    expect(text(byId(home, 'settings-open'))).toMatch(/Settings/);
    const settings = render(<SettingsScreen {...lock} uiMode="calm" onBack={noop} onOpenPrivacy={noop} onOpenLook={noop} />);
    expect(byId(settings, 'settings-look')).not.toBeNull();
  });
});
