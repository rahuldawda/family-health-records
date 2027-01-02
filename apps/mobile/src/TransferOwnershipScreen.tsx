import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { roleNameKey, space, type RoleWord } from '@fhr/ui';
import { Banner, Body, Button, RadioRow, Screen, Sheet, Title, BackButton, useScale } from './kit.tsx';
import { useMissing } from './missing.ts';

export interface TransferCandidate { id: string; name: string; role: RoleWord }
export interface TransferOwnershipProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  /** Opened alone from the consent screens (STORY-110 AC15): nothing else is reachable from it. */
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
  const { look } = useScale();
  const online = p.online ?? true;
  const status = p.status ?? 'idle';
  const chosen = p.candidates.find((c) => c.id === p.selectedId) ?? null;
  const missing = useMissing(chosen ? null : { field: 'person', words: t('family.transfer.reasonChoose') });
  const reason = online ? missing.words : t('family.needsConnection');
  const working = status === 'working';
  const disabled = !online || working;

  if (p.candidates.length === 0) {
    return (
      <Screen header={p.onBack ? <BackButton onPress={p.onBack} page={p.alone ? undefined : t('family.list.title')} /> : undefined}>
        <Title focus>{t('family.transfer.title')}</Title>
        <Body testID="transfer-empty">{t('family.transfer.empty')}</Body>
        {p.alone ? null : <Button kind="text" testID="transfer-invite-link" label={t('family.list.invite')} onPress={() => p.onInvite?.()} />}
      </Screen>
    );
  }
  return (
    <Screen
      header={p.onBack ? <BackButton onPress={p.onBack} page={p.alone ? undefined : t('family.list.title')} /> : undefined}
      footer={(
        <>
          {reason ? <Body testID="transfer-reason" muted live>{reason}</Body> : null}
          <Button kind="primary" testID="transfer-cta" label={working ? t('family.transfer.working') : t('family.transfer.cta')} disabled={disabled} onPress={() => { if (!missing.ask()) p.onTransfer(); }} />
        </>
      )}
    >
      <Title focus>{t('family.transfer.title')}</Title>
      {p.candidates.map((c, i) => <RadioRow key={c.id} testID={`transfer-option-${c.id}`} title={c.name} meaning={t(roleNameKey[c.role])} checked={c.id === p.selectedId} onPress={() => p.onSelect(c.id)} focusKey={i === 0 ? missing.key('person') : 0} />)}
      {chosen ? <View style={look ? { marginTop: space[3] } : null}><Body testID="transfer-body">{t('family.transfer.body', { name: chosen.name })}</Body></View> : null}
      {p.doneName ? <Banner testID="transfer-done">{t('family.transfer.done', { name: p.doneName })}</Banner> : null}
      {status === 'failed' ? <Banner testID="transfer-banner" error>{t('family.nothingChanged')}</Banner> : null}
      {p.confirming && chosen ? (
        <Sheet onClose={p.onCancel}>
          <Body testID="transfer-confirm-text">{t('family.transfer.confirm', { name: chosen.name })}</Body>
          <Button kind="outlined" testID="transfer-confirm-cancel" label={t('common.cancel')} onPress={p.onCancel} />
          <Button kind="primary" testID="transfer-confirm-yes" label={t('family.transfer.confirmYes')} disabled={working} onPress={p.onConfirm} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
