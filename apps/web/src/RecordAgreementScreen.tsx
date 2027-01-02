import { useTranslation } from 'react-i18next';
import { SectionHeading } from './look/SectionHeading.tsx';
import { Notice } from './look/Notice.tsx';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';
import { RadioRows } from './RadioRows.tsx';

export type AgreeMethod = 'oral' | 'signed_form';
export interface RecordAgreementProps {
  name: string;
  capacityTicked?: boolean;
  agreedTicked?: boolean;
  method?: AgreeMethod | null;
  showText?: boolean;
  /** Set when the person left without saving: the dialog says nothing was saved (B1). */
  notSaved?: 'capacity' | 'other' | null;
  status?: 'idle' | 'saving' | 'failed';
  online?: boolean;
  onRead: () => void;
  onCapacity: (on: boolean) => void;
  onAgreed: (on: boolean) => void;
  onMethod: (m: AgreeMethod) => void;
  onSave: () => void;
  /** Leaving without saving (Cancel, Back or closing). */
  onBack: () => void;
  onOk: () => void;
  /** Closes the reading view and returns to the form. */
  onCloseText?: () => void;
  /** Recording the agreement again to undo a withdrawal (STORY-101 AC10): leaving says "Nothing was changed. The withdrawal stands." */
  undo?: boolean;
}

/** FS-6 Record agreement (managed adult). The profile and the agreement are saved together, only with both boxes ticked and a method chosen. */
export function RecordAgreementScreen(p: RecordAgreementProps) {
  const { t } = useTranslation();
  const name = p.name;
  const online = p.online ?? true;
  const saving = p.status === 'saving';
  const reason = !online ? t('family.needsConnection')
    : !(p.capacityTicked && p.agreedTicked) ? t('consent.managed.reason')
      : !p.method ? t('family.agree.reasonMethod') : null;
  const disabled = reason !== null || saving;

  const notSaved = p.notSaved ? (
    <div className="dialog">
      <div className="dialog-card" role="alertdialog" aria-modal="true" aria-labelledby="agree-notsaved">
        <p id="agree-notsaved" data-testid="agree-notsaved">
          {p.undo ? t('family.withdraw.undoLeft') : t('family.agree.notSaved', { name })}{!p.undo && p.notSaved === 'capacity' ? <> {t('family.agree.notSavedCapacity', { name })}</> : null}
        </p>
        <button type="button" className="btn btn-primary" data-testid="agree-notsaved-ok" autoFocus onClick={p.onOk}>{t('common.ok')}</button>
      </div>
    </div>
  ) : null;

  if (p.showText) {
    return (
      <main className="page">
        <PageHead><PageTitle testId="agree-read" docTitle={t('family.list.title')}>{t('consent.managed.title', { name })}</PageTitle></PageHead>
        <div data-testid="agree-text">
          <p>{t('consent.managed.intro', { name })}</p><p>{t('consent.managed.keep', { name })}</p><p>{t('consent.managed.promise', { name })}</p>
          <p>{t('consent.managed.family', { name })}</p><p>{t('consent.managed.where', { name })}</p><p>{t('consent.managed.notDevice', { name })}</p>
          <p>{t('consent.managed.withdraw', { name })}</p><p>{t('consent.managed.grievance', { name })}</p>
        </div>
        <button type="button" className="row-link" onClick={p.onCloseText ?? p.onRead}>{t('family.agree.backToText', { name })}</button>
        {notSaved}
      </main>
    );
  }
  return (
    <main className="page">
      <PageHead><PageTitle testId="agree-title" docTitle={t('family.list.title')}>{t('family.agree.title', { name })}</PageTitle></PageHead>
      <button type="button" className="btn btn-outlined" data-testid="agree-read" onClick={p.onRead}>{t('consent.managed.title', { name })}</button>
      <label className="check-row" data-testid="agree-capacity">
        <input type="checkbox" checked={p.capacityTicked ?? false} onChange={(e) => p.onCapacity(e.target.checked)} />
        <span>{t('consent.managed.capacity', { name })}</span>
      </label>
      <label className="check-row" data-testid="agree-agreed">
        <input type="checkbox" checked={p.agreedTicked ?? false} onChange={(e) => p.onAgreed(e.target.checked)} />
        <span>{t('consent.managed.agreed', { name })}</span>
      </label>
      <SectionHeading id="agree-method-label">{t('family.agree.method', { name })}</SectionHeading>
      <RadioRows
        label={t('family.agree.method', { name })}
        rows={[
          { id: 'oral', testId: 'agree-method-oral', checked: p.method === 'oral', children: t('family.agree.oral') },
          { id: 'signed_form', testId: 'agree-method-form', checked: p.method === 'signed_form', children: t('family.agree.form') },
        ]}
        onPick={(id) => p.onMethod(id as AgreeMethod)}
      />
      {p.status === 'failed' ? <Notice kind="failed" live="alert" testId="agree-banner">{t('family.nothingSaved')}</Notice> : null}
      {reason ? <p id="agree-reason-text" className="note" data-testid="agree-reason">{reason}</p> : null}
      <button type="button" className="btn btn-primary" data-testid="agree-save" aria-disabled={disabled} aria-describedby={reason ? 'agree-reason-text' : undefined} onClick={() => { if (!disabled) p.onSave(); }}>
        {saving ? t('family.saving') : t('family.agree.save')}
      </button>
      <button type="button" className="btn btn-text" data-testid="agree-back" onClick={p.onBack}>{t('common.back')}</button>
      {notSaved}
    </main>
  );
}
