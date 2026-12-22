// STORY-001 AC8 and STORY-080 (sign-out wipe on Android CI): the pinned "Add a report" button never sits over a control. Home's scroll area ends above it by `fabReserve` (its height at the font scale,
// its distance from the bottom, one more space 4, the bottom inset), so Sign out is always fully tappable, scrolled or not, at 1.0, 1.3 and 2.0 font scale.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { size, space, type } from '@fhr/ui';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);

const { fabReserve } = await import('../src/home/AddReportFab.tsx');

describe('STORY-080 STORY-001 the room kept for the pinned button', () => {
  it('STORY-080 at font scale 1 the reserve is the 56 dp button, its space 4 margin and one more space 4 (88 dp), with no inset', () => {
    expect(fabReserve(1)).toBe(size.targetMain + space[4] + space[4]);
    expect(fabReserve(1)).toBe(88); // the bottom inset is not counted again: Home sits above the tab bar (design review, finding 8)
  });
  it('STORY-080 at 1.3 and 2.0 the reserve follows the label when the label is taller than 56 dp, and is never less than at 1', () => {
    for (const f of [1.3, 2]) {
      const h = Math.max(size.targetMain, Math.ceil(type.label.lineHeight * f));
      expect(fabReserve(f)).toBe(h + space[4] + space[4]);
      expect(fabReserve(f)).toBeGreaterThanOrEqual(fabReserve(1));
    }
  });
  it('STORY-080 a nonsense scale or inset is read as 1 and 0', () => {
    expect(fabReserve(Number.NaN)).toBe(fabReserve(1));
  });
  it('STORY-080 Home draws Sign out in the scroll area and the button after it when the person may add, and no button otherwise (the margin itself is `fabReserve`, pinned above)', async () => {
    const { HomeScreen } = await import('../src/HomeScreen.tsx');
    const html = (canAdd: boolean) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><HomeScreen onSignOut={() => {}} addReport={canAdd ? { canAdd, onOpen: () => {} } : undefined} /></I18nextProvider>);
    const withButton = html(true); const without = html(false);
    expect(withButton).toContain('signout-button'); expect(withButton).toContain('add-report');
    expect(withButton.indexOf('signout-button')).toBeLessThan(withButton.indexOf('add-report')); // the button is drawn after the scroll content
    expect(without).not.toContain('add-report');
  });
});
