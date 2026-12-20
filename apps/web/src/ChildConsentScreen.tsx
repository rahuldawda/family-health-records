import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';

export interface ChildConsentProps {
  childName: string;
  parentTicked?: boolean;
  agreeTicked?: boolean;
  /** The person pressed Cancel: they are not the parent, so the page says who to ask. */
  notParent?: boolean;
  status?: 'idle' | 'saving' | 'failed';
  online?: boolean;
  onTickParent: (on: boolean) => void;
  onTickAgree: (on: boolean) => void;
  onAgree: () => void;
  onCancel: () => void;
  onOk: () => void;
  /** Recording the agreement again to undo a withdrawal (STORY-101 AC10): Cancel says "Nothing was changed. The withdrawal stands." */
  undo?: boolean;
}

/** FS-4 You are adding a child's profile (C10). The title and text are the parental consent text, in file order; nothing is saved before "I agree". */
export function ChildConsentScreen(p: ChildConsentProps) {
  const { t } = useTranslation();
  const name = p.childName;
  if (p.notParent) {
    return (
      <main className="page">
        <p data-testid="child-notparent" role="alert">{p.undo ? t('family.withdraw.undoLeft') : t('consent.parental.notParent', { name })}</p>
        <button type="button" className="btn btn-primary" data-testid="child-notparent-ok" onClick={p.onOk}>{t('common.ok')}</button>
      </main>
    );
  }
  const online = p.online ?? true;
  const saving = p.status === 'saving';
  const reason = !online ? t('family.needsConnection') : !(p.parentTicked && p.agreeTicked) ? t('consent.parental.reason') : null;
  const disabled = reason !== null || saving;
  return (
    <main className="page">
      <PageTitle testId="child-title">{t('consent.parental.title')}</PageTitle>
      {p.undo ? <p className="note" data-testid="child-undo-invite">{t('family.withdraw.undoInvite', { name })}</p> : null}
      <div data-testid="child-text">
        <p>{t('consent.parental.body', { name })}</p><p>{t('consent.parental.promise', { name })}</p>
        <p>{t('consent.parental.withdraw', { name })}</p><p>{t('consent.parental.grievance', { name })}</p>
      </div>
      <label className="check-row" data-testid="child-tick-parent">
        <input type="checkbox" checked={p.parentTicked ?? false} onChange={(e) => p.onTickParent(e.target.checked)} />
        <span>{t('consent.parental.tickParent', { name })}</span>
      </label>
      <label className="check-row" data-testid="child-tick-agree">
        <input type="checkbox" checked={p.agreeTicked ?? false} onChange={(e) => p.onTickAgree(e.target.checked)} />
        <span>{t('consent.parental.tickAgree', { name })}</span>
      </label>
      {p.status === 'failed' ? <p className="banner banner-error" role="alert" data-testid="child-banner">{t('family.nothingSaved')}</p> : null}
      {reason ? <p id="child-reason-text" className="note" data-testid="child-reason">{reason}</p> : null}
      <button type="button" className="btn btn-primary" data-testid="child-agree" aria-disabled={disabled} aria-describedby={reason ? 'child-reason-text' : undefined} onClick={() => { if (!disabled) p.onAgree(); }}>
        {saving ? t('family.saving') : t('family.child.agree')}
      </button>
      <button type="button" className="btn btn-text" data-testid="child-cancel" onClick={p.onCancel}>{t('family.child.cancel')}</button>
    </main>
  );
}
