// STORY-051 (Android unit, design section 153): "Emergency card" cut inside a word (large text, narrow screen) is drawn again at the body size.
import { describe, expect, it, vi } from 'vitest';
import { type, typeCalm } from '@fhr/ui';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', useWindowDimensions: () => ({ width: 390, height: 844, scale: 1, fontScale: 1 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), BackButton: 'Pressable' }));
vi.mock('../src/title-cap.ts', () => ({ useTitleCap: (size: number, lineHeight: number) => ({ maxFontSizeMultiplier: 2, style: { fontSize: size, lineHeight } }) }));
const { WhoseCard } = await import('../src/emergency/WhoseCard.tsx');

describe.each([['standard', type], ['calm', typeCalm]] as const)('STORY-051 the title of "Whose card?", %s', (look, t) => {
  it('STORY-051 the headline size; the body size once the phone cut a word', async () => {
    resetRender();
    const draw = () => renderSettled(<WhoseCard rows={[]} look={look} onOpen={() => {}} onBack={() => {}} />);
    const title = (tree: (Node | string)[]) => byTestId(tree, 'ec-whose-title')!.props as { style: { fontSize: number }; onTextLayout: (e: unknown) => void };
    let tree = await draw();
    expect(title(tree).style.fontSize).toBe(t.headline.size);
    title(tree).onTextLayout({ nativeEvent: { lines: [{ text: 'Emergenc' }, { text: 'y card' }] } });
    tree = await draw();
    expect(title(tree).style.fontSize).toBe(t.body.size);
  });
});
