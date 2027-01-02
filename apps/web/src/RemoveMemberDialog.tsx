import { useTranslation } from 'react-i18next';
import { Notice } from './look/Notice.tsx';
import { ModalDialog } from './ModalDialog.tsx';

/** FS-7 remove confirm (STORY-069): the owner is told what goes and what stays, and that it cannot be undone. First focus is Cancel; Cancel comes first. */
export function RemoveMemberDialog(p: { name: string; /** Test id of the member's row in People and roles: focus returns there when the dialog closes. */ returnFocusTo?: string; online?: boolean; status?: 'idle' | 'working' | 'failed'; onCancel: () => void; onConfirm: () => void }) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const status = p.status ?? 'idle';
  const off = !online || status === 'working';
  return (
    <ModalDialog labelledBy="remove-confirm-text" onCancel={p.onCancel} returnFocusTo={p.returnFocusTo}>
      <>
        <p id="remove-confirm-text" data-testid="remove-confirm-text">{t('family.remove.confirm', { name: p.name })}</p>
        {status === 'failed' ? <Notice kind="failed" live="alert" testId="remove-banner">{t('family.nothingChanged')}</Notice> : null}
        {!online ? <p className="note" data-testid="remove-reason">{t('family.needsConnection')}</p> : null}
        <button type="button" className="btn btn-outlined" data-testid="remove-confirm-cancel" autoFocus onClick={p.onCancel}>{t('common.cancel')}</button>
        <button type="button" className="btn btn-outlined btn-danger" data-testid="remove-confirm-yes" aria-disabled={off} onClick={() => { if (!off) p.onConfirm(); }}>{status === 'working' ? t('family.remove.working') : t('family.remove.yes')}</button>
      </>
    </ModalDialog>
  );
}
