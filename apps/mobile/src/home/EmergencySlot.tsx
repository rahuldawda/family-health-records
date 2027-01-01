import { Pressable, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { size, space, typeCalm } from '@fhr/ui';
import { useColors } from '../kit.tsx';
import { useRegular, useRadius } from '../regular-sizes.tsx';

/** S5-B3, STORY-051 AC1 and STORY-073 AC5: the Home entry "Emergency card", full width, outlined, as high as a main button (OD-023). With no `onOpen` (a build without the feature) it draws nothing. */
export function EmergencySlot({ look = 'standard', onOpen, testId = 'home-emergency' }: { look?: 'standard' | 'calm'; onOpen?: () => void; /** The id of the button: `disclaimer-emergency` on the disclaimer step (S5-B5). */ testId?: string } = {}) {
  return onOpen ? <EmergencyButton look={look} onOpen={onOpen} testId={testId} /> : null;
}

function EmergencyButton({ look, onOpen, testId }: { look: 'standard' | 'calm'; onOpen: () => void; testId: string }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const reg = useRegular(look === 'calm');
  const ty = look === 'calm' ? typeCalm.label : reg.type.label;
  return (
    <Pressable
      testID={testId} accessibilityRole="button" accessibilityLabel={t('emergency.whoseTitle')} onPress={onOpen}
      style={{ minHeight: look === 'calm' ? size.targetCalm : reg.main, alignSelf: 'stretch', flexDirection: 'row', gap: space[2], justifyContent: 'center', alignItems: 'center', borderRadius: radius.lg, borderWidth: 1.5, borderColor: c.primary, paddingHorizontal: space[5], marginBottom: space[4] }}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 24, height: 24 }}>
        <View style={{ position: 'absolute', left: 9, top: 2, width: 6, height: 20, backgroundColor: c.primary }} />
        <View style={{ position: 'absolute', left: 2, top: 9, width: 20, height: 6, backgroundColor: c.primary }} />
      </View>
      <Text style={{ color: c.primary, fontSize: ty.size, lineHeight: ty.lineHeight, fontWeight: '500', textAlign: 'center' }}>{t('emergency.whoseTitle')}</Text>
    </Pressable>
  );
}
