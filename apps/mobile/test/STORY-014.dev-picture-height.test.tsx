// STORY-014 (design section 149), Android: the picture box's least height is 80 dp on a window under 760 high and under 768 wide, in both looks; elsewhere 140 (Calm 200). Made-up values.
import { describe, expect, it, vi } from 'vitest';
import { byTestId, renderSettled, resetRender } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ width: 320, height: 640, calm: false }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', useWindowDimensions: () => ({ width: world.width, height: world.height, scale: 1, fontScale: 1 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: world.calm, body: {}, label: {} }), Button: 'Pressable' }));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: 'View' }));
vi.mock('../src/RangeStatus.tsx', () => ({ RangeStatus: 'View', StatusChip: 'View' }));
vi.mock('../src/RangeLine.tsx', () => ({ RangeLine: 'View' }));

const { CropPicture } = await import('../src/review/parts.tsx');

const least = async () => {
  resetRender();
  const tree = await renderSettled(<CropPicture state={{ k: 'loading' }} alt="row" onRetry={() => {}} />);
  return (byTestId(tree, 'review-crop')!.props.style as { minHeight: number }).minHeight;
};

describe('STORY-014 the least height of the row picture (Android)', () => {
  it.each([[320, 640, 80, 80], [412, 915, 140, 200], [360, 759, 80, 80], [360, 760, 140, 200], [768, 640, 140, 200]])('STORY-014 a window %i x %i: %i dp, Calm %i', async (width, height, standard, calm) => {
    Object.assign(world, { width, height, calm: false });
    expect(await least()).toBe(standard);
    world.calm = true;
    expect(await least()).toBe(calm);
  });
});
