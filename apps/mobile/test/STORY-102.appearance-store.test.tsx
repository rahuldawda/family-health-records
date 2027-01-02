// STORY-102 AC10, AC14, AC16 (Android). Contract: the module apps/mobile/modules/fhr-appearance exports synchronous get() and set(json);
// apps/mobile/src/appearance.tsx exports AppearanceProvider (reads get() for its first state) and AppearanceStatusBar.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byId } from './helpers/html.ts';
import { css, load, render } from './helpers/layout-c.tsx';

const h = vi.hoisted(() => ({ stored: null as string | null, sets: [] as string[], device: 'light' }));
vi.mock('react-native', async () => Object.assign((await import('./helpers/rn-stub-s4.tsx')).makeReactNativeStub(), { useColorScheme: () => h.device }));
vi.mock('../modules/fhr-appearance', () => ({ get: () => h.stored, set: (v: string) => { h.sets.push(v); } }));
vi.mock('expo-status-bar', () => ({ StatusBar: (p: { style: string }) => <span data-testid="bar" data-style={p.style} /> }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { Text } = await import('react-native');
const { useColors } = await import('../src/kit.tsx');
const ui = await import('@fhr/ui');
const palettes = () => (ui as unknown as { palettes: Record<string, Record<string, Record<string, string>>> }).palettes;

function Probe() { const c = useColors(); return <Text testID="probe" style={{ color: c.primary, backgroundColor: c.surface }}>x</Text>; }
const app = () => load<{ AppearanceProvider: (p: { children: React.ReactNode }) => React.ReactElement; AppearanceStatusBar: () => React.ReactElement }>('../../src/appearance.tsx');
const first = async () => {
  const { AppearanceProvider, AppearanceStatusBar } = await app();
  return render(<AppearanceProvider><Probe /><AppearanceStatusBar /></AppearanceProvider>);
};

beforeEach(() => { h.stored = null; h.sets = []; h.device = 'light'; });

describe('STORY-102 the saved choice (Android)', () => {
  it.each([['green', 'dark', 'green'], ['wine', 'light', 'wine'], ['blue', 'dark', 'blue'], ['graphite', 'light', 'graphite'], ['cool', 'dark', 'green'], ['warm', 'light', 'green']])('STORY-102 AC14 AC16 STORY-132 AC4 saved %s %s: the first render uses it, and the system bar icons follow', async (p, m, shown) => {
    h.stored = JSON.stringify({ palette: p, mode: m });
    h.device = m === 'light' ? 'dark' : 'light';
    const html = await first();
    expect(css(byId(html, 'probe'))['background-color']).toBe(palettes()[shown]![m]!['surface']);
    expect(css(byId(html, 'probe'))['color']).toBe(palettes()[shown]![m]!['primary']);
    expect(byId(html, 'bar')!.attrs['data-style']).toBe(m === 'light' ? 'dark' : 'light');
    expect(h.sets).toEqual([]);
  });
  it('STORY-102 AC6 Same as device follows the device', async () => {
    h.stored = '{"palette":"wine","mode":"system"}';
    h.device = 'dark';
    expect(css(byId(await first(), 'probe'))['background-color']).toBe(palettes()['wine']!['dark']!['surface']);
  });
  it('STORY-102 AC14 with no provider the colours are Green and follow the device', () => {
    h.device = 'dark';
    expect(css(byId(render(<Probe />), 'probe'))['background-color']).toBe(palettes()['green']!['dark']!['surface']);
  });
  it('STORY-102 AC10 only the provider and the start-up plugin touch the store, so no sign-out or wipe can clear it', async () => {
    await app();
    const root = join(import.meta.dirname, '..');
    const users = ['src', 'app'].flatMap((d) => readdirSync(join(root, d), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(d, f)))
      .filter((f) => /fhr-appearance/.test(readFileSync(join(root, f), 'utf8')));
    expect(users).toEqual([join('src', 'appearance.tsx')]);
  });
});
