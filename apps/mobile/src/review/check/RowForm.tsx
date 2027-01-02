import { useMemo, useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { asksSample, checkForm, formTitle, paperForm, type FieldIssues, type PaperForm, type ReviewValue, type RowForm as Form } from '@fhr/core';
import { FullScreen } from '../../FullScreen.tsx';
import { BackButton, Body, Button, Screen, Title } from '../../kit.tsx';
import { space } from '@fhr/ui';
import { useSide } from '../../look.ts';
import { useUnsavedWork } from '../../unsaved-work.ts';
import type { Pictures } from '../pictures.ts';
import type { CheckLayout } from './layout.ts';
import { PaperFields } from './PaperFields.tsx';
import { StripPicture } from './StripPicture.tsx';
import { useStrips } from './useStrips.ts';
import { formTitleWords } from './words.ts';

/** "Fix" and "Choose test" (STORY-127 AC6): the row of the paper and the one form, filled in from the paper. "Done" goes back to the same row, ticked; nothing is saved yet. */
export function RowForm(p: { value: ReviewValue; made: Form | undefined; pictures: Pictures; documentId: string; /** Every value of the report. */ all: readonly ReviewValue[]; layout: CheckLayout; footer: ReactNode; personName: string; /** The page at this row; what is typed stays. */ onPage: (id: string) => void; onDone: (form: Form) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  useUnsavedWork(true); // open means something may be typed
  const [form, setForm] = useState<PaperForm>(() => paperForm(p.value, p.made));
  const [issues, setIssues] = useState<FieldIssues>({});
  const rows = useMemo(() => [p.value], [p.value]);
  const { strips, retry } = useStrips(p.pictures, p.documentId, rows, p.all);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const side = useSide();
  const missing = formTitle(p.value);
  const title = formTitleWords(t, missing);
  const done = () => { const c = checkForm(p.value, form); if (c.ok) p.onDone(c.form); else setIssues(c.issues); };
  return (
    <FullScreen onBack={p.onCancel}>
      <Screen
        header={<BackButton testID="row-form-back" onPress={p.onCancel} page={t('reports.report.checkValues')} />}
        footer={<Button kind="primary" testID="row-form-done" label={t('review.done.close')} onPress={done} />}
      >
        <Title testID="row-form-title" focus>{title}</Title>
        <View style={{ marginTop: space[3] }}><StripPicture id={p.value.id} state={strips.get(p.value.id)} alt={t('review.crop.alt', { text: p.value.rawText })} width={width - insets.left - insets.right - 2 * side} layout={p.layout} onOpen={p.onPage} onRetry={retry} /></View>
        <PaperFields id="row-form" title={title} form={form} issues={issues} personName={p.personName} askSample={asksSample(p.value, form)} set={(x) => { setForm((f) => ({ ...f, ...x })); setIssues({}); }} />
        {missing === 'nothing' ? null : <View style={{ marginTop: space[3] }}><Body testID="row-form-filled" muted>{t('checkAll.form.filled')}</Body></View>}
        <View style={{ alignItems: 'flex-start' }}><Button kind="text" flush testID="row-form-not-result" label={t('review.notResult')} onPress={() => p.onDone({ kind: 'notResult' })} /></View>
        {p.footer}
      </Screen>
    </FullScreen>
  );
}
