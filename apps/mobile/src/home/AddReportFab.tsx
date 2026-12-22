// STORY-001 AC8: the way in, "Add a report" on Home. Nothing for a viewer or with no props (the S5-0b Home seam). Standard: an extended button pinned bottom right, drawn AFTER the scroll content (so TalkBack reaches it
// last), 56 dp. Calm: an outlined full-width button in the flow, 64 dp.
import { useEffect, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { radius, size, space, type, typeCalm } from '@fhr/ui';
import { useColors, type Scale } from '../kit.tsx';
import { focusNode } from '../upload/focus.ts';

export interface AddReportFabProps { canAdd?: boolean; onOpen?: () => void; look?: Scale; /** The family list has never loaded: drawn disabled, with the reason, instead of not at all. */ unavailable?: boolean; /** Changes each time the flow closes: TalkBack focus goes back to this button. */ focusKey?: number }

export function AddReportFab(p: AddReportFabProps = {}) {
  if (p.unavailable === true && p.canAdd !== true) return <Fab onOpen={() => {}} calm={p.look === 'calm'} focusKey={p.focusKey} off />;
  if (p.canAdd !== true || typeof p.onOpen !== 'function') return null;
  return <Fab onOpen={p.onOpen} calm={p.look === 'calm'} focusKey={p.focusKey} />;
}

function Fab({ onOpen, calm, focusKey, off }: { onOpen: () => void; calm: boolean; focusKey?: number; off?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const min = calm ? size.targetCalm : size.targetMain;
  const label = calm ? typeCalm.label : type.label; // the one control older people must find: the same label size as every other button
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => { if (focusKey) focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current); }, [focusKey]);
  return (
    <Pressable
      ref={ref} accessibilityRole="button" accessibilityLabel={t('upload.open')} accessibilityHint={off ? t('upload.entryOffline') : undefined} accessibilityState={{ disabled: off === true }} testID="add-report" onPress={off ? undefined : onOpen}
      style={[styles.base, calm ? { alignSelf: 'stretch', borderWidth: 2, borderColor: c.primary, marginTop: space[4] } : styles.pinned, { minHeight: min, opacity: off ? 0.7 : 1, backgroundColor: calm ? 'transparent' : c.primary }]}
    >
      <Text importantForAccessibility="no" accessibilityElementsHidden style={{ color: calm ? c.primary : c.onPrimary, marginRight: space[2], fontWeight: '700', fontSize: label.size, lineHeight: label.lineHeight }}>{t('common.iconAdd')}</Text>
      <Text style={{ color: calm ? c.primary : c.onPrimary, fontWeight: '700', fontSize: label.size, lineHeight: label.lineHeight }}>{t('upload.open')}</Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5], borderRadius: radius.full },
  pinned: { position: 'absolute', right: space[4], bottom: space[4] },
});

/** How much of the bottom of Home the pinned button takes: its height (the minimum, or its label at the phone's font scale when that is taller), its distance from the bottom edge and one more `space.4` of air. Home sits above the tab bar, which already clears the
 * navigation bar, so the bottom inset is NOT counted again (design review, finding 8).
 * Home's scroll area ends this far above the bottom, so no control is ever drawn under the button, scrolled or not (STORY-001, STORY-080 sign-out). */
export function fabReserve(fontScale: number): number {
  const scale = Number.isFinite(fontScale) && fontScale > 1 ? fontScale : 1;
  const height = Math.max(size.targetMain, Math.ceil(type.label.lineHeight * scale));
  return height + space[4] + space[4];
}
