// STORY-073 AC1 (web) and the empty, error and offline states: the Calm Mode shell is exactly three entries, Home, Reports and Trends, each with an icon and
// a word, and nothing else (docs/design/web/calm-mode.md, "Shell, slice 4"). Contract: apps/web/src/CalmShell.tsx and CalmTab.tsx,
// docs/testing/SLICE4_ACCEPTANCE.md section S4-2.
//   <CalmShell tab="home" | "reports" | "trends" online? onSettings?>{children}</CalmShell>
//   <CalmTab tab status="empty" | "loading" | "error" role="owner" | "caregiver" | "member" | "viewer" onRetry? />
// Sizes (72 px) and 200% zoom are measured in the browser: e2e/web/STORY-073-calm-shell.spec.ts. Pending S4-Q2 = A: AC2 (Show Doctor) and AC5 (Emergency card).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { CalmShell } from '../src/CalmShell.tsx';
import { CalmTab } from '../src/CalmTab.tsx';
import { all, allById, byId, pageText, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const shell = (tab: 'home' | 'reports' | 'trends' = 'home', online = true) => render(<CalmShell tab={tab} online={online}><p>content</p></CalmShell>);
const TABS = [['home', 'Home', '/'], ['reports', 'Reports', '/reports'], ['trends', 'Trends', '/trends']] as const;

describe('STORY-073 AC1 three tabs, in words, with icons (web)', () => {
  it('STORY-073 AC1 the main navigation has exactly three entries, Home, Reports and Trends, in that order, as links to their pages', () => {
    const html = shell();
    const nav = all(html, (e) => e.tag === 'nav' && e.attrs['aria-label'] === 'Main');
    expect(nav).toHaveLength(1);
    const items = all(nav[0]!, (e) => e.tag === 'a' || e.tag === 'button');
    expect(items.map((i) => i.attrs['data-testid'])).toEqual(['calm-tab-home', 'calm-tab-reports', 'calm-tab-trends']);
    expect(items.map(text)).toEqual(['Home', 'Reports', 'Trends']);
    expect(items.map((i) => i.attrs.href)).toEqual(['/', '/reports', '/trends']);
  });

  it('STORY-073 AC1 each entry has an icon (hidden from screen readers, so the word is what is read) next to its word', () => {
    const html = shell();
    for (const [tab] of TABS) {
      const el = byId(html, `calm-tab-${tab}`)!;
      const icons = all(el, (e) => e.tag === 'svg');
      expect(icons, tab).toHaveLength(1);
      expect(icons[0]!.attrs['aria-hidden'], tab).toBe('true');
    }
  });

  it('STORY-073 AC1 on a phone: no fourth tab, no More, no drawer, no menu button, no floating button', () => {
    const html = shell();
    expect(pageText(html)).not.toMatch(/\bMore\b|drawer|menu/i);
    expect(all(html, (e) => e.attrs['aria-haspopup'] !== undefined || e.attrs['aria-expanded'] !== undefined)).toHaveLength(0);
    expect(all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('calm-tab-'))).toHaveLength(3);
    expect(allById(html, 'nav-more')).toHaveLength(0);
  });

  it('STORY-073 states "selected" for the current tab only, with aria-current="page"', () => {
    for (const [tab] of TABS) {
      const html = shell(tab);
      const current = all(html, (e) => e.attrs['aria-current'] === 'page').map((e) => e.attrs['data-testid']);
      expect(current, tab).toEqual([`calm-tab-${tab}`]);
    }
  });

  it('STORY-073 the top bar has a Settings button with an icon and the word "Settings" (the only way to switch the look back), under the id Home already uses', () => {
    const btn = byId(shell(), 'settings-open');
    expect(btn?.tag).toBe('button');
    expect(text(btn)).toBe('Settings');
    expect(all(btn!, (e) => e.tag === 'svg')).toHaveLength(1);
  });

  it('STORY-073 (S4-Q2 = A) slice 4 shows no "Show Doctor" and no "Emergency card": they are not greyed, they are not there', () => {
    for (const [tab] of TABS) {
      const html = shell(tab);
      expect(pageText(html), tab).not.toMatch(/show doctor|emergency card/i);
      expect(all(html, (e) => /doctor|emergency/i.test(e.attrs['data-testid'] ?? '')), tab).toHaveLength(0);
    }
    const html = render(<CalmTab tab="home" status="empty" role="owner" />);
    expect(pageText(html)).not.toMatch(/show doctor|emergency card/i);
  });

  it('STORY-073 offline, the banner says so in words and the tabs are still there; online there is no banner', () => {
    expect(text(byId(shell('home', false), 'offline-banner'))).toBe('Offline. This page needs a connection.');
    expect(all(shell('home', false), (e) => (e.attrs['data-testid'] ?? '').startsWith('calm-tab-'))).toHaveLength(3);
    expect(byId(shell('home', true), 'offline-banner')).toBeNull();
  });
});

describe('STORY-073 the empty, error and loading states of each tab (web)', () => {
  it('STORY-073 empty Home says "No results yet" and carries the disclaimer footer', () => {
    const html = render(<CalmTab tab="home" status="empty" role="owner" />);
    expect(all(html, (e) => e.tag === 'h1').map(text)).toEqual(['Home']);
    expect(pageText(html)).toContain('No results yet');
    const { t } = createI18n({ locale: 'en-IN' });
    expect(text(byId(html, 'disclaimer-footer'))).toBe(`${t('look.disclaimer')} ${t('look.readMore')}`);
  });

  it('STORY-073 empty Trends says "No results yet" under the heading Trends', () => {
    const html = render(<CalmTab tab="trends" status="empty" role="owner" />);
    expect(all(html, (e) => e.tag === 'h1').map(text)).toEqual(['Trends']);
    expect(pageText(html)).toContain('No results yet');
  });

  it('STORY-073 empty Reports says "No reports yet"; a Viewer is also told "Ask your family to add one", everyone else is not', () => {
    for (const role of ['owner', 'caregiver', 'member'] as const) {
      const html = render(<CalmTab tab="reports" status="empty" role={role} />);
      expect(all(html, (e) => e.tag === 'h1').map(text), role).toEqual(['Reports']);
      expect(pageText(html), role).toContain('No reports yet');
      expect(pageText(html), role).not.toContain('Ask your family to add one');
    }
    const viewer = render(<CalmTab tab="reports" status="empty" role="viewer" />);
    expect(pageText(viewer)).toContain('No reports yet');
    expect(pageText(viewer)).toContain('Ask your family to add one');
  });

  it('STORY-073 no upload control in slice 4 for any role: there is no "Add a report" yet (S4-Q1 = A: no upload screen)', () => {
    for (const role of ['owner', 'caregiver', 'member', 'viewer'] as const) {
      expect(pageText(render(<CalmTab tab="reports" status="empty" role={role} />)), role).not.toMatch(/add a report/i);
    }
  });

  it('STORY-073 a load failure shows one button, "Try again", and none of the empty-state words', () => {
    for (const tab of ['home', 'reports', 'trends'] as const) {
      const html = render(<CalmTab tab={tab} status="error" role="owner" onRetry={() => {}} />);
      const buttons = all(html, (e) => e.tag === 'button');
      expect(buttons.map(text), tab).toEqual(['Try again']);
      expect(buttons[0]!.attrs['data-testid'], tab).toBe('calm-retry');
      expect(pageText(html), tab).not.toMatch(/No reports yet|No results yet/);
      expect(all(html, (e) => e.attrs.role === 'alert' || e.attrs.role === 'status').length, `${tab}: the failure is announced`).toBeGreaterThan(0);
    }
  });

  it('STORY-073 loading says "Loading..." in words and has no button', () => {
    const html = render(<CalmTab tab="reports" status="loading" role="owner" />);
    expect(pageText(html)).toContain('Loading...');
    expect(all(html, (e) => e.tag === 'button')).toHaveLength(0);
  });
});

describe('STORY-073 pending', () => {
  it.todo('STORY-073 AC2 a "Show Doctor" button on every tab opens Doctor Mode for the person shown (pending: S4-Q2, slice 7)');
  it.todo('STORY-073 AC5 Home shows the "Emergency card" entry (pending: S4-Q2, STORY-051 is not placed)');
});
