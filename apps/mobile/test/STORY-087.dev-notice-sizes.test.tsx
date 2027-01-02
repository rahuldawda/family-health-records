// STORY-087 (design review, LOST-ANSWERS section 8): a notice's first line is in the title size, its words follow the look (Calm is larger), and a heading can take TalkBack focus.
import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ scale: 'standard', effects: [] as (() => void)[], focused: 0 }));
vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useContext: () => h.scale, useRef: () => ({ current: {} }), useEffect: (fn: () => void) => { h.effects.push(fn); },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
vi.mock('../src/upload/focus.ts', () => ({ focusNode: () => { h.focused += 1; } }));
const { size, type, typeCalm } = await import('@fhr/ui');
const { Banner, Body, Button, Heading } = await import('../src/kit.tsx');

type El = { props: Record<string, any> };
const walk = (n: unknown): El[] => (Array.isArray(n) ? n.flatMap(walk) : n && typeof n === 'object' ? [n as El, ...walk((n as El).props?.['children'])] : []);
const styleOf = (e: El) => Object.assign({}, ...[e.props['style']].flat(Infinity as 1).filter(Boolean));

describe('STORY-087 the sizes of a notice', () => {
  it.each([['standard', type], ['calm', typeCalm]] as const)('STORY-087 %s: the first line in the title size, the words in the body size', (scale, t) => {
    h.scale = scale;
    const tree = walk(Banner({ title: 'Stopped', testID: 'n', children: 'words' }));
    const words = tree.find((e) => e.props['testID'] === 'n')!;
    expect(styleOf(words)).toMatchObject({ fontSize: t.body.size, lineHeight: t.body.lineHeight });
    const first = walk(words.props['children']).find((e) => e.props['style'])!;
    expect(styleOf(first)).toMatchObject({ fontSize: t.title.size, lineHeight: t.title.lineHeight, marginTop: 0, marginBottom: 0 });
  });
  it.each([['standard', type.body.size, size.targetMain], ['calm', 22, 64]] as const)('STORY-087 %s: the restart sheet has words of %i and a button at least %i tall, none of fixed height', (scale, words, button) => {
    h.scale = scale;
    const body = styleOf(walk(Body({ children: 'x' }))[0]!);
    expect(body['fontSize']).toBe(words);
    expect(body['height']).toBeUndefined();
    const ok = styleOf(walk(Button({ kind: 'primary', label: 'OK', onPress: () => {} }))[0]!);
    expect(ok['minHeight']).toBe(button);
    expect(ok['height']).toBeUndefined();
  });
  it('STORY-087 a heading asked to take focus takes it when it appears, and not otherwise', () => {
    for (const [focus, times] of [[undefined, 0], [true, 1]] as const) {
      h.effects = []; h.focused = 0;
      Heading({ children: 'x', focus });
      h.effects.forEach((e) => e());
      expect(h.focused).toBe(times);
    }
  });
});
