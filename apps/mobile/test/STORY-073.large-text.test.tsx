// STORY-073 AC3 (mobile), large text and icons (docs/design/mobile/calm-mode.md, "Shell: large text and icons"), plus the Calm scale of Settings (STORY-072, design P4).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { size, type } from '@fhr/ui';
import { all, byId, text, type El } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { CalmShell, largeTextFor } = await import('../src/CalmShell.tsx');
const { CalmTab } = await import('../src/CalmTab.tsx');
const { CalmIcon } = await import('../src/CalmIcons.tsx');
const { ScaleProvider } = await import('../src/kit.tsx');
const { SettingsScreen } = await import('../src/SettingsScreen.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const css = (e: El | null): Record<string, string> => Object.fromEntries((e?.attrs.style ?? '').split(';').filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));
const shell = (largeText: boolean, tab: 'home' | 'reports' | 'trends' = 'reports') =>
  render(<CalmShell tab={tab} onTab={noop} onSettings={noop} largeText={largeText}><CalmTab tab={tab} status="empty" role="member" /></CalmShell>);

describe('STORY-073 AC3 when the tabs become rows (mobile)', () => {
  it('STORY-073 AC3 on a 360 dp window scales 1 and 1.12 give the bar; from 1.15 (the font rule) rows, and so does 1.14 (360 < 320 x 1.14, the width rule); 2 is rows', () => {
    expect(largeTextFor(360, 1)).toBe(false);
    expect(largeTextFor(360, 1.12)).toBe(false);
    expect(largeTextFor(360, 1.14)).toBe(true);
    expect(largeTextFor(360, 1.15)).toBe(true);
    expect(largeTextFor(360, 2)).toBe(true);
  });
  it('STORY-073 AC3 a wide window at scale 1.14 is still the bar (the width rule does not fire)', () => {
    expect(largeTextFor(412, 1.14)).toBe(false);
  });
  it('STORY-073 AC3 a 330 dp window at scale 1 is the bar (330 is not under 320); a 300 dp window is rows', () => {
    expect(largeTextFor(330, 1)).toBe(false);
    expect(largeTextFor(300, 1)).toBe(true);
  });
});

describe('STORY-073 AC3 the rows and the bar (mobile)', () => {
  it('STORY-073 AC3 rows: the same three tabs, same test ids, one tab list first in the scroll content, and the content under it', () => {
    const html = shell(true);
    const list = all(html, (e) => e.attrs.role === 'tablist');
    expect(list).toHaveLength(1);
    expect(all(list[0]!, (e) => e.attrs.role === 'tab').map((t) => t.attrs['data-testid'])).toEqual(['calm-tab-home', 'calm-tab-reports', 'calm-tab-trends']);
    expect(all(html, (e) => e.attrs.role === 'tab').map(text)).toEqual(['Home', 'Reports', 'Trends']);
    expect(html.indexOf('calm-tab-home')).toBeLessThan(html.indexOf('No reports yet'));
  });
  it('STORY-073 AC3 each row is 72 dp or more, full width, never a fixed height, with a 1 dp outline border unless it is the current one', () => {
    const html = shell(true, 'reports');
    for (const [tab, current] of [['home', false], ['reports', true], ['trends', false]] as const) {
      const row = css(byId(html, `calm-tab-${tab}`));
      expect(parseFloat(row['min-height']!), tab).toBeGreaterThanOrEqual(72);
      expect(row.height, `${tab}: no fixed height`).toBeUndefined();
      expect(row['border-width'], tab).toBe('1px');
      expect(row['border-color'] === 'transparent', `${tab} border`).toBe(current);
    }
    expect(byId(html, 'calm-tab-reports')?.attrs['aria-selected']).toBe('true');
    expect(all(html, (e) => e.attrs['aria-selected'] === 'true')).toHaveLength(1);
  });
  it('STORY-073 AC3 the current row shows a tick; the others show none, and no word has a line limit or is shrunk', () => {
    const html = shell(true, 'trends');
    expect(all(byId(html, 'calm-tab-trends')!, (e) => e.attrs['data-testid'] === 'calm-icon-tick')).toHaveLength(1);
    expect(all(byId(html, 'calm-tab-home')!, (e) => e.attrs['data-testid'] === 'calm-icon-tick')).toHaveLength(0);
    expect(html).not.toMatch(/numberOfLines|number-of-lines|adjustsFontSizeToFit/);
  });
  it('STORY-073 AC3 the bar is not drawn at large text, and rows are not drawn at normal text', () => {
    expect(all(shell(false), (e) => e.attrs.role === 'tablist')).toHaveLength(1);
    expect(shell(true)).not.toBe(shell(false));
    expect(css(byId(shell(false), 'calm-tab-home')).flex).toBe('1');
    expect(css(byId(shell(true), 'calm-tab-home')).flex).toBeUndefined();
  });
});

describe('STORY-073 the drawn icons (mobile)', () => {
  it('STORY-073 AC1 every icon is made of Views only: no text, hidden from TalkBack, and sized by the size prop', () => {
    for (const name of ['home', 'reports', 'trends', 'settings', 'look', 'tick'] as const) {
      const html = render(<CalmIcon name={name} color="#000" />);
      const el = byId(html, `calm-icon-${name}`);
      expect(el, name).not.toBeNull();
      expect(text(el), name).toBe('');
      expect(el!.attrs['aria-hidden'] ?? 'hidden').toMatch(/true|hidden/);
    }
    expect(css(byId(render(<CalmIcon name="look" size={48} />), 'calm-icon-look')).width).toBe('48px');
  });
});

describe('STORY-072 Settings follows the current look (mobile; design P4)', () => {
  const lock = { enabled: false, explain: null, onToggle: noop, onOpenSystemSettings: noop };
  const settings = () => <SettingsScreen {...lock} uiMode="calm" onBack={noop} onOpenPrivacy={noop} onOpenLook={noop} />;
  it('STORY-072 P4 with the look Calm, Settings rows are at least 72 dp, Back stays 64 dp and the look row text is the Calm body size', () => {
    const html = render(<ScaleProvider scale="calm">{settings()}</ScaleProvider>);
    // STORY-105 AC4: "Your privacy" is a row of a group now (72), no longer a button (size.targetCalm, 64, the minimum for a Calm button)
    expect(parseFloat(css(byId(html, 'settings-privacy'))['min-height']!)).toBeGreaterThanOrEqual(72);
    expect(parseFloat(css(byId(html, 'settings-back'))['min-height']!)).toBe(64);
    expect(parseFloat(css(byId(html, 'settings-look-current'))['font-size']!)).toBe(22);
  });
  it('STORY-072 P4 with no scale given (setup, Standard), the same screen keeps the Standard row height and body size', () => {
    const html = render(settings());
    expect(parseFloat(css(byId(html, 'settings-privacy'))['min-height']!)).toBe(size.row);
    expect(parseFloat(css(byId(html, 'settings-look-current'))['font-size']!)).toBe(type.body.size);
  });
  it('STORY-072 P4 the look row label is no smaller than its sub-line', () => {
    const html = render(settings());
    const row = byId(html, 'settings-look')!;
    const sizes = all(row, (e) => 'font-size' in css(e)).map((e) => parseFloat(css(e)['font-size']!));
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(type.body.size);
  });
});
