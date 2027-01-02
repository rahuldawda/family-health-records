import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { asksSample, checkForm, formTitle, paperForm, type FieldIssues, type PaperForm, type ReviewValue, type RowForm as Form } from '@fhr/core';
import { FullScreen } from '../../FullScreen.tsx';
import { BackButton, Body, Button, Screen, Title } from '../../kit.tsx';
import { useUnsavedWork } from '../../unsaved-work.ts';
import { CropPicture, useCrop } from '../parts.tsx';
import type { Pictures } from '../pictures.ts';
import { PaperFields } from './PaperFields.tsx';
import { formTitleWords } from './words.ts';

/** "Fix" and "Choose test" (STORY-127 AC6): the row of the paper and the one form, filled in from the paper. "Done" goes back to the same row, ticked; nothing is saved yet. */
export function RowForm(p: { value: ReviewValue; made: Form | undefined; pictures: Pictures; personName: string; onDone: (form: Form) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  useUnsavedWork(true); // open means something may be typed
  const [form, setForm] = useState<PaperForm>(() => paperForm(p.value, p.made));
  const [issues, setIssues] = useState<FieldIssues>({});
  const [retry, setRetry] = useState(0);
  const crop = useCrop(p.pictures, p.value, retry);
  const missing = formTitle(p.value);
  const title = formTitleWords(t, missing);
  const done = () => { const c = checkForm(p.value, form); if (c.ok) p.onDone(c.form); else setIssues(c.issues); };
  return (
    <FullScreen onBack={p.onCancel}>
      <Screen
        header={<BackButton testID="row-form-back" onPress={p.onCancel} page={t('reports.report.checkValues')} />}
        footer={<><Button kind="primary" testID="row-form-done" label={t('review.done.close')} onPress={done} /><Button kind="text" testID="row-form-cancel" label={t('common.cancel')} onPress={p.onCancel} /></>}
      >
        <Title testID="row-form-title" focus>{title}</Title>
        <CropPicture state={crop} alt={t('review.crop.alt', { text: p.value.rawText })} onRetry={() => setRetry((n) => n + 1)} />
        <PaperFields id="row-form" title={title} form={form} issues={issues} personName={p.personName} askSample={asksSample(p.value, form)} set={(x) => { setForm((f) => ({ ...f, ...x })); setIssues({}); }} />
        {missing === 'nothing' ? null : <Body testID="row-form-filled" muted>{t('checkAll.form.filled')}</Body>}
        <Button kind="text" flush testID="row-form-not-result" label={t('review.notResult')} onPress={() => p.onDone({ kind: 'notResult' })} />
      </Screen>
    </FullScreen>
  );
}
