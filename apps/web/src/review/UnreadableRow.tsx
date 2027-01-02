import { InfoSign } from '../look/InfoSign.tsx';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { asksSample, checkForm, formTitle, paperForm, type FieldIssues, type FormTitle, type PaperForm, type ReviewState, type ReviewStore, type ReviewValue } from '@fhr/core';
import { dropFormDraft, useFormDraft } from '../form-drafts.ts';
import { ValueFrame } from './Frame.tsx';
import { SaveNotices, Snack } from './Notices.tsx';
import { PaperFields } from './PaperFields.tsx';
import { MoreMenu } from './parts.tsx';
import type { Pictures } from './pictures.ts';

type TFunction = ReturnType<typeof useTranslation>['t'];
/** What is missing on the row is the title of its form. */
export const formTitleWords = (t: TFunction, k: FormTitle): string => (k === 'test' ? t('checkAll.form.test') : k === 'number' ? t('checkAll.form.number') : k === 'nothing' ? t('checkAll.form.nothing') : t('checkAll.form.fix'));

/**
 * VR-4, a row that cannot be agreed with as it stands: its test is not in the list, or no number was read. The form is filled in from the paper, keeps the printed name unless a listed test is chosen, and is saved as checked
 * (STORY-127). Same states as VR-2; "Not a test result" is in More.
 */
export function UnreadableRow(p: {
  state: ReviewState; store: ReviewStore; pictures: Pictures; value: ReviewValue; docDate: string | null; personName: string | null; forName: string;
  canAnswer: boolean; online: boolean; wide: boolean; calm: boolean; footer: ReactNode; onBack: () => void;
}) {
  const { t } = useTranslation();
  // kept while another page is open, until it is saved or is no test result (form-drafts.ts)
  const draft = `unreadable:${p.value.id}`;
  const [form, set] = useFormDraft<PaperForm>(draft, () => paperForm(p.value));
  const [issues, setIssues] = useState<FieldIssues>({});
  const refused = p.state.problem === 'refused';
  const may = p.canAnswer && !refused;
  const blocked = !p.online || p.state.saving;
  const title = formTitleWords(t, formTitle(p.value));
  const save = () => {
    const c = checkForm(p.value, form);
    if (!c.ok) { setIssues(c.issues); return; }
    setIssues({});
    void Promise.resolve(p.store.saveForm(c.form)).then((ok) => { if (ok) dropFormDraft(draft); });
  };
  // the server took none of it: the number is what it looks at
  const shown = p.state.problem === 'field' && Object.keys(issues).length === 0 ? { value: 'number' as const } : issues;
  return (
    <ValueFrame {...p} titleKey="unreadable" title={t('checkAll.form.fix')} heading={title} backId="review-check-back" titleId="unreadable-title">
      {may && formTitle(p.value) !== 'nothing' ? <p className="note" data-testid="unreadable-line">{t('checkAll.form.filled')}</p> : null}
      <Snack state={p.state} store={p.store} reserve />
      {may ? (
        <>
          <PaperFields id="unreadable" title={title} form={form} issues={shown} personName={p.forName} askSample={asksSample(p.value, form)} set={(x) => { set(x); setIssues({}); if (p.state.problem === 'field') p.store.clearProblem(); }} />
          <button type="button" className="btn btn-primary" data-testid="unreadable-save" aria-disabled={blocked || undefined} onClick={() => { if (!blocked) save(); }}>{t('review.unread.save')}</button>
        </>
      ) : <div className="review-readonly-row"><InfoSign /><p className="note review-readonly" data-testid="review-readonly">{t('review.onlyThese', { name: p.forName })}</p></div>}
      {/* straight under "Save", before "Skip" and "More" (design section 159) */}
      <SaveNotices state={p.state} store={p.store} online={p.online || !may} />
      {may ? (
        <div className="review-actions">
          <button type="button" className="btn btn-outlined" data-testid="unreadable-skip" onClick={() => p.store.skip()}>{t('review.unread.skip')}</button>
          <MoreMenu buttonId="unreadable-more" disabled={blocked} onNotResult={() => { dropFormDraft(draft); p.store.answer('notResult'); }} />
        </div>
      ) : null}
    </ValueFrame>
  );
}
