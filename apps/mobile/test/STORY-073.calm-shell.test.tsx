// STORY-073 AC1, AC3, AC4 (mobile) and the empty, error and offline states: the Calm Mode shell (docs/design/mobile/calm-mode.md, "Shell (Calm Mode)").
// Contract: apps/mobile/src/CalmShell.tsx and CalmTab.tsx, docs/testing/SLICE4_ACCEPTANCE.md section S4-2.
//   <CalmShell tab onTab(tab) onSettings() online?>{children}</CalmShell>        tabs: 'home' | 'reports' | 'trends'
//   <CalmTab tab status="empty" | "loading" | "error" role viewing?="own" | "other" online? onRetry? />
// Sizes follow docs/design/tokens.md: tab 72 dp, label type.calm.label 20 sp. A test double (helpers/rn-stub-s4.tsx) renders to HTML; style, role,
// selected state and the font scale are read from it. Pending S4-Q2 = A: AC2 (Show Doctor) and AC5 (Emergency card).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { all, allById, byId, pageText, text, type El } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { CalmShell } = await import('../src/CalmShell.tsx');
const { CalmTab } = await import('../src/CalmTab.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const shell = (tab: 'home' | 'reports' | 'trends' = 'home', online = true) => render(<CalmShell tab={tab} onTab={noop} onSettings={noop} online={online}><span>content</span></CalmShell>);
const css = (e: El | null): Record<string, string> => Object.fromEntries((e?.attrs.style ?? '').split(';').filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));
const px = (v: string | undefined) => (v ? parseFloat(v) : NaN);
const TABS = [['home', 'Home'], ['reports', 'Reports'], ['trends', 'Trends']] as const;

describe('STORY-073 AC1 three tabs, in words, with icons (mobile)', () => {
  it('STORY-073 AC1 exactly three tabs in one tab list: Home, Reports, Trends, in that order, and no other tab, drawer or floating button', () => {
    const html = shell();
    const list = all(html, (e) => e.attrs.role === 'tablist');
    expect(list).toHaveLength(1);
    const tabs = all(list[0]!, (e) => e.attrs.role === 'tab');
    expect(tabs.map((t) => t.attrs['data-testid'])).toEqual(['calm-tab-home', 'calm-tab-reports', 'calm-tab-trends']);
    expect(tabs.map(text)).toEqual(['Home', 'Reports', 'Trends']);
    expect(all(html, (e) => e.attrs.role === 'tab')).toHaveLength(3);
    expect(pageText(html)).not.toMatch(/\bMore\b|drawer|menu/i);
    expect(allById(html, 'nav-more')).toHaveLength(0);
  });

  it('STORY-073 AC1 each tab has an icon beside its word, and the icon is not read out', () => {
    const html = shell();
    for (const [tab] of TABS) {
      const icon = all(byId(html, `calm-tab-${tab}`)!, (e) => (e.attrs['data-testid'] ?? '') === `calm-tab-icon-${tab}`);
      expect(icon, tab).toHaveLength(1);
      expect(icon[0]!.attrs['aria-hidden'] ?? 'hidden', tab).toMatch(/true|hidden/);
      expect(text(icon[0]!), `${tab}: the icon is a picture, not a letter or a word`).toBe('');
    }
  });

  it('STORY-073 AC1 every tab is at least 48 dp tall: the design says 72 dp, as a minimum, never a fixed height that could cut the label', () => {
    const html = shell();
    for (const [tab] of TABS) {
      const s = css(byId(html, `calm-tab-${tab}`));
      expect(px(s['min-height']), tab).toBeGreaterThanOrEqual(72);
      expect(s.height, `${tab}: no fixed height`).toBeUndefined();
    }
  });

  it('STORY-073 the top bar has a Settings button with the word "Settings", the only way to the look switch in Calm', () => {
    const btn = byId(shell(), 'settings-open');
    expect(btn?.attrs.role).toBe('button');
    expect(text(btn)).toContain('Settings');
  });

  it('STORY-073 (S4-Q2 = A) slice 4 shows no "Show Doctor" and no "Emergency card": not greyed, not there', () => {
    for (const [tab] of TABS) {
      const html = shell(tab);
      expect(pageText(html), tab).not.toMatch(/show doctor|emergency card/i);
      expect(all(html, (e) => /doctor|emergency/i.test(e.attrs['data-testid'] ?? '') || /doctor|emergency/i.test(e.attrs['aria-label'] ?? '')), tab).toHaveLength(0);
    }
  });

  it('STORY-073 offline, a banner says "Offline. Showing what is saved on this phone." in words; online there is none', () => {
    expect(text(byId(shell('home', false), 'offline-banner'))).toBe('Offline. Showing what is saved on this phone.');
    expect(byId(shell('home', true), 'offline-banner')).toBeNull();
  });
});

describe('STORY-073 AC4 TalkBack (mobile)', () => {
  it('STORY-073 AC4 each tab has a spoken label equal to its word, the role tab, and the state selected only on the current one', () => {
    for (const [current] of TABS) {
      const html = shell(current);
      for (const [tab, word] of TABS) {
        const el = byId(html, `calm-tab-${tab}`)!;
        expect(el.attrs.role, tab).toBe('tab');
        expect(el.attrs['aria-label'], tab).toBe(word);
        expect(el.attrs['aria-selected'], `${tab} while ${current} is current`).toBe(tab === current ? 'true' : 'false');
      }
    }
  });

  it('STORY-073 AC4 the tab list itself is labelled, and the Settings button has a spoken label', () => {
    const html = shell();
    expect(all(html, (e) => e.attrs.role === 'tablist')[0]!.attrs['aria-label']).toBeTruthy();
    expect(byId(html, 'settings-open')!.attrs['aria-label']).toBe('Settings');
  });
});

describe('STORY-073 AC3 the largest font scale (200%) (mobile)', () => {
  // The stub does not scale text; what a unit test can pin is that nothing in the markup stops the system scale or cuts a label (the layout at 200% is Maestro / device).
  it('STORY-073 AC3 the labels are real text that may wrap: no line limit, no shrinking, font scaling not switched off, no clipping, no fixed height', () => {
    const html = shell();
    for (const [tab] of TABS) {
      const tabEl = byId(html, `calm-tab-${tab}`)!;
      const labels = all(tabEl, (e) => e.tag === 'span' && text(e) !== '');
      expect(labels.length, tab).toBeGreaterThan(0);
      for (const l of labels) {
        expect(l.attrs['data-number-of-lines'], `${tab} label is not cut to a number of lines`).toBeUndefined();
        expect(l.attrs['data-allow-font-scaling'], `${tab} label still follows the system scale`).toBeUndefined();
        expect(css(l).overflow, `${tab} label does not clip`).not.toBe('hidden');
        expect(css(l).height, `${tab} label has no fixed height`).toBeUndefined();
      }
      expect(css(tabEl).height, `${tab} has no fixed height`).toBeUndefined();
    }
  });

  it('STORY-073 AC3 the tab label is Calm type, 20 sp (type.calm.label), and the tabs share the width equally so a long word wraps instead of pushing its neighbour', () => {
    const html = shell();
    for (const [tab] of TABS) {
      const tabEl = byId(html, `calm-tab-${tab}`)!;
      const label = all(tabEl, (e) => e.tag === 'span' && text(e) !== '')[0]!;
      expect(px(css(label)['font-size']), tab).toBe(20);
      expect(css(tabEl).flex, tab).toMatch(/^1/);
    }
  });

  it('STORY-073 AC3 no pinned Show Doctor button, so the fixed chrome is the top bar and the tabs only (56 + 72 dp)', () => {
    expect(pageText(shell())).not.toMatch(/show doctor/i);
  });
});

describe('STORY-073 the empty, error and offline states of each tab (mobile)', () => {
  it('STORY-073 empty Home and Trends say "No results yet"; Home has the disclaimer footer', () => {
    const home = render(<CalmTab tab="home" status="empty" role="owner" />);
    expect(pageText(home)).toContain('No results yet');
    expect(text(byId(home, 'disclaimer-footer'))).toBe(['look.disclaimer', 'look.readMore'].map((k) => createI18n({ locale: 'en-IN' }).t(k)).join(' '));
    expect(pageText(render(<CalmTab tab="trends" status="empty" role="viewer" />))).toContain('No results yet');
  });

  it('STORY-073 empty Reports says "No reports yet"; only a Viewer is also told "Ask your family to add one"', () => {
    for (const role of ['owner', 'caregiver', 'member'] as const) {
      const t = pageText(render(<CalmTab tab="reports" status="empty" role={role} />));
      expect(t, role).toContain('No reports yet');
      expect(t, role).not.toContain('Ask your family to add one');
    }
    const v = pageText(render(<CalmTab tab="reports" status="empty" role="viewer" />));
    expect(v).toContain('No reports yet');
    expect(v).toContain('Ask your family to add one');
  });

  it('STORY-073 no "Add a report" for any role in slice 4 (S4-Q1 = A: no upload screen)', () => {
    for (const role of ['owner', 'caregiver', 'member', 'viewer'] as const) expect(pageText(render(<CalmTab tab="reports" status="empty" role={role} />)), role).not.toMatch(/add a report/i);
  });

  it('STORY-073 a load failure shows one large "Try again" button (64 dp) and none of the empty-state words', () => {
    for (const tab of ['home', 'reports', 'trends'] as const) {
      const html = render(<CalmTab tab={tab} status="error" role="owner" onRetry={noop} />);
      const buttons = all(html, (e) => e.tag === 'button' && e.attrs['data-testid'] !== 'disclaimer-more'); // "Read more" is a link of the footer
      expect(buttons.map(text), tab).toEqual(['Try again']);
      expect(buttons[0]!.attrs['data-testid'], tab).toBe('calm-retry');
      expect(px(css(buttons[0]!)['min-height']), tab).toBeGreaterThanOrEqual(64);
      expect(pageText(html), tab).not.toMatch(/No reports yet|No results yet/);
    }
  });

  it('STORY-073 offline, another person\'s tab says "Available when online" instead of its empty text; one\'s own is shown from the saved copy', () => {
    const other = pageText(render(<CalmTab tab="reports" status="empty" role="owner" viewing="other" online={false} />));
    expect(other).toContain('Available when online');
    expect(other).not.toContain('No reports yet');
    const own = pageText(render(<CalmTab tab="reports" status="empty" role="owner" viewing="own" online={false} />));
    expect(own).toContain('No reports yet');
    expect(own).not.toContain('Available when online');
  });

  it('STORY-073 loading says "Loading..." in words', () => {
    expect(pageText(render(<CalmTab tab="reports" status="loading" role="owner" />))).toContain('Loading...');
  });
});

describe('STORY-073 pending', () => {
  it.todo('STORY-073 AC2 a "Show Doctor" button on every tab opens Doctor Mode for the person shown (pending: S4-Q2, slice 7)');
  it.todo('STORY-073 AC5 Home shows the "Emergency card" entry (pending: S4-Q2, STORY-051 is not placed)');
});
