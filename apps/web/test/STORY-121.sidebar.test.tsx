// STORY-121 (web): the left sidebar with words or icons only, the account at its end, and nothing of either on a phone. Measured in the browser: e2e/web/STORY-121-sidebar.spec.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byTestId, textOf, type Node } from './helpers/mini-render.ts';

const went = vi.hoisted(() => [] as string[]);
const kept = vi.hoisted(() => ({}) as { renderer: typeof import('./helpers/mini-render.ts') });
vi.mock('react', async (load) => { kept.renderer = await import('./helpers/mini-render.ts'); return { ...(await load<typeof import('react')>()), ...kept.renderer.hooks }; }); // `kept`: the renderer whose hooks the components get, also after the modules are reset
vi.mock('react-i18next', async () => { const { createI18n } = await import('@fhr/i18n'); const { t } = createI18n({ locale: 'en-IN' }).instance; return { useTranslation: () => ({ t }) }; });
vi.mock('../src/router.ts', () => ({ navigate: (to: string) => went.push(to), onLinkClick: () => () => {}, takeOpened: () => false }));

const store = new Map<string, string>();
const page = { wide: true };
type State = typeof import('../src/sidebar-state.ts');
/** A browser as it starts: nothing chosen in memory, only what is stored. */
async function start(): Promise<{ state: State; AppNav: typeof import('../src/AppNav.tsx').AppNav; CalmShell: typeof import('../src/CalmShell.tsx').CalmShell; CalmSide: typeof import('../src/CalmShell.tsx').CalmSide; initialOf: (n: string) => string; renderSettled: typeof import('./helpers/mini-render.ts').renderSettled }> {
  vi.resetModules();
  const parts = { state: await import('../src/sidebar-state.ts'), ...(await import('../src/AppNav.tsx')), ...(await import('../src/CalmShell.tsx')), ...(await import('../src/Sidebar.tsx')) };
  kept.renderer.resetRender();
  return { renderSettled: kept.renderer.renderSettled, ...parts };
}
const signOut = vi.fn();
const account = { name: 'Olive Test', email: 'olive@example.test', onSignOut: signOut };
const words = (n: Node | null) => (n ? textOf(n.children).replace(/\s+/g, ' ').trim() : null);
const click = (tree: (Node | string)[], id: string) => (byTestId(tree, id)!.props.onClick as () => void)();
const sidebar = (tree: (Node | string)[]): Node => { for (const n of tree) { if (typeof n === 'string') continue; if (n.props.className === 'sidebar') return n; const f = sidebar(n.children); if (f) return f; } return null as never; };

beforeEach(() => {
  store.clear(); went.length = 0; signOut.mockClear(); page.wide = true;
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
  vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: q === '(min-width: 48rem)' && page.wide, addEventListener: () => {}, removeEventListener: () => {} }), addEventListener: () => {} });
  vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {} });
});

describe.each(['standard', 'calm'] as const)('STORY-121 the sidebar (web), %s', (look) => {
  const draw = (m: Awaited<ReturnType<typeof start>>, who: typeof account | null = account) => m.renderSettled(look === 'calm' ? <m.CalmShell tab="home" account={who}><p>page</p></m.CalmShell> : <m.AppNav route="home" account={who}><p>page</p></m.AppNav>);

  it('STORY-121 AC1 AC3 starts with the words, and nothing is stored until the person presses', async () => {
    const tree = await draw(await start());
    const b = byTestId(tree, 'sidebar-toggle')!;
    expect(b.type).toBe('button'); expect(b.props['aria-expanded']).toBe(true); expect(words(b)).toBe('Hide words');
    expect(sidebar(tree).props['data-small']).toBeUndefined();
    expect(store.size).toBe(0);
  });
  it('STORY-121 AC2 AC3 "Hide words" leaves the icons; every button keeps its name in the page, and the choice is there after a new start', async () => {
    const first = await start();
    click(await draw(first), 'sidebar-toggle');
    for (const m of [first, await start()]) {
      const tree = await draw(m);
      expect(sidebar(tree).props['data-small']).toBe('');
      const b = byTestId(tree, 'sidebar-toggle')!;
      expect(b.props['aria-expanded']).toBe(false); expect(words(b)).toBe('Show words');
      for (const [id, name] of look === 'calm' ? [['calm-tab-home', 'Home'], ['calm-tab-reports', 'Reports'], ['calm-tab-trends', 'Trends']] : [['nav-home', 'Home'], ['nav-reports', 'Reports'], ['nav-trends', 'Trends'], ['nav-family', 'Family'], ['nav-activity', 'Activity']]) expect(words(byTestId(tree, id!)), id).toBe(name);
    }
    expect([...store]).toEqual([['fhr.sidebar', 'icons']]); // one word, nothing about a person
  });
  it('STORY-121 AC4 the account: the initial and the name, then the full name, the email, Settings and Sign out', async () => {
    const m = await start();
    let tree = await draw(m);
    const b = byTestId(tree, 'account-open')!;
    expect(b.props['aria-expanded']).toBe(false); expect(words(b)).toBe(`${look === 'calm' ? 'O' : 'OT'} Olive Test your account`); // the letters are hidden from a screen reader
    expect(byTestId(tree, 'account-panel')).toBeNull();
    expect(JSON.stringify(textOf(tree))).not.toContain('olive@example.test'); // only in the open panel
    click(tree, 'account-open'); tree = await draw(m);
    expect(byTestId(tree, 'account-open')!.props['aria-expanded']).toBe(true);
    expect(words(byTestId(tree, 'account-panel'))).toBe('Olive Test olive@example.test Settings Sign out');
    click(tree, 'account-settings'); expect(went).toEqual(['/settings']);
    tree = await draw(m); expect(byTestId(tree, 'account-panel')).toBeNull();
    click(tree, 'account-open'); click(await draw(m), 'account-signout'); expect(signOut).toHaveBeenCalledTimes(1);
  });
  it('STORY-121 AC4 before the family has loaded the entry says "Your account", and the menu works', async () => {
    const m = await start();
    let tree = await draw(m, { ...account, name: '', email: null as never });
    expect(words(byTestId(tree, 'account-open'))).toBe('Your account');
    click(tree, 'account-open'); tree = await draw(m, { ...account, name: '', email: null as never });
    expect(words(byTestId(tree, 'account-panel'))).toBe('Settings Sign out');
  });
  it('STORY-121 AC6 on a phone there is no button, no account and no small state, also when this browser has chosen icons', async () => {
    page.wide = false; store.set('fhr.sidebar', 'icons');
    const tree = await draw(await start());
    for (const id of ['sidebar-toggle', 'account-open']) expect(byTestId(tree, id), id).toBeNull();
    expect(sidebar(tree).props['data-small']).toBeUndefined();
    expect(byTestId(tree, look === 'calm' ? 'calm-tab-home' : 'nav-home')).not.toBeNull();
  });
  it('STORY-121 AC7 a page without tabs on a phone has the sidebar on a wide screen, and the page alone on a phone', async () => {
    const side = (m: Awaited<ReturnType<typeof start>>, off = false) => m.renderSettled(look === 'calm' ? <m.CalmSide account={account} off={off}><p data-testid="p">page</p></m.CalmSide> : <m.AppNav sideOnly route="settings" account={account} off={off}><p data-testid="p">page</p></m.AppNav>);
    const id = look === 'calm' ? 'calm-tab-home' : 'nav-home';
    const m = await start();
    let tree = await side(m);
    expect(byTestId(tree, id)).not.toBeNull(); expect(byTestId(tree, 'p')).not.toBeNull(); expect(sidebar(tree).props.inert).toBe(false);
    expect(sidebar(await side(m, true)).props.inert).toBe(true); // an export is running
    page.wide = false; tree = await side(await start());
    expect(byTestId(tree, id)).toBeNull(); expect(byTestId(tree, 'p')).not.toBeNull();
  });
});

describe('STORY-121 the parts', () => {
  it('STORY-121 AC4 the initial is the first letter as it is read, in any script', async () => {
    const { initialOf } = await start();
    for (const [name, letter] of [['olive test', 'O'], ['  Émile', 'É'], ['किरण', 'कि'], ['', '']]) expect(initialOf(name!), name).toBe(letter);
  });
  it('STORY-121 edge: a browser that keeps nothing still changes the sidebar for now', async () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    const m = await start();
    const draw = () => m.renderSettled(<m.AppNav route="home" account={account}><p>page</p></m.AppNav>);
    click(await draw(), 'sidebar-toggle');
    expect(sidebar(await draw()).props['data-small']).toBe('');
  });
});
