import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { roleMeaningKey, roleNameKey } from '@fhr/ui';
import { RadioRows } from './RadioRows.tsx';

export type ChangeableRole = 'caregiver' | 'member' | 'viewer';
const ROLES: ChangeableRole[] = ['caregiver', 'member', 'viewer'];

/** FS-7 role sheet (a dialog on the web). Choosing a role applies at once: there is no Save button. Owner is never offered. */
export function RoleSheet({ name, current, onPick, onClose, onRemove, online = true }: { name: string; current: ChangeableRole; onPick: (r: ChangeableRole) => void; onClose: () => void; /** Opens the remove confirm (STORY-069); the button is shown only when the owner passes it. */ onRemove?: () => void; online?: boolean }) {
  const { t } = useTranslation();
  const first = useRef<HTMLDivElement>(null);
  useEffect(() => { first.current?.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')?.focus(); }, []);
  return (
    <div className="dialog" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="role-sheet-title" ref={first}>
        <h2 id="role-sheet-title" data-testid="role-sheet-title">{t('family.roles.sheetTitle', { name })}</h2>
        <RadioRows
          arrowsOnlyFocus // a role applies at once: an arrow key must never change anyone's rights
          label={t('family.roles.sheetTitle', { name })}
          rows={ROLES.map((r) => ({ id: r, testId: `role-option-${r}`, checked: r === current, children: <><strong>{t(roleNameKey[r])}</strong><span className="radio-meaning">{t(roleMeaningKey[r])}</span></> }))}
          onPick={(id) => onPick(id as ChangeableRole)}
        />
        {onRemove ? (
          <>
            {!online ? <p className="note" data-testid="role-remove-reason">{t('family.needsConnection')}</p> : null}
            <button type="button" className="btn btn-outlined btn-danger" data-testid="role-remove" aria-disabled={!online} onClick={() => { if (online) onRemove(); }}>{t('family.remove.cta')}</button>
          </>
        ) : null}
        <button type="button" className="btn btn-text" onClick={onClose}>{t('family.roles.close')}</button>
      </div>
    </div>
  );
}
