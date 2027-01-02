import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { asksSample, checkForm, formTitle, paperForm, type FieldIssues, type PaperForm, type ReviewState, type ReviewStore, type ReviewValue } from '@fhr/core';
import { Body, Button } from '../kit.tsx';
import { PaperFields } from './check/PaperFields.tsx';
import { formTitleWords } from './check/words.ts';
import { ValueFrame } from './Frame.tsx';
import { SaveNotices } from './Notices.tsx';
import { MoreMenu } from './parts.tsx';
import type { Pictures } from './pictures.ts';
import { useUnsavedWork } from '../unsaved-work.ts';

/** VR-4, a row that cannot be agreed with as it stands: its test is not in the list, or no number was read. The form is filled in from the paper, keeps the printed name unless a test of the list is chosen, and is saved
 * as checked (STORY-127, STORY-134). "Not a test result" is in More. */
export function UnreadableRow(p: {
  state: ReviewState; store: ReviewStore; pictures: Pictures; value: ReviewValue; docDate: string | null; personName: string | null; forName: string;
  canAnswer: boolean; online: boolean; footer: ReactNode; onBack: () => void;
}) {
  const { t } = useTranslation();
  const [start] = useState<PaperForm>(() => paperForm(p.value));
  const [form, setForm] = useState<PaperForm>(start);
  const [issues, setIssues] = useState<FieldIssues>({});
  useUnsavedWork((Object.keys(start) as (keyof PaperForm)[]).some((k) => start[k] !== form[k]));
  const may = p.canAnswer && p.state.problem !== 'refused';
  const blocked = !p.online || p.state.saving;
  const missing = formTitle(p.value);
  const title = formTitleWords(t, missing);
  const save = () => {
    const c = checkForm(p.value, form);
    if (!c.ok) { setIssues(c.issues); return; }
    setIssues({});
    void p.store.saveForm(c.form);
  };
  // the server took none of it: the number is what it looks at
  const shown: FieldIssues = p.state.problem === 'field' && Object.keys(issues).length === 0 ? { value: 'number' } : issues;
  // the notices stand straight under "Save", before "Skip" and "More" (design section 159)
  const bar = (
    <View>
      {may ? <Button kind="primary" testID="unreadable-save" label={t('review.unread.save')} disabled={blocked} onPress={() => { if (!blocked) save(); }} /> : null}
      <SaveNotices state={p.state} store={p.store} online={p.online || !may} below />
      {may ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Button kind="text" testID="unreadable-skip" label={t('review.unread.skip')} onPress={() => p.store.skip()} />
          <MoreMenu buttonId="unreadable-more" disabled={blocked} onNotResult={() => p.store.answer('notResult')} />
        </View>
      ) : null}
    </View>
  );
  return (
    <ValueFrame state={p.state} store={p.store} pictures={p.pictures} value={p.value} docDate={p.docDate} personName={p.personName} title={title} titleId="unreadable-title" onBack={p.onBack} footer={p.footer} bar={bar}>
      {may && missing !== 'nothing' ? <Body testID="unreadable-line" muted>{t('checkAll.form.filled')}</Body> : null}
      {may ? (
        <PaperFields
          id="unreadable" title={title} form={form} issues={shown} personName={p.forName} askSample={asksSample(p.value, form)}
          set={(x) => { setForm((f) => ({ ...f, ...x })); setIssues({}); if (p.state.problem === 'field') p.store.clearProblem(); }}
        />
      ) : <Body testID="review-readonly" muted>{t('review.onlyThese', { name: p.forName })}</Body>}
    </ValueFrame>
  );
}
