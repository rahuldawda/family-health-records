// STORY-114 AC1: "Correct" on a point's details and on a row of the list. Off without a connection, with the reason under it.
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Body, Button } from '../kit.tsx';

export function CorrectButton(p: { id: string; testID: string; test: string; value: string; date: string; online: boolean; onPress: (id: string) => void }) {
  const { t } = useTranslation();
  return (
    <View>
      <Button kind="outlined" testID={p.testID} label={t('changes.correct')} spoken={t('changes.correctLabel', { test: p.test, value: p.value, date: p.date })} disabled={!p.online} onPress={() => p.onPress(p.id)} />
      {!p.online ? <Body muted>{t('changes.offline')}</Body> : null}
    </View>
  );
}
