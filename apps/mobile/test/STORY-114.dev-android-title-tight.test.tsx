// STORY-114 (Android unit, design section 152): a screen title marked tight, because the phone cut a word of it, takes the look's body size at medium weight.
import { describe, expect, it, vi } from 'vitest';
import { fontFamily, type, typeCalm } from '@fhr/ui';
import { byTestId, renderSettled } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('../src/title-cap.ts', () => ({ useTitleCap: (size: number, lineHeight: number) => ({ maxFontSizeMultiplier: 2, style: { fontSize: size, lineHeight } }) }));
const { Title, ScaleProvider } = await import('../src/kit.tsx');

const flat = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : ((s ?? {}) as Record<string, unknown>));
const style = async (scale: 'standard' | 'calm', tight: boolean) => flat(byTestId(await renderSettled(<ScaleProvider scale={scale}><Title testID="t" tight={tight}>Triglycerides</Title></ScaleProvider>), 't')!.props.style);

describe.each([['standard', type], ['calm', typeCalm]] as const)('STORY-114 a screen title, %s', (scale, t) => {
  it('STORY-114 tight: the body size, medium weight', async () => {
    // the weight is in the font file (STORY-132)
    expect(await style(scale, true)).toMatchObject({ fontSize: t.body.size, lineHeight: t.body.lineHeight, fontFamily: fontFamily.android.textMedium });
    expect((await style(scale, false))['fontSize']).toBe(t.headline.size);
  });
});
