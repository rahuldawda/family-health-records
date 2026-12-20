import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { roleMeaningKey, roleNameKey } from '@fhr/ui';
import { RadioRows } from './RadioRows.tsx';

export type ChangeableRole = 'caregiver' | 'member' | 'viewer';
const ROLES: ChangeableRole[] = ['caregiver', 'member', 'viewer'];

/** FS-7 role sheet (a dialog on the web). Choosing a role applies at once: there is no Save button. Owner is never offered. */
export function RoleSheet({ name, current, onPick, onClose }: { name: string; current: ChangeableRole; onPick: (r: ChangeableRole) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const first = useRef<HTMLDivElement>(null);
  useEffect(() => { first.current?.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')?.focus(); }, []);
  return (
    <div className="dialog" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="role-sheet-title" ref={first}>
        <h2 id="role-sheet-title" data-testid="role-sheet-title">{t('family.roles.sheetTitle', { name })}</h2>
        <RadioRows
          label={t('family.roles.sheetTitle', { name })}
          rows={ROLES.map((r) => ({ id: r, testId: `role-option-${r}`, checked: r === current, children: <><strong>{t(roleNameKey[r])}</strong><span className="radio-meaning">{t(roleMeaningKey[r])}</span></> }))}
          onPick={(id) => onPick(id as ChangeableRole)}
        />
        <button type="button" className="btn btn-text" onClick={onClose}>{t('family.roles.close')}</button>
      </div>
    </div>
  );
}
