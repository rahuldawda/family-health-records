// UP-1 (design B): the sheet of "Add a report": a file or photos, then Cancel. Nothing else (no camera, no import many, no WhatsApp help in this slice).
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { space } from '@fhr/ui';
import { Button, ScaleProvider, Title, useColors, useScale, type Scale } from '../kit.tsx';
import { useRegular, useRadius } from '../regular-sizes.tsx';
import { Icon } from '../Icon.tsx';

export interface UploadSourceSheetProps { look?: Scale; onChooseFile: () => void; onChoosePhotos: () => void; onCancel: () => void }

function Row({ id, title, hint, main, onPress }: { id: string; title: string; hint: string; main?: boolean; onPress: () => void }) {
  const radius = useRadius();
  const c = useColors();
  const sc = useScale();
  const reg = useRegular(sc.calm);
  if (sc.look) return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${hint}`} testID={id} onPress={onPress} style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingVertical: space[2] }}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: 40, height: 40, borderRadius: 20, marginRight: space[3], alignItems: 'center', justifyContent: 'center', backgroundColor: c.chip }}><Icon name={main ? 'reports' : 'image'} color={c.ink} /></View>
      <View style={{ flexGrow: 1, flexShrink: 1 }}>
        <Text style={{ ...sc.body, color: c.ink }}>{title}</Text>
        <Text style={{ ...sc.small, color: c.ink2 }}>{hint}</Text>
      </View>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ marginLeft: space[3] }}><Icon name="next" small color={c.ink3} /></View>
    </Pressable>
  );
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${hint}`} testID={id} onPress={onPress} style={[styles.row, { borderRadius: radius.md }, { minHeight: reg.row, backgroundColor: main ? c.accent : 'transparent', borderColor: c.primary }]}>
      <Text style={[styles.title, sc.label, { color: main ? c.onAccent : c.primary }]}>{title}</Text>
      <Text style={[sc.body, { color: main ? c.onAccent : c.onSurfaceVariant }]}>{hint}</Text>
    </Pressable>
  );
}

export function UploadSourceSheet(p: UploadSourceSheetProps) {
  const { t } = useTranslation();
  return (
    <ScaleProvider scale={p.look === 'calm' ? 'calm' : 'standard'}>
      <View testID="upload-sheet">
        <Title focus>{t('upload.chooseTitle')}</Title>
        <Row id="upload-choose-file" main title={t('upload.chooseFile')} hint={t('upload.chooseHintPhone')} onPress={p.onChooseFile} />
        <Row id="upload-choose-photos" title={t('upload.choosePhotos')} hint={t('upload.choosePhotosHintPhone')} onPress={p.onChoosePhotos} />
        <Button kind="text" testID="upload-cancel" label={t('upload.cancel')} onPress={p.onCancel} />
      </View>
    </ScaleProvider>
  );
}
const styles = StyleSheet.create({
  row: { justifyContent: 'center', padding: space[3], marginBottom: space[3], borderWidth: 2 },
  title: { fontWeight: '700' },
});
