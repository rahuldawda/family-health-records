// STORY-102 AC6: the test build's "what is in effect" marker. Android reports a view that lies wholly under another window as not visible to a test
// driver, so the marker starts below the status bar (job 159271130815: it sat at top 0 and no flow could see it).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { byId } from './helpers/html.ts';
import { css, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).makeReactNativeStub());
vi.mock('../modules/fhr-appearance', () => ({ get: () => null, set: () => {} }));
const { AppearanceState } = await import('../src/appearance.tsx');

describe('STORY-102 the test build marker', () => {
  it('STORY-102 AC6 starts where it is told, not at the top of the screen', () => {
    const html = render(<AppearanceState id="probe-state" top={24} />);
    expect(html).toContain('green-system-light');
    expect(html).toMatch(/top:\s*24px/);
    expect(css(byId(html, 'probe-state'))['font-size']).toBe('8px');
  });
  it('STORY-102 AC6 the app places it below the status bar, behind the test switch', () => {
    const layout = readFileSync(join(import.meta.dirname, '..', 'app', '_layout.tsx'), 'utf8');
    expect(layout).toContain('top={useSafeAreaInsets().top}');
    expect(layout).toContain("EXPO_PUBLIC_E2E_STANDIN === '1' ? <PlacedAppearanceState id=\"appearance-state\" />");
  });
});
