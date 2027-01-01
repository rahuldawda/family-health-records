import { useTranslation } from 'react-i18next';
import { roleNameKey, type RoleWord } from '@fhr/ui';
import { PageTitle } from './Heading.tsx';
import { useMissing } from './missing.tsx';
import { RadioRows } from './RadioRows.tsx';

export interface TransferCandidate { id: string; name: string; role: RoleWord }
export interface TransferOwnershipProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  /** Opened alone from the consent screens (STORY-110 AC15): the page has no frame, so it draws its own Back. */
  alone?: boolean;
  candidates: TransferCandidate[];
  selectedId?: string | null;
  confirming?: boolean;
  status?: 'idle' | 'working' | 'failed';
  online?: boolean;
  onSelect: (id: string) => void;
  onTransfer: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  /** After a transfer: the name of the new owner, for the banner "<Name> is now the owner" (`transfer-done`). */
  doneName?: string | null;
  /** Opens Invite someone (the empty state's link). */
  onInvite?: () => void;
}

/** FS-10 Transfer ownership (owner). One explicit confirm that names the new owner. */
export function TransferOwnershipScreen(p: TransferOwnershipProps) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const status = p.status ?? 'idle';
  const chosen = p.candidates.find((c) => c.id === p.selectedId) ?? null;
  const reason = online ? null : t('family.needsConnection');
  const firstRow = `[data-testid="transfer-option-${p.candidates[0]?.id ?? ''}"]`;
  const missing = useMissing(chosen ? null : { field: firstRow, words: t('family.transfer.reasonChoose') }, 'transfer-reason');
  const working = status === 'working';
  const disabled = reason !== null || working;

  if (p.candidates.length === 0) {
    return (
      <main className="page">
        {p.onBack ? <button type="button" className="btn btn-text btn-back" onClick={p.onBack}>{t('common.back')}</button> : null}
      <PageTitle>{t('family.transfer.title')}</PageTitle>
        <p data-testid="transfer-empty">{t('family.transfer.empty')}</p>
        {p.alone ? null : <button type="button" className="row-link" data-testid="transfer-invite-link" onClick={p.onInvite}>{t('family.list.invite')}</button>}
      </main>
    );
  }
  return (
    <main className="page">
      {p.alone && p.onBack ? <button type="button" className="btn btn-text btn-back" onClick={p.onBack}>{t('common.back')}</button> : null}
      <PageTitle>{t('family.transfer.title')}</PageTitle>
      <RadioRows
        label={t('family.transfer.title')}
        rows={p.candidates.map((c) => ({ id: c.id, testId: `transfer-option-${c.id}`, checked: c.id === p.selectedId, children: <><strong>{c.name}</strong><span className="radio-meaning">{t(roleNameKey[c.role])}</span></> }))}
        onPick={p.onSelect}
      />
      {missing.at(firstRow)}
      {chosen ? <p data-testid="transfer-body">{t('family.transfer.body', { name: chosen.name })}</p> : null}
      {p.doneName ? <p className="banner" role="status" data-testid="transfer-done">{t('family.transfer.done', { name: p.doneName })}</p> : null}
      {status === 'failed' ? <p className="banner banner-error" role="alert" data-testid="transfer-banner">{t('family.nothingChanged')}</p> : null}
      {reason ? <p id="transfer-reason-text" className="note" data-testid="transfer-reason">{reason}</p> : null}
      <button type="button" className="btn btn-primary" data-testid="transfer-cta" aria-disabled={disabled} aria-describedby={reason ? 'transfer-reason-text' : undefined} onClick={() => { if (!disabled && !missing.ask()) p.onTransfer(); }}>
        {working ? t('family.transfer.working') : t('family.transfer.cta')}
      </button>
      {p.confirming && chosen ? (
        <div className="dialog">
          <div className="dialog-card" role="alertdialog" aria-modal="true" aria-labelledby="transfer-confirm-text" onKeyDown={(e) => { if (e.key === 'Escape') p.onCancel(); }}>
            <p id="transfer-confirm-text" data-testid="transfer-confirm-text">{t('family.transfer.confirm', { name: chosen.name })}</p>
            <button type="button" className="btn btn-outlined" data-testid="transfer-confirm-cancel" autoFocus onClick={p.onCancel}>{t('common.cancel')}</button>
            <button type="button" className="btn btn-primary" data-testid="transfer-confirm-yes" aria-disabled={working} onClick={() => { if (!working) p.onConfirm(); }}>{t('family.transfer.confirmYes')}</button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
