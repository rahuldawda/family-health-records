// STORY-001: the app draws edge to edge, so scrolled text would show behind the phone's clock and battery. A strip in the page's own colour covers exactly that area, on every screen.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { color } from '@fhr/ui';
import { all } from './helpers/flow-runner.ts';

const inset = vi.hoisted(() => ({ top: 0 }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).makeReactNativeStub());
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: inset.top, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/appearance.tsx', async () => { const { color: palette } = await import('@fhr/ui'); return { useColors: () => palette.dark }; });
const { StatusBarShade } = await import('../src/StatusBarShade.tsx');

describe('STORY-001 the strip under the status bar', () => {
  it('STORY-001 it is as high as the status bar, in the page colour in effect, and takes no press and no TalkBack focus', () => {
    inset.top = 31;
    const strip = all(StatusBarShade(), 'View')[0]!.props;
    expect(strip['style']).toEqual({ position: 'absolute', top: 0, left: 0, right: 0, height: 31, backgroundColor: color.dark.surface });
    expect([strip['pointerEvents'], strip['importantForAccessibility']]).toEqual(['none', 'no-hide-descendants']);
  });
  it('STORY-001 nothing is drawn where there is no status bar', () => { inset.top = 0; expect(StatusBarShade()).toBeNull(); });
  it('STORY-001 it is drawn once, after the screens, so it lies over all of them', () => {
    const layout = readFileSync(join(import.meta.dirname, '..', 'app', '_layout.tsx'), 'utf8');
    expect(layout.split('<StatusBarShade />')).toHaveLength(2);
    expect(layout.indexOf('<StatusBarShade />')).toBeGreaterThan(layout.indexOf('<Screens />'));
  });
});
