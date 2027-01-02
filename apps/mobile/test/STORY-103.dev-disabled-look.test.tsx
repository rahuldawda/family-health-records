// STORY-103 AC11 (design ruling, design-manager 23 Dec 2026 section 11): a disabled control keeps opacity 1 and uses the disabled colours; the reason line stays. And the large title is never
// more than 16% of the window width. Plain Node: each component is called with stand-in hooks and the elements it returns are read. Synthetic data only.
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const h = vi.hoisted(() => ({ width: 320, fontScale: 1 }));
vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useState: (init: unknown) => [typeof init === 'function' ? (init as () => unknown)() : init, () => {}],
  useRef: (init: unknown) => ({ current: init }),
  useContext: (c: { _currentValue: unknown }) => c._currentValue,
  useEffect: () => {},
}));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', StyleSheet: { create: <T,>(s: T) => s, hairlineWidth: 1 }, useColorScheme: () => 'light', useWindowDimensions: () => ({ width: h.width, height: 640, scale: 1, fontScale: h.fontScale }), AccessibilityInfo: {}, findNodeHandle: () => null }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const { color } = await import('@fhr/ui');
const { emptyCard } = await import('@fhr/core');
const { Button, Title } = await import('../src/kit.tsx');
const { AddReportFab } = await import('../src/home/AddReportFab.tsx');
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');
const { PersonRow } = await import('../src/upload/UploadPersonScreen.tsx');
const { WhoseCard } = await import('../src/emergency/WhoseCard.tsx');
const c = color.light;

interface El { type: unknown; props: Record<string, any> }
/** The host elements a component draws, with the components inside it called too. */
function draw(node: ReactNode): El[] {
  if (Array.isArray(node)) return node.flatMap(draw);
  if (node === null || typeof node !== 'object') return [];
  const el = node as unknown as El;
  if (typeof el.type === 'function') return draw((el.type as (p: unknown) => ReactNode)(el.props));
  return [...(typeof el.type === 'string' ? [el] : []), ...draw(el.props.children as ReactNode)];
}
const css = (e: El): Record<string, unknown> => Object.assign({}, ...[e.props.style].flat(3).filter(Boolean));
const byId = (tree: El[], id: string) => tree.find((e) => e.props.testID === id)!;
const colorsIn = (e: El) => draw(e.props.children as ReactNode).filter((x) => x.type === 'Text').map((x) => css(x).color);
const red = [c.primary, c.error];

/** `filled` carries the grey fill; `outlined` only the border; `text` neither. */
function expectDisabled(e: El, kind: 'filled' | 'outlined' | 'text', label: string) {
  if (kind === 'outlined') expect(css(e).borderWidth, `${label} border width`).toBe(1.5);
  const s = css(e);
  expect(s.opacity ?? 1, `${label} opacity`).toBe(1);
  expect(s.backgroundColor ?? 'transparent', `${label} fill`).toBe(kind === 'filled' ? c.surfaceContainerHigh : 'transparent');
  if (kind === 'text') expect(s.borderColor ?? 'transparent', `${label} border`).toBe('transparent');
  else { expect(s.borderColor, `${label} border`).toBe(c.outlineVariant); expect(s.borderWidth, `${label} border width`).toBe(1.5); }
  const colors = colorsIn(e);
  expect(colors.length, `${label} words`).toBeGreaterThan(0);
  for (const x of colors) expect(red, `${label} word colour`).not.toContain(x);
  expect(colors, `${label} word colour`).toContain(c.onSurfaceVariant);
}

/** The kit's buttons and rows in Standard (STORY-132 AC5): grey, or nothing behind the words, with no border, and words that still reach 4.5 to 1. */
function expectOff(e: El, ground: string, label: string) {
  const s = css(e);
  expect([s.opacity ?? 1, s.backgroundColor ?? 'transparent', s.borderWidth ?? 0], label).toEqual([1, ground, 0]);
  const colors = colorsIn(e);
  expect(colors.length, `${label} words`).toBeGreaterThan(0);
  for (const x of colors) expect([c.ink2, c.ink3], `${label} word colour`).toContain(x);
}

describe('STORY-103 AC11 disabled buttons (Android)', () => {
  for (const [kind, look] of [['primary', c.hover], ['outlined', c.hover], ['text', 'transparent']] as const) {
    for (const danger of [false, true]) {
      it(`STORY-103 AC11 a disabled ${danger ? 'red ' : ''}${kind} button`, () => {
        const b = byId(draw(<Button kind={kind} testID="b" label="x" onPress={() => {}} disabled danger={danger} />), 'b');
        expectOff(b, look, kind);
      });
    }
  }
  it('STORY-103 AC11 an enabled button is as before', () => {
    const s = css(byId(draw(<Button kind="primary" testID="b" label="x" onPress={() => {}} />), 'b'));
    expect([s.backgroundColor, s.borderWidth, s.opacity ?? 1]).toEqual([c.accent, 0, 1]);
  });
  it('STORY-103 AC11 "Add a report" when the family list never loaded, Standard (filled) and Calm (outlined); the reason stays', () => {
    for (const [look, kind] of [['standard', 'filled'], ['calm', 'outlined']] as const) {
      const tree = draw(<AddReportFab unavailable look={look} />);
      expectDisabled(byId(tree, 'add-report'), kind, look);
      expect(byId(tree, 'add-report-reason')).toBeDefined();
    }
  });
  it('STORY-103 AC11 the emergency card: Add on a full list, and Save while saving', () => {
    const noop = () => {};
    const full = Array.from({ length: 30 }, (_, n) => `Item ${n}`);
    const tree = draw(<EditEmergencyCard card={emptyCard()} draft={{ ...emptyCard(), allergies: full }} canEdit editing online status="saving" onAdd={noop} onEdit={noop} onChange={noop} onSave={noop} onCancel={noop} />);
    expectDisabled(byId(tree, 'ec-add-allergy'), 'outlined', 'add');
    expectDisabled(byId(tree, 'ec-save'), 'filled', 'save');
  });
  it('STORY-103 AC11 a person who cannot be chosen for an upload', () => {
    const row = byId(draw(<PersonRow person={{ id: 'p', name: 'Asha Synthetic' }} chosen={false} off reason="why" onChoose={() => {}} />), 'upload-person-p');
    expectOff(row, 'transparent', 'row');
  });
  for (const look of ['standard', 'calm'] as const) {
    it(`STORY-103 AC11 "Whose card?" offline, ${look}: a card that is not saved, and the other cards line; no primary colour anywhere in them`, () => {
      const rows = [{ profileId: 'p', name: 'Asha Synthetic', age: 60, isYou: false, available: false }];
      const tree = draw(<WhoseCard rows={rows as never} look={look} onOpen={() => {}} onBack={() => {}} othersOnline />);
      for (const id of ['ec-person-p', 'ec-others-offline']) {
        const row = byId(tree, id);
        // Standard: a row of the look, without a frame (STORY-132)
        if (look === 'calm') expectDisabled(row, 'outlined', id); else expectOff(row, 'transparent', id);
        for (const x of draw(row.props.children as ReactNode)) expect(red, id).not.toContain(css(x).backgroundColor);
      }
    });
  }
});

describe('STORY-103 the large title is at most 16% of the window width (Android)', () => {
  const title = () => draw(<Title testID="t">x</Title>).find((e) => e.props.testID === 't')!;
  for (const [width, fontScale, size, line] of [[240, 2, 38.4, 48], [320, 2, 48, 56], [320, 1, 24, 28], [1280, 2, 48, 56]] as const) {
    it(`STORY-103 at ${width} dp and text scale ${fontScale} the title is ${size} dp high on a ${line} dp line`, () => {
      h.width = width; h.fontScale = fontScale;
      const t = title();
      const s = css(t) as { fontSize: number; lineHeight: number };
      // React Native multiplies both by the text scale, no further than maxFontSizeMultiplier
      const by = Math.min(fontScale, t.props.maxFontSizeMultiplier as number);
      expect(s.fontSize * by).toBeCloseTo(size);
      expect(s.lineHeight * by).toBeCloseTo(line);
    });
  }
});
