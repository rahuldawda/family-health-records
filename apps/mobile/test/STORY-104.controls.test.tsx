// STORY-104 AC5, AC6 (Android): radius.lg buttons and fields with a 1.5 dp outline, unchanged heights; banner, sheet and snackbar shapes.
import { describe, expect, it, vi } from 'vitest';
import { color, radius, size } from '@fhr/ui';
import { all, byId } from './helpers/html.ts';
import { css, num, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { Banner, Button, Field, Sheet, Snackbar } = await import('../src/kit.tsx');
const noop = () => {};

describe('STORY-104 controls (Android)', () => {
  it.each(['primary', 'outlined'] as const)('STORY-104 AC5 %s button: radius.lg, 56 high', (kind) => {
    const b = css(byId(render(<Button kind={kind} testID="b" label="Save" onPress={noop} />), 'b'));
    expect(num(b['border-radius'])).toBe(radius.lg);
    expect(num(b['min-height'])).toBe(size.targetMain);
  });
  it('STORY-104 AC5 an outlined button has a 1.5 dp outline border and primary words', () => {
    const html = render(<Button kind="outlined" testID="b" label="Save" onPress={noop} />);
    const b = byId(html, 'b')!;
    expect([css(b)['border-width'], css(b)['border-color']]).toEqual(['1.5px', color.light.outline]);
    expect(all(b, (e) => css(e)['color'] === color.light.primary).length).toBeGreaterThan(0);
  });
  it('STORY-104 AC5 a field has radius.lg and stays 56 high', () => {
    const f = css(byId(render(<Field label="Name" value="" onChangeText={noop} testID="f" />), 'f'));
    expect([num(f['border-radius']), num(f['min-height'])]).toEqual([radius.lg, size.targetMain]);
  });
  it('STORY-104 AC6 banner and snackbar use radius.md', () => {
    const banner = render(<Banner testID="x">Saved</Banner>);
    expect(all(banner, (e) => num(css(e)['border-radius']) === radius.md)).toHaveLength(1);
    expect(radius.md).toBe(16);
    const snack = render(<Snackbar message="Removed" onDismiss={noop} />);
    expect(all(snack, (e) => num(css(e)['border-radius']) === radius.md)).toHaveLength(1);
  });
  it('STORY-104 AC6 a sheet rounds its top corners with radius.xl', () => {
    const html = render(<Sheet onClose={noop}><Banner>x</Banner></Sheet>);
    expect(all(html, (e) => num(css(e)['border-top-left-radius']) === radius.xl && num(css(e)['border-top-right-radius']) === radius.xl)).toHaveLength(1);
    expect(all(html, (e) => css(e)['border-bottom-left-radius'] !== undefined)).toHaveLength(0);
  });
});
