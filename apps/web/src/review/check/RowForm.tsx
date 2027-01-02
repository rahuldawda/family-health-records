import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { asksSample, boxFromStored, checkForm, formTitle, paperForm, type FieldIssues, type PaperForm, type ReviewValue, type RowForm as Form } from '@fhr/core';
import { PageTitle } from '../../Heading.tsx';
import { PageHead } from '../../look/PageTop.tsx';
import { PaperFields } from '../PaperFields.tsx';
import type { Pictures } from '../pictures.ts';
import { formTitleWords } from '../UnreadableRow.tsx';
import { PagePicture } from './PagePicture.tsx';

export const boxOf = (v: ReviewValue): { x: number; y: number; w: number; h: number } | null => { const b = boxFromStored(v.bbox); return b ? { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] } : null; };
/** A screen that stands in the place of the list, with its own Back. */
export function Step(p: { id: string; heading: ReactNode; back: string; onBack: () => void; line?: string; picture?: ReactNode; children?: ReactNode }) {
  return (
    <div className="check-step" data-testid={p.id}>
      <PageHead onBack={p.onBack} backTestId={`${p.id}-back`} backWords={p.back}>{p.heading}</PageHead>
      {p.line ? <p className="check-intro" data-testid={`${p.id}-line`}>{p.line}</p> : null}
      <div className={p.picture && p.children ? 'check-sides' : undefined}>{p.picture}{p.children ? <div className="check-side">{p.children}</div> : null}</div>
    </div>
  );
}

/** "Fix" and "Choose test" (design section 5): the page with the row framed, and the one form. "Done" goes back to the same row, ticked; nothing is saved yet. */
export function RowForm(p: { value: ReviewValue; made: Form | undefined; pictures: Pictures; documentId: string; pages: number | null; personName: string; onDone: (form: Form) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const [form, setForm] = useState<PaperForm>(() => paperForm(p.value, p.made));
  const [issues, setIssues] = useState<FieldIssues>({});
  const title = formTitleWords(t, formTitle(p.value));
  const done = () => { const c = checkForm(p.value, form); if (c.ok) p.onDone(c.form); else setIssues(c.issues); };
  const picture = p.value.pageNo === null ? null : <PagePicture id="row-page" pictures={p.pictures} documentId={p.documentId} pageNo={p.value.pageNo} pages={p.pages} alt={t('review.page.altUndated', { n: p.value.pageNo })} row={boxOf(p.value)} />;
  return (
    <Step id="row-form" heading={<PageTitle testId="row-form-title" docTitle={t('checkAll.form.fix')}>{title}</PageTitle>} back={t('checkAll.backToList')} onBack={p.onCancel} picture={picture}>
      <PaperFields id="row-form" title={title} form={form} issues={issues} personName={p.personName} askSample={asksSample(p.value, form)} set={(x) => { setForm((f) => ({ ...f, ...x })); setIssues({}); }} />
      {formTitle(p.value) === 'nothing' ? null : <p className="note" data-testid="row-form-filled">{t('checkAll.form.filled')}</p>}
      <div className="check-form-buttons">
        <button type="button" className="btn btn-primary" data-testid="row-form-done" onClick={done}>{t('review.done.close')}</button>
        <button type="button" className="btn btn-outlined" data-testid="row-form-cancel" onClick={p.onCancel}>{t('common.cancel')}</button>
      </div>
      <button type="button" className="btn btn-text check-not-result" data-testid="row-form-not-result" onClick={() => p.onDone({ kind: 'notResult' })}>{t('review.notResult')}</button>
    </Step>
  );
}
