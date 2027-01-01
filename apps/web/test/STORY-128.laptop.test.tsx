// STORY-128 (web): the sidebar on a laptop (what it lists, how it starts), the phone held sideways, and where the laptop sizes are on. Measured in the browser: e2e/web/STORY-128-laptop-sizes.spec.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compact, compactLayout, typeCompact } from '@fhr/ui';
import { byTestId, textOf, type Node } from './helpers/mini-render.ts';
import { readFileSync } from 'node:fs';

const kept = vi.hoisted(() => ({}) as { renderer: typeof import('./helpers/mini-render.ts') });
vi.mock('react', async (load) => { kept.renderer = await import('./helpers/mini-render.ts'); return { ...(await load<typeof import('react')>()), ...kept.renderer.hooks }; });
vi.mock('react-i18next', async () => { const { createI18n } = await import('@fhr/i18n'); const { t } = createI18n({ locale: 'en-IN' }).instance; return { useTranslation: () => ({ t }) }; });
vi.mock('../src/router.ts', () => ({ navigate: () => {}, onLinkClick: () => () => {}, takeOpened: () => false }));

const store = new Map<string, string>();
const win = { width: 1280, height: 800, touch: false };
/** Answers exactly the questions the app asks; an unknown one fails the test. */
function matches(q: string): boolean {
  if (q === '(min-width: 48rem)') return win.width >= 768;
  if (q === '(max-width: 64rem)') return win.width <= 1024;
  if (q === '(pointer: coarse) and (max-height: 30rem)') return win.touch && win.height <= 480;
  throw new Error(`not expected: ${q}`);
}
async function start() {
  vi.resetModules();
  const parts = { ...(await import('../src/sidebar-state.ts')), ...(await import('../src/AppNav.tsx')), ...(await import('../src/CalmShell.tsx')) };
  kept.renderer.resetRender();
  return { renderSettled: kept.renderer.renderSettled, ...parts };
}
type Tree = (Node | string)[];
const account = { name: 'Olive Test', email: null, onSignOut: () => {} };
const navs = (tree: Tree): string[] => tree.flatMap((n) => (typeof n === 'string' ? [] : [...(String(n.props['data-testid'] ?? '').startsWith('nav-') ? [textOf(n.children).trim()] : []), ...navs(n.children)]));
const sidebar = (tree: Tree): Node => { for (const n of tree) { if (typeof n === 'string') continue; if (n.props.className === 'sidebar') return n; const f = sidebar(n.children); if (f) return f; } return null as never; };
const appAt = async (route: Parameters<Awaited<ReturnType<typeof start>>['AppNav']>[0]['route']) => { const m = await start(); return m.renderSettled(<m.AppNav route={route} account={account}><p>page</p></m.AppNav>); };

beforeEach(() => {
  store.clear(); Object.assign(win, { width: 1280, height: 800, touch: false });
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
  vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: matches(q), addEventListener: () => {}, removeEventListener: () => {} }), addEventListener: () => {} });
  vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {} });
});

describe('STORY-128 the sidebar on a laptop (web)', () => {
  it('STORY-128 AC4 it lists Family and Activity and has no More; a phone keeps its four', async () => {
    expect(navs(await appAt('home'))).toEqual(['Home', 'Reports', 'Trends', 'Family', 'Activity']);
    win.width = 767;
    expect(navs(await appAt('home'))).toEqual(['Home', 'Reports', 'Trends', 'More']);
  });
  it.each([['family', 'nav-family'], ['familyInvite', 'nav-family'], ['familyPerson', 'nav-family'], ['activity', 'nav-activity'], ['report', 'nav-reports'], ['emergency', 'nav-home'], ['settings', null], ['more', null]] as const)('STORY-128 AC4 on %s the current one is %s', async (route, id) => {
    const tree = await appAt(route);
    const ids = ['nav-home', 'nav-reports', 'nav-trends', 'nav-family', 'nav-activity'];
    expect(ids.filter((x) => byTestId(tree, x)!.props['aria-current'] === 'page')).toEqual(id ? [id] : []);
  });
  it.each([[768, true], [1024, true], [1025, false], [1440, false]])('STORY-128 AC3 at %i px it starts %s (icons only), and the choice of the person wins', async (width, icons) => {
    win.width = width;
    expect(sidebar(await appAt('home')).props['data-small']).toBe(icons ? '' : undefined);
    expect(store.size).toBe(0);
    store.set('fhr.sidebar', icons ? 'words' : 'icons');
    expect(sidebar(await appAt('home')).props['data-small']).toBe(icons ? undefined : '');
  });
  it('STORY-128 AC6 Calm starts with words at every width', async () => {
    win.width = 768; const m = await start();
    expect(sidebar(await m.renderSettled(<m.CalmShell tab="home" account={account}><p>page</p></m.CalmShell>)).props['data-small']).toBeUndefined();
  });
  it('STORY-128 AC5 a phone held sideways keeps the bar and More; a tablet and a low laptop window do not', async () => {
    Object.assign(win, { width: 915, height: 412, touch: true });
    const tree = await appAt('home');
    expect(navs(tree)).toContain('More'); expect(byTestId(tree, 'account-open')).toBeNull();
    for (const other of [{ width: 1180, height: 820, touch: true }, { width: 915, height: 412, touch: false }]) { Object.assign(win, other); expect(navs(await appAt('home'))).not.toContain('More'); }
  });
});

describe('STORY-128 the sizes', () => {
  const css = readFileSync(new URL('../src/compact.css', import.meta.url), 'utf8');
  it('STORY-128 AC1 no text is smaller than 13 px, and a touch control is never smaller than a mouse one', () => {
    for (const [name, v] of Object.entries(typeCompact)) expect(v.size, name).toBeGreaterThanOrEqual(13);
    for (const [name, v] of Object.entries(compact)) expect(v.touch, name).toBeGreaterThanOrEqual(v.mouse);
    expect(compactLayout).toMatchObject({ sidebar: 11, sidebarIcons: 3.25, page: 90, pageSplit: 120 });
  });
  it('STORY-128 AC5 AC6 every rule is only for the laptop pages, so phones and Calm cannot change', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]+(?=\{)/g)!.map((x) => x.trim()).filter((x) => x && !x.startsWith('@'));
    expect(rules.length).toBeGreaterThan(50);
    for (const rule of rules) for (const one of rule.split(/,\s*(?![^(]*\))/)) expect(one.trim(), rule).toMatch(/^html\[data-compact\]/);
  });
});
