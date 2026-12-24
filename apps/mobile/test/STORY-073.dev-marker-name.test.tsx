// STORY-073 and STORY-026 (Android unit, design sections 146 and 148): a marker name the phone cut inside a word is drawn again medium, never smaller than the body text. Synthetic.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mounter } from './helpers/mount.ts';

const m = mounter();
vi.mock('react', async (real) => ({ ...(await real<Record<string, unknown>>()), useState: (v: unknown) => m.hooks.useState(v) }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
const { MarkerName } = await import('../src/MarkerName.tsx');

const style = { fontSize: 26, lineHeight: 34, fontWeight: '700' } as const;
const draw = async (name = 'Triglycerides', tight?: object) => (await m.settle(MarkerName, { name, style, ...(tight ? { tight } : {}) })) as { props: Record<string, any> };
const lines = (el: { props: Record<string, any> }, ...parts: string[]) => el.props.onTextLayout({ nativeEvent: { lines: parts.map((text) => ({ text })) } });

describe('STORY-073 AC3 a marker name drawn large (Android)', () => {
  beforeEach(() => m.reset());
  it('STORY-073 AC3 whole: drawn as asked', async () => {
    const el = await draw();
    lines(el, 'Triglycerides');
    expect((await draw()).props.style).toEqual(style);
    expect(el.props.children).toBe('Triglycerides');
  });
  it('STORY-073 AC3 cut inside a word: medium, with the smaller size the place allows', async () => {
    lines(await draw('Triglycerides', { fontSize: 22 }), 'Triglycerid', 'es');
    expect((await draw('Triglycerides', { fontSize: 22 })).props.style).toEqual({ ...style, fontSize: 22, fontWeight: '500' });
  });
  it('STORY-026 STORY-073 the next name starts as asked again', async () => {
    lines(await draw(), 'Triglycerid', 'es');
    expect((await draw('Urea')).props.style).toEqual(style);
  });
});

describe('STORY-026 STORY-073 the title of a trend that was cut (Android)', () => {
  it('STORY-026 STORY-073 12% of the window, never under the body text, never larger than the other titles', async () => {
    const { markerTitleCap, titleCap } = await import('../src/title-cap.ts');
    const at = (width: number, body: number, scale = 2) => markerTitleCap(32, 40, body, width, scale);
    // px drawn = 32 x multiplier: Calm body 22 at 200% is 44, above 12% of 320 or 360
    for (const width of [320, 360]) expect(32 * at(width, 22).maxFontSizeMultiplier).toBeCloseTo(44);
    expect(32 * at(400, 18).maxFontSizeMultiplier).toBeCloseTo(48);
    expect(at(800, 22).maxFontSizeMultiplier).toBeLessThanOrEqual(titleCap(32, 40, 800, 2).maxFontSizeMultiplier);
    expect(at(320, 22).style).toEqual({ fontSize: 32, lineHeight: 40, fontWeight: '500' });
  });
});
