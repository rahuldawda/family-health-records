// STORY-001 AC8: "Add a report" as a button in the page: on an empty Trends page in Standard (the theme's colour), and on Calm Home (outlined, full width, 64 dp). Standard's usual way in is the bottom bar (WithTabs, STORY-132).
import { useEffect, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { size, space, typeCalm } from '@fhr/ui';
import { useColors, type Scale } from '../kit.tsx';
import { disabledBox } from '../disabled-look.ts';
import { focusNode } from '../upload/focus.ts';
import { useLook } from '../look.ts';
import { asText, useRegular, useRadius } from '../regular-sizes.tsx';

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
  const look = useLook();
  const words = off ? c.onSurfaceVariant : calm ? c.primary : c.onAccent;
  const button = (
    <Pressable
      ref={ref} accessibilityRole="button" accessibilityLabel={t('upload.open')} accessibilityHint={off ? t('upload.entryOffline') : undefined} accessibilityState={{ disabled: off === true }} testID="add-report" onPress={off ? undefined : onOpen}
      style={[styles.base, { borderRadius: radius.lg }, calm ? { alignSelf: 'stretch', borderWidth: 2, borderColor: c.primary, marginTop: space[4] } : { alignSelf: 'flex-start' }, { minHeight: min, backgroundColor: calm ? 'transparent' : c.accent }, off ? disabledBox(c, !calm) : null]}
    >
      {calm || !look ? <Text importantForAccessibility="no" accessibilityElementsHidden style={{ color: words, marginRight: space[2], fontWeight: '700', fontSize: label.size, lineHeight: label.lineHeight }}>{t('common.iconAdd')}</Text> : null}
      <Text style={{ color: words, fontWeight: calm || !look ? '700' : '500', fontSize: label.size, lineHeight: label.lineHeight, flexShrink: 1 }}>{t('upload.open')}</Text>
    </Pressable>
  );
  if (!off) return button;
  // the reason is shown in words next to the button, not only read by TalkBack
  const reason = <Text testID="add-report-reason" style={{ color: c.onSurfaceVariant, ...asText(reg.type.body), textAlign: 'left' }}>{t('upload.entryOffline')}</Text>;
  return <View>{reason}{button}</View>;
}
const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] },
});
