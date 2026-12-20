// STORY-072 AC1 (web): CM-1 "How would you like the app to look?", the setup step and the Settings variant (docs/design/web/calm-mode.md, CM-1).
// Contract: apps/web/src/LookChoiceScreen.tsx, docs/testing/SLICE4_ACCEPTANCE.md section S4-1.
//   <LookChoiceScreen variant="setup" | "settings" selected={'calm' | 'standard' | null} saving? onSelect(mode) onSubmit() />
// Interactions (a click really selecting a card, the save) are in e2e/web/STORY-072-calm-mode-setup.spec.ts.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { LookChoiceScreen } from '../src/LookChoiceScreen.tsx';
import { SettingsScreen } from '../src/SettingsScreen.tsx';
import { all, allById, byId, isDisabled, pageText, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const screen = (p: Partial<React.ComponentProps<typeof LookChoiceScreen>> = {}) =>
  render(<LookChoiceScreen variant="setup" selected={null} onSelect={noop} onSubmit={noop} {...p} />);

describe('STORY-072 AC1 the setup step (web)', () => {
  it('STORY-072 AC1 asks "How would you like the app to look?" with one h1, in a radio group whose legend is the same question', () => {
    const html = screen();
    expect(all(html, (e) => e.tag === 'h1').map(text)).toEqual(['How would you like the app to look?']);
    const fs = all(html, (e) => e.tag === 'fieldset');
    expect(fs).toHaveLength(1);
    expect(text(all(fs[0]!, (e) => e.tag === 'legend')[0] ?? null)).toBe('How would you like the app to look?');
    expect(all(html, (e) => e.tag === 'input' && e.attrs.type === 'radio')).toHaveLength(2);
  });

  it('STORY-072 AC1 offers exactly two choices, "Calm (simple, large)" and "Standard", each with its sentence and a picture with no alternative text', () => {
    const html = screen();
    const calm = byId(html, 'look-choice-calm');
    const std = byId(html, 'look-choice-standard');
    expect(calm?.attrs.type).toBe('radio');
    expect(std?.attrs.type).toBe('radio');
    expect(calm?.attrs.value).toBe('calm');
    expect(std?.attrs.value).toBe('standard');
    const t = pageText(html);
    expect(t).toContain('Calm (simple, large)');
    expect(t).toContain('Three big buttons and large writing.');
    expect(t).toContain('Standard');
    expect(t).toContain('More on each screen, normal-size writing.');
    for (const id of ['look-picture-calm', 'look-picture-standard']) {
      const pic = byId(html, id);
      expect(pic, id).not.toBeNull();
      expect(pic!.attrs.alt ?? '', `${id}: the sentence beside it says what it is`).toBe('');
      expect(text(pic), `${id}: no words inside the picture`).toBe('');
    }
  });

  it('STORY-072 AC1 no choice is pre-selected: neither radio is checked, no card says "Selected", and Continue is disabled with the reason "Choose one to continue"', () => {
    const html = screen();
    expect('checked' in byId(html, 'look-choice-calm')!.attrs).toBe(false);
    expect('checked' in byId(html, 'look-choice-standard')!.attrs).toBe(false);
    expect(pageText(html)).not.toContain('Selected');
    const go = byId(html, 'look-submit');
    expect(text(go)).toBe('Continue');
    expect(isDisabled(go)).toBe(true);
    const reason = byId(html, 'look-reason');
    expect(text(reason)).toBe('Choose one to continue');
    expect(go!.attrs['aria-describedby']).toContain(reason!.attrs.id!);
  });

  it('STORY-072 AC1 with Calm chosen: that radio is checked, the word "Selected" marks it (not colour alone), and Continue is enabled with no reason line', () => {
    const html = screen({ selected: 'calm' });
    expect('checked' in byId(html, 'look-choice-calm')!.attrs).toBe(true);
    expect('checked' in byId(html, 'look-choice-standard')!.attrs).toBe(false);
    expect(allById(html, 'look-selected-calm')).toHaveLength(1);
    expect(text(byId(html, 'look-selected-calm'))).toBe('Selected');
    expect(allById(html, 'look-selected-standard')).toHaveLength(0);
    expect(isDisabled(byId(html, 'look-submit'))).toBe(false);
    expect(byId(html, 'look-reason')).toBeNull();
  });

  it('STORY-072 AC1 the step cannot be skipped: no Skip, no Back, no link or other button, and it says the choice can be changed in Settings', () => {
    const html = screen({ selected: 'standard' });
    expect(all(html, (e) => e.tag === 'a')).toHaveLength(0);
    expect(all(html, (e) => e.tag === 'button').map((b) => b.attrs['data-testid'])).toEqual(['look-submit']);
    expect(pageText(html)).not.toMatch(/skip|not now/i);
    expect(text(byId(html, 'look-note'))).toBe('You can change this later in Settings.');
  });

  it('STORY-072 AC1 the setup step is drawn in the Standard scale, even when the account already says Calm', () => {
    expect(byId(screen(), 'look-screen')?.attrs['data-ui-scale']).toBe('standard');
    expect(byId(screen({ selected: 'calm' }), 'look-screen')?.attrs['data-ui-scale']).toBe('standard');
  });

  it('STORY-072 saving: the button reads "Saving..." and cannot be pressed; a failed save or no connection shows no error text', () => {
    const html = screen({ selected: 'calm', saving: true });
    expect(text(byId(html, 'look-submit'))).toBe('Saving...');
    expect(isDisabled(byId(html, 'look-submit'))).toBe(true);
    expect(pageText(html)).not.toMatch(/error|failed|offline|try again|connection/i);
  });
});

describe('STORY-072 AC3 AC5 the Settings variant and the Settings row (web)', () => {
  it('STORY-072 AC3 from Settings the current look is selected and the button says "Save"; there is no setup note', () => {
    const html = screen({ variant: 'settings', selected: 'calm' });
    expect('checked' in byId(html, 'look-choice-calm')!.attrs).toBe(true);
    expect(text(byId(html, 'look-submit'))).toBe('Save');
    expect(byId(html, 'look-note')).toBeNull();
  });

  it('STORY-072 AC3 AC5 Settings has a row "How the app looks" that links to /settings/look and says which look is on, in words', () => {
    for (const [mode, word] of [['calm', 'Calm'], ['standard', 'Standard']] as const) {
      const html = render(<SettingsScreen uiMode={mode} />);
      const row = byId(html, 'settings-look');
      expect(row?.tag).toBe('a');
      expect(row?.attrs.href).toBe('/settings/look');
      expect(text(row)).toContain('How the app looks');
      expect(text(byId(html, 'settings-look-current'))).toBe(word);
    }
  });

  it('STORY-072 AC5 the row is a first-level row of Settings (Settings is one tap from Home in Calm), not inside another page or a menu', () => {
    const html = render(<SettingsScreen uiMode="calm" />);
    const rows = all(html, (e) => e.tag === 'li');
    expect(rows.some((r) => !!all(r, (e) => e.attrs['data-testid'] === 'settings-look')[0])).toBe(true);
    expect(all(html, (e) => e.attrs['aria-haspopup'] !== undefined)).toHaveLength(0);
  });
});
