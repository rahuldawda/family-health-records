// UP-1 (design B): the sheet of "Add a report": a file or photos, then Cancel. Nothing else (no camera, no import many, no WhatsApp help in this slice).
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { space } from '@fhr/ui';
import { Button, ScaleProvider, Title, useColors, useScale, type Scale } from '../kit.tsx';
import { useRegular, useRadius } from '../regular-sizes.tsx';

export interface UploadSourceSheetProps { look?: Scale; onChooseFile: () => void; onChoosePhotos: () => void; onCancel: () => void }

function Row({ id, title, hint, main, onPress }: { id: string; title: string; hint: string; main?: boolean; onPress: () => void }) {
  const radius = useRadius();
  const c = useColors();
  const sc = useScale();
  const reg = useRegular(sc.calm);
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
