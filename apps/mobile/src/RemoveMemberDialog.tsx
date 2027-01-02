import { useTranslation } from 'react-i18next';
import { Banner, Body, Button, Sheet, useScale } from './kit.tsx';

/** FS-7 remove confirm (STORY-069): the owner is told what goes and what stays, and that it cannot be undone. Cancel comes first. */
export function RemoveMemberDialog(p: { name: string; online?: boolean; status?: 'idle' | 'working' | 'failed'; onCancel: () => void; onConfirm: () => void }) {
  const { t } = useTranslation();
  const { look } = useScale();
  const online = p.online ?? true;
  const status = p.status ?? 'idle';
  return (
    <Sheet onClose={p.onCancel}>
      <Body testID="remove-confirm-text">{t('family.remove.confirm', { name: p.name })}</Body>
      {status === 'failed' ? <Banner testID="remove-banner" error>{t('family.nothingChanged')}</Banner> : null}
      {!online ? <Body testID="remove-reason" muted live>{t('family.needsConnection')}</Body> : null}
      <Button kind={look ? 'primary' : 'outlined'} testID="remove-confirm-cancel" label={t('common.cancel')} onPress={p.onCancel} />
      <Button kind={look ? 'text' : 'outlined'} danger testID="remove-confirm-yes" label={status === 'working' ? t('family.remove.working') : t('family.remove.yes')} disabled={!online || status === 'working'} onPress={p.onConfirm} />
    </Sheet>
  );
}
