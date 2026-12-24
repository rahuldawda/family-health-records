// STORY-114 AC1: "Correct" on a point's details, on a row of the list and on a value in a report's list. Off without a connection, with the reason under it.
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Body, Button } from '../kit.tsx';

export function CorrectButton(p: { id: string; testID: string; test: string; value: string; /** null: a report with no date, and the name leaves it out. */ date: string | null; online: boolean; onPress: (id: string) => void; focusRef?: (node: unknown) => void }) {
  const { t } = useTranslation();
  return (
    <View>
      <Button kind="outlined" testID={p.testID} label={t('changes.correct')} spoken={p.date ? t('changes.correctLabel', { test: p.test, value: p.value, date: p.date }) : t('changes.correctLabelUndated', { test: p.test, value: p.value })} focusRef={p.focusRef} disabled={!p.online} onPress={() => p.onPress(p.id)} />
      {!p.online ? <Body muted>{t('changes.offline')}</Body> : null}
    </View>
  );
}
