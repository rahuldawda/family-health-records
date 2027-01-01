// STORY-050, STORY-073 AC3: on the emergency card's form "<medicine> removed" has the room of whole words at 200% text, with Undo under it at the right, and a line parts one medicine from the next, because "Remove" stands under its
// own at large text. Made-up names.
import { expect, it, vi } from 'vitest';
import { emptyCard } from '@fhr/core';
import { type } from '@fhr/ui';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', TextInput: 'TextInput', StyleSheet: { create: <T,>(s: T) => s }, useColorScheme: () => 'light', findNodeHandle: () => null,
  AccessibilityInfo: { setAccessibilityFocus: () => {}, announceForAccessibility: () => {} }, useWindowDimensions: () => ({ width: 320, height: 640, scale: 2, fontScale: 2 }),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');
const { TextScaleProvider } = await import('../src/text-scale.tsx');

const nothing = () => {};
const form = <TextScaleProvider><EditEmergencyCard card={null} draft={{ ...emptyCard(), medicines: ['Testomol', 'Samplin'] }} canEdit editing online status="idle" onAdd={nothing} onEdit={nothing} onChange={nothing} onSave={nothing} onCancel={nothing} /></TextScaleProvider>;
const css = (n: Node) => Object.assign({}, ...[n.props.style].flat(3).filter(Boolean)) as Record<string, unknown>;
const rowOf = (nodes: (Node | string)[], id: string): Node | null => {
  for (const n of nodes) if (typeof n !== 'string') { if (n.children.some((k) => typeof k !== 'string' && k.props.testID === id)) return n; const deep = rowOf(n.children, id); if (deep) return deep; }
  return null;
};

it('STORY-050 STORY-073 AC3 "removed" beside Undo, and the line between two medicines', async () => {
  resetRender();
  let tree = await renderSettled(form);
  expect(css(rowOf(tree, 'ec-remove-medicine-0')!).borderTopWidth).toBeUndefined();
  expect(css(rowOf(tree, 'ec-remove-medicine-1')!).borderTopWidth).toBe(1);
  (byTestId(tree, 'ec-remove-medicine-0')!.props.onPress as (e?: unknown) => void)({});
  tree = await renderSettled(form);
  expect(css(rowOf(tree, 'ec-undo-medicine')!)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' });
  const words = css(byTestId(tree, 'ec-undo-medicine')!);
  expect(words).toMatchObject({ flexGrow: 1, width: type.body.size * 8 * 2, maxWidth: '100%' });
  expect(words.flex ?? words.flexShrink ?? words.flexBasis).toBeUndefined();
});
