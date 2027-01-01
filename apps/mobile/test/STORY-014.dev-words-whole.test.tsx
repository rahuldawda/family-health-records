// STORY-014 (Android unit): at large text on a narrow phone the read-as block keeps a marker name whole (design, sections 146 and 148). Android reports the lines it drew; a
// word cut between two of them asks for the lighter weight, the body size and less side space, never a smaller size than the look's body text. Synthetic.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewValue } from '@fhr/core';
import { space, type, typeCalm } from '@fhr/ui';
import { createI18n } from '@fhr/i18n';
import { mounter } from './helpers/mount.ts';

const m = mounter();
const look = { calm: false };
vi.mock('react', async (real) => ({ ...(await real<Record<string, unknown>>()), useState: (v: unknown) => m.hooks.useState(v), useContext: (c: { _currentValue: unknown }) => c._currentValue }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: createI18n({ locale: 'en-IN' }).instance.t }) }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('../src/kit.tsx', async (real) => ({
  ...(await real<Record<string, unknown>>()),
  useColors: () => ({}),
  useScale: () => { const t = look.calm ? typeCalm : type; return { calm: look.calm, body: { fontSize: t.body.size, lineHeight: t.body.lineHeight } }; },
}));
const { ReadBlock } = await import('../src/review/parts.tsx');

type El = { props: Record<string, any> };
const find = (n: unknown, id: string): El | null => {
  if (Array.isArray(n)) { for (const x of n) { const hit = find(x, id); if (hit) return hit; } return null; }
  if (n === null || typeof n !== 'object') return null;
  const el = n as El;
  return el.props?.testID === id ? el : find(el.props?.children, id);
};
const value = (name: string) => ({ id: 'v1', documentId: 'd1', status: 'pending', markerCode: null, rawText: name, valueOriginal: '180', unitOriginal: 'mg/dL', unitNormalised: 'mg/dL', refLow: null, refHigh: null, refRangeText: null, flag: null }) as unknown as ReviewValue;
const draw = (name = 'Triglycerides') => m.settle(ReadBlock, { value: value(name) });
const name = (tree: unknown) => find(tree, 'review-read-name')!.props;
const block = (tree: unknown) => find(tree, 'review-read')!.props.style as Record<string, number>;
/** What Android sends after drawing: the text of each line. */
const lines = (tree: unknown, ...parts: string[]) => name(tree).onTextLayout({ nativeEvent: { lines: parts.map((text) => ({ text })) } });

describe.each([['Standard', false, type], ['Calm', true, typeCalm]] as const)('STORY-014 the marker name in the read-as block, %s', (_, calm, t) => {
  beforeEach(() => { m.reset(); look.calm = calm; });
  it('STORY-014 as drawn: the title size, bold, the usual padding', async () => {
    const tree = await draw();
    expect(name(tree).style).toMatchObject({ fontSize: t.title.size, lineHeight: t.title.lineHeight, fontWeight: '700' });
    expect(block(tree)['paddingHorizontal'] ?? block(tree)['padding']).toBe(space[4]);
  });
  it('STORY-014 a word cut between two lines: body size, medium weight, less side space', async () => {
    lines(await draw(), 'Triglycerid', 'es');
    const tree = await draw();
    expect(name(tree).style).toMatchObject({ fontSize: t.body.size, lineHeight: t.body.lineHeight, fontWeight: '500' });
    expect(block(tree)['paddingHorizontal']).toBe(space[2]);
    expect(find(tree, 'review-read-name')!.props.children).toBe('Triglycerides');
  });
  it('STORY-014 a break at a space, after a hyphen or after a slash changes nothing', async () => {
    for (const parts of [['Total ', 'Cholesterol'], ['Non-', 'HDL'], ['Albumin/', 'Creatinine'], ['Triglycerides']]) {
      m.reset();
      lines(await draw(parts.join('')), ...parts);
      expect(name(await draw(parts.join(''))).style).toMatchObject({ fontWeight: '700', fontSize: t.title.size });
    }
  });
  it('STORY-014 the next value starts at the usual size again', async () => {
    lines(await draw(), 'Triglycerid', 'es');
    expect(name(await draw('Urea')).style).toMatchObject({ fontWeight: '700', fontSize: t.title.size });
  });
});
