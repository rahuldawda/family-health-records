import { Pressable, useWindowDimensions, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { cardSize, radius as corners, size, space, typeCalm, typeLook } from '@fhr/ui';
import { useLook } from '../look.ts';
import { lineBox } from '../disabled-look.ts';
import { CardFace } from '../emergency/CardFace.tsx';
import { useColors } from '../kit.tsx';
import { asText, useRegular, useRadius } from '../regular-sizes.tsx';

/** S5-B3, STORY-051 AC1 and STORY-073 AC5: the Home entry "Emergency card", full width, outlined, as high as a main button (OD-023). With no `onOpen` (a build without the feature) it draws nothing. */
export function EmergencySlot({ look = 'standard', onOpen, testId = 'home-emergency', corner }: { /** Standard Home: the small card at the top right (STORY-132 AC7, AC10). */ corner?: boolean; look?: 'standard' | 'calm'; onOpen?: () => void; /** The id of the button: `disclaimer-emergency` on the disclaimer step (S5-B5). */ testId?: string } = {}) {
  return onOpen ? corner ? <CornerCard onOpen={onOpen} testId={testId} /> : <EmergencyButton look={look} onOpen={onOpen} testId={testId} /> : null;
}

function EmergencyButton({ look, onOpen, testId }: { look: 'standard' | 'calm'; onOpen: () => void; testId: string }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const reg = useRegular(look === 'calm');
  const ty = look === 'calm' ? typeCalm.label : reg.type.label;
  const plain = useLook() && look === 'standard';
  const { width } = useWindowDimensions();
  // Calm Home: the entry keeps its height and its place, and is the card itself (components.md section 8)
  if (look === 'calm' && testId === 'home-emergency') {
    const wide = width - 2 * space[4];
    return (
      <Pressable testID={testId} accessibilityRole="button" accessibilityLabel={t('emergency.whoseTitle')} onPress={onOpen} style={{ minHeight: size.targetCalm, marginBottom: space[4] }}>
        <CardFace small width={wide} drawn={size.targetCalm} at={[wide - 44, 10, 52]} radius={radius.lg}>
          <View style={{ minHeight: size.targetCalm - cardSize.sideCorner - 1, justifyContent: 'center', paddingHorizontal: space[5] }}>
            <Text style={{ color: c.cardInk, fontSize: ty.size, lineHeight: ty.lineHeight, fontWeight: '500' }}>{t('emergency.whoseTitle')}</Text>
          </View>
        </CardFace>
      </Pressable>
    );
  }
  if (plain) return (
    <Pressable testID={testId} accessibilityRole="button" accessibilityLabel={t('emergency.whoseTitle')} onPress={onOpen} style={{ minHeight: reg.main, alignSelf: 'stretch', justifyContent: 'center', alignItems: 'center', borderRadius: radius.control, ...lineBox(c), paddingHorizontal: space[4], marginBottom: space[4] }}>
      <Text style={{ color: c.ink, fontSize: ty.size, lineHeight: ty.lineHeight, fontWeight: '500', textAlign: 'center' }}>{t('emergency.whoseTitle')}</Text>
    </Pressable>
  );
  return (
    <Pressable
      testID={testId} accessibilityRole="button" accessibilityLabel={t('emergency.whoseTitle')} onPress={onOpen}
      style={{ minHeight: look === 'calm' ? size.targetCalm : reg.main, alignSelf: 'stretch', flexDirection: 'row', gap: space[2], justifyContent: 'center', alignItems: 'center', borderRadius: radius.lg, borderWidth: 1.5, borderColor: c.primary, paddingHorizontal: space[5], marginBottom: space[4] }}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 24, height: 24 }}>
        <View style={{ position: 'absolute', left: 9, top: 2, width: 6, height: 20, backgroundColor: c.primary }} />
        <View style={{ position: 'absolute', left: 2, top: 9, width: 20, height: 6, backgroundColor: c.primary }} />
      </View>
      <Text style={{ color: c.primary, fontSize: ty.size, lineHeight: ty.lineHeight, fontWeight: '500', textAlign: 'center', flexShrink: 1 }}>{t('emergency.whoseTitle')}</Text>
    </Pressable>
  );
}

/** The corner card: 92 x 56 and the words "Emergency card", never "Emergency" alone. No pattern: it would run behind the words. It grows with the text. */
function CornerCard({ onOpen, testId }: { onOpen: () => void; testId: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const k = Math.max(fontScale || 1, 1);
  const width = Math.round(92 * k);
  const height = Math.round(56 * k);
  return (
    <Pressable testID={testId} accessibilityRole="button" accessibilityLabel={t('emergency.whoseTitle')} onPress={onOpen}>
      <CardFace small width={width} radius={corners.control}>
        <View style={{ minHeight: height - cardSize.sideCorner, justifyContent: 'flex-end', padding: space[2] }}>
          <Text style={{ ...asText(typeLook.quiet), color: c.cardInk }}>{t('emergency.whoseTitle')}</Text>
        </View>
      </CardFace>
    </Pressable>
  );
}
