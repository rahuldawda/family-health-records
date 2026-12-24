// STORY-106 AC7, AC8 (Android). Contract: the selected tab holds a View with testID "tab-pill" behind its icon; in Calm large-text rows the whole row is the pill.
import { describe, expect, it, vi } from 'vitest';
import { color } from '@fhr/ui';
import { all, byId } from './helpers/html.ts';
import { css, num, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { TabBar } = await import('../src/kit.tsx');
const { CalmShell } = await import('../src/CalmShell.tsx');
const noop = () => {};
const tabs = ['home', 'reports', 'trends', 'more'].map((id) => ({ id, label: id, onPress: noop, testID: `nav-${id}` }));
const bar = () => render(<TabBar tabs={tabs} current="trends" />);
const word = (html: string, id: string, label: string) => css(all(byId(html, id)!, (e) => e.tag === 'span' && e.children.join('') === label)[0] ?? null);

describe('STORY-106 tab indicator (Android)', () => {
  it('STORY-106 AC7 only the selected tab has the pill, in primaryContainer with full radius', () => {
    const html = bar();
    const pills = tabs.map((t) => all(byId(html, t.testID)!, (e) => e.attrs['data-testid'] === 'tab-pill').length);
    expect(pills).toEqual([0, 0, 1, 0]);
    const pill = css(byId(html, 'tab-pill'));
    expect([pill['background-color'], num(pill['border-radius'])]).toEqual([color.light.primaryContainer, 999]);
    expect(byId(html, 'nav-trends')!.attrs['aria-selected']).toBe('true');
  });
  it('STORY-106 AC7 AC8 the selected word is primary 700, the others onSurfaceVariant 400', () => {
    const html = bar();
    expect([word(html, 'nav-trends', 'trends')['color'], word(html, 'nav-trends', 'trends')['font-weight']]).toEqual([color.light.primary, '700']);
    expect([word(html, 'nav-home', 'home')['color'], word(html, 'nav-home', 'home')['font-weight']]).toEqual([color.light.onSurfaceVariant, '400']);
  });
  it('STORY-106 AC7 Calm bar: the pill is behind the icon of the selected tab only', () => {
    const html = render(<CalmShell tab="reports" onTab={noop} onSettings={noop} largeText={false}><></></CalmShell>);
    expect(['home', 'reports', 'trends'].map((t) => all(byId(html, `calm-tab-${t}`)!, (e) => e.attrs['data-testid'] === 'tab-pill').length)).toEqual([0, 1, 0]);
    expect(css(byId(html, 'tab-pill'))['background-color']).toBe(color.light.primaryContainer);
  });
  it('STORY-106 AC7 Calm large-text rows: the whole selected row is the pill', () => {
    const html = render(<CalmShell tab="reports" onTab={noop} onSettings={noop} largeText><></></CalmShell>);
    const row = css(byId(html, 'calm-tab-reports'));
    expect([row['background-color'], num(row['border-radius'])]).toEqual([color.light.primaryContainer, 999]);
  });
});
