// STORY-073 (large text): a name that the phone had to cut inside a word is drawn smaller. The screen is no longer made anew when the phone's text size changes (plugins/with-font-scale.ts), so the smaller drawing has to go
// again with the large text, and may not be lost when the lines are reported before the new size. Plain Node, no device; made-up name.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byTestId, renderSettled, resetRender } from './helpers/mini-render.ts';

const phone = vi.hoisted(() => ({ fontScale: 1 }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-native', () => ({ Text: 'Text', useWindowDimensions: () => ({ width: 360, height: 640, scale: 2, fontScale: phone.fontScale }) }));
const { TextScaleProvider } = await import('../src/text-scale.tsx');
const { MarkerName } = await import('../src/MarkerName.tsx');

const SPLIT = [{ text: 'Triglyceri' }, { text: 'des' }];
const WHOLE = [{ text: 'Triglycerides' }];
const draw = async () => byTestId(await renderSettled(<TextScaleProvider><MarkerName testID="name" name="Triglycerides" style={{ fontSize: 28 }} tight={{ fontSize: 16 }} /></TextScaleProvider>), 'name')!;
/** the phone reports the lines it drew; then the app draws again */
const lines = async (drawn: { text: string }[]) => { ((await draw()).props.onTextLayout as (e: unknown) => void)({ nativeEvent: { lines: drawn } }); };
const size = async () => ((await draw()).props.style as { fontSize: number }).fontSize;

beforeEach(() => { resetRender(); phone.fontScale = 1; });

describe('STORY-073 a name that was cut follows the text size', () => {
  it('STORY-073 large text cuts it: small; back at normal text: large again; large text again: small at once', async () => {
    await lines(WHOLE);
    expect(await size()).toBe(28);
    phone.fontScale = 2; await lines(SPLIT);
    expect(await size()).toBe(16);
    await lines(WHOLE); // the small drawing fits
    expect(await size()).toBe(16);
    phone.fontScale = 1; await lines(WHOLE);
    expect(await size()).toBe(28);
    phone.fontScale = 2;
    expect(await size()).toBe(16);
  });
  it('STORY-073 the lines of the large text come before the new size is known: the name is not left cut, and is large again afterwards', async () => {
    await lines(SPLIT);
    phone.fontScale = 2;
    expect(await size()).toBe(16);
    phone.fontScale = 1;
    expect(await size()).toBe(28);
  });
  it('STORY-073 a name that is cut at a smaller size too stays small', async () => {
    phone.fontScale = 2; await lines(SPLIT);
    phone.fontScale = 1.5; await lines(SPLIT);
    expect(await size()).toBe(16);
  });
});
