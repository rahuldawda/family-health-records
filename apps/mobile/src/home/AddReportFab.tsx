// STORY-001 AC8: the way in, "Add a report" on Home. Nothing for a viewer or with no props (the S5-0b Home seam). Standard: an extended button pinned bottom right, drawn AFTER the scroll content (so TalkBack reaches it
// last), 56 dp. Calm: an outlined full-width button in the flow, 64 dp.
import { useEffect, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { radius, size, space, type, typeCalm } from '@fhr/ui';
import { useColors, type Scale } from '../kit.tsx';
import { focusNode } from '../upload/focus.ts';

export interface AddReportFabProps { canAdd?: boolean; onOpen?: () => void; look?: Scale; /** Changes each time the flow closes: TalkBack focus goes back to this button. */ focusKey?: number }

export function AddReportFab(p: AddReportFabProps = {}) {
  if (p.canAdd !== true || typeof p.onOpen !== 'function') return null;
  return <Fab onOpen={p.onOpen} calm={p.look === 'calm'} focusKey={p.focusKey} />;
}

function Fab({ onOpen, calm, focusKey }: { onOpen: () => void; calm: boolean; focusKey?: number }) {
  const { t } = useTranslation();
  const c = useColors();
  const min = calm ? size.targetCalm : size.targetMain;
  const label = calm ? typeCalm.label : type.label; // the one control older people must find: the same label size as every other button
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => { if (focusKey) focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current); }, [focusKey]);
  return (
    <Pressable
      ref={ref} accessibilityRole="button" accessibilityLabel={t('upload.open')} testID="add-report" onPress={onOpen}
      style={[styles.base, calm ? { alignSelf: 'stretch', borderWidth: 2, borderColor: c.primary, marginTop: space[4] } : styles.pinned, { minHeight: min, backgroundColor: calm ? 'transparent' : c.primary }]}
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
