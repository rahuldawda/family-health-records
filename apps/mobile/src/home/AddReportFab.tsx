// STORY-001 AC8: the way in, "Add a report" on Home. Nothing for a viewer or with no props (the S5-0b Home seam). Standard: an extended button pinned bottom right, drawn AFTER the scroll content (so TalkBack reaches it
// last), as high as a main button. Calm: an outlined full-width button in the flow, 64 dp.
import { useEffect, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { size, space, typeCalm } from '@fhr/ui';
import { useColors, type Scale } from '../kit.tsx';
import { disabledBox } from '../disabled-look.ts';
import { focusNode } from '../upload/focus.ts';
import { asText, regularSizes, useRegular, type RegularSizes, useRadius } from '../regular-sizes.tsx';

export interface AddReportFabProps { canAdd?: boolean; onOpen?: () => void; look?: Scale; /** The family list has never loaded: drawn disabled, with the reason, instead of not at all. */ unavailable?: boolean; /** Changes each time the flow closes: TalkBack focus goes back to this button. */ focusKey?: number }

let lastFocusKey = 0;
/** TalkBack focus goes to the button once per return from the flow: a key already used (Home drawn again later with the same key) does nothing. */
export function takeFocusKey(key: number | undefined): boolean {
  if (!key || key === lastFocusKey) return false;
  lastFocusKey = key;
  return true;
}

export function AddReportFab(p: AddReportFabProps = {}) {
  if (p.unavailable === true && p.canAdd !== true) return <Fab onOpen={() => {}} calm={p.look === 'calm'} focusKey={p.focusKey} off />;
  if (p.canAdd !== true || typeof p.onOpen !== 'function') return null;
  return <Fab onOpen={p.onOpen} calm={p.look === 'calm'} focusKey={p.focusKey} />;
}

function Fab({ onOpen, calm, focusKey, off }: { onOpen: () => void; calm: boolean; focusKey?: number; off?: boolean }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const reg = useRegular(calm);
  const min = calm ? size.targetCalm : reg.main;
  const label = calm ? typeCalm.label : reg.type.label; // the one control older people must find: the same label size as every other button
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => { if (takeFocusKey(focusKey)) focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current); }, [focusKey]);
  const words = off ? c.onSurfaceVariant : calm ? c.primary : c.onAccent;
  const button = (
    <Pressable
      ref={ref} accessibilityRole="button" accessibilityLabel={t('upload.open')} accessibilityHint={off ? t('upload.entryOffline') : undefined} accessibilityState={{ disabled: off === true }} testID="add-report" onPress={off ? undefined : onOpen}
      style={[styles.base, { borderRadius: radius.lg }, calm ? { alignSelf: 'stretch', borderWidth: 2, borderColor: c.primary, marginTop: space[4] } : off ? null : styles.pinned, { minHeight: min, backgroundColor: calm ? 'transparent' : c.primary }, off ? disabledBox(c, !calm) : null]}
    >
      <Text importantForAccessibility="no" accessibilityElementsHidden style={{ color: words, marginRight: space[2], fontWeight: '700', fontSize: label.size, lineHeight: label.lineHeight }}>{t('common.iconAdd')}</Text>
      <Text style={{ color: words, fontWeight: '700', fontSize: label.size, lineHeight: label.lineHeight }}>{t('upload.open')}</Text>
    </Pressable>
  );
  if (!off) return button;
  // the reason is shown in words next to the button, not only read by TalkBack
  const reason = <Text testID="add-report-reason" style={{ color: c.onSurfaceVariant, ...asText(reg.type.body), textAlign: calm ? 'left' : 'right' }}>{t('upload.entryOffline')}</Text>;
  return calm ? <View>{reason}{button}</View> : <View style={styles.pinnedReason}>{reason}{button}</View>;
}
const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] },
  pinned: { position: 'absolute', right: space[4], bottom: space[4] },
  pinnedReason: { position: 'absolute', left: space[4], right: space[4], bottom: space[4], alignItems: 'flex-end' },
});

/** How much of the bottom of Home the pinned button takes: its height (the minimum, or its label at the phone's font scale when that is taller), its distance from the bottom edge and one more `space.4` of air. Home sits above the tab bar, which already clears the
 * navigation bar, so the bottom inset is NOT counted again (design review, finding 8).
 * Home's scroll area ends this far above the bottom, so no control is ever drawn under the button, scrolled or not (STORY-001, STORY-080 sign-out). */
export function fabReserve(fontScale: number, withReason = false, { main, type }: Pick<RegularSizes, 'main' | 'type'> = regularSizes(false)): number {
  const scale = Number.isFinite(fontScale) && fontScale > 1 ? fontScale : 1;
  const height = Math.max(main, Math.ceil(type.label.lineHeight * scale));
  const reason = withReason ? Math.ceil(type.body.lineHeight * scale) * 2 + space[2] : 0; // room for the reason line (two lines)
  return height + space[4] + space[4] + reason;
}
