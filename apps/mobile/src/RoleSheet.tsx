import { useTranslation } from 'react-i18next';
import { roleMeaningKey, roleNameKey } from '@fhr/ui';
import { Body, Button, Heading, RadioRow, Sheet, useScale } from './kit.tsx';

export type ChangeableRole = 'caregiver' | 'member' | 'viewer';
const ROLES: ChangeableRole[] = ['caregiver', 'member', 'viewer'];

/** FS-7 role sheet. Choosing a role applies at once: there is no Save button. Owner is never offered. */
export function RoleSheet({ name, current, onPick, onClose, onRemove, online = true }: { name: string; current: ChangeableRole; onPick: (r: ChangeableRole) => void; onClose: () => void; /** Opens the remove confirm (STORY-069); the button is shown only when the owner passes it. */ onRemove?: () => void; online?: boolean }) {
  const { t } = useTranslation();
  const { look } = useScale();
  return (
    <Sheet onClose={onClose}>
      <Heading testID="role-sheet-title">{t('family.roles.sheetTitle', { name })}</Heading>
      {ROLES.map((r) => <RadioRow key={r} testID={`role-option-${r}`} title={t(roleNameKey[r])} meaning={t(roleMeaningKey[r])} checked={r === current} onPress={() => onPick(r)} />)}
      {onRemove ? (
        <>
          {!online ? <Body testID="role-remove-reason" muted live>{t('family.needsConnection')}</Body> : null}
          <Button kind={look ? 'text' : 'outlined'} danger testID="role-remove" label={t('family.remove.cta')} disabled={!online} onPress={onRemove} />
        </>
      ) : null}
      <Button kind="text" label={t('family.roles.close')} onPress={onClose} />
    </Sheet>
  );
}
