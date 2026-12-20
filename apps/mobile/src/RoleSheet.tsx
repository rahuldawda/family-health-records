import { useTranslation } from 'react-i18next';
import { roleMeaningKey, roleNameKey } from '@fhr/ui';
import { Button, Heading, RadioRow, Sheet } from './kit.tsx';

export type ChangeableRole = 'caregiver' | 'member' | 'viewer';
const ROLES: ChangeableRole[] = ['caregiver', 'member', 'viewer'];

/** FS-7 role sheet. Choosing a role applies at once: there is no Save button. Owner is never offered. */
export function RoleSheet({ name, current, onPick, onClose }: { name: string; current: ChangeableRole; onPick: (r: ChangeableRole) => void; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet onClose={onClose}>
      <Heading testID="role-sheet-title">{t('family.roles.sheetTitle', { name })}</Heading>
      {ROLES.map((r) => <RadioRow key={r} testID={`role-option-${r}`} title={t(roleNameKey[r])} meaning={t(roleMeaningKey[r])} checked={r === current} onPress={() => onPick(r)} />)}
      <Button kind="text" label={t('family.roles.close')} onPress={onClose} />
    </Sheet>
  );
}
