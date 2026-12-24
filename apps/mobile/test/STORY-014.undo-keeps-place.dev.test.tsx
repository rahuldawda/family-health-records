// STORY-014 (design sections 152 and 154): on "Check this value" nothing moves when the message goes: the pinned bar goes with it and the scroll gets the bar's height as room at its end. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { space } from '@fhr/ui';
import { renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-native', async () => ({ ...(await import('./helpers/rn-stub-s4.tsx')).reactNativeStub, View: 'view', ScrollView: 'scrollview', StyleSheet: { create: (s: unknown) => s, hairlineWidth: 1, absoluteFill: {} } }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 24, left: 0, right: 0 }) }));
const { Screen } = await import('../src/kit.tsx');

const Bar = 'view' as unknown as () => null;
const scrolls = (nodes: (Node | string)[]): Node[] => nodes.flatMap((n) => (typeof n === 'string' ? [] : [...(n.type === 'scrollview' ? [n] : []), ...scrolls(n.children)]));
const end = (n: Node) => (n.props.contentContainerStyle as { paddingBottom: number }).paddingBottom;
const draw = async (footer: boolean, keep: boolean) => scrolls(await renderSettled(<Screen footer={footer ? <Bar /> : undefined} keepBarRoom={keep}>{null}</Screen>));
const laidOut = (bar: Node, height: number) => (bar.props.onLayout as ((e: unknown) => void) | undefined)?.({ nativeEvent: { layout: { height } } });

beforeEach(() => resetRender());

describe('STORY-014 the pinned bar leaves its height as room at the end of the scroll', () => {
  it('STORY-014 when the bar goes, the end of the content grows by exactly the bar height', async () => {
    const [body, bar] = await draw(true, true);
    expect(end(body!)).toBe(space[3]);
    laidOut(bar!, 140);
    const after = await draw(false, true);
    expect(after).toHaveLength(1);
    expect(end(after[0]!)).toBe(space[3] + 140);
  });
  it('STORY-014 a screen that never had a bar, and one that does not ask, keep the usual end', async () => {
    expect(end((await draw(false, true))[0]!)).toBe(24 + space[4]);
    resetRender();
    const [, bar] = await draw(true, false);
    laidOut(bar!, 140);
    expect(end((await draw(false, false))[0]!)).toBe(24 + space[4]);
  });
});
