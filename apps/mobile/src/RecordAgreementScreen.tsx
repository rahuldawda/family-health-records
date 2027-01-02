import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { space } from '@fhr/ui';
import { BackButton, Banner, Body, Button, CheckRow, Heading, RadioRow, Screen, Sheet, Title, useScale } from './kit.tsx';

export type AgreeMethod = 'oral' | 'signed_form';
export interface RecordAgreementProps {
  name: string;
  capacityTicked?: boolean;
  agreedTicked?: boolean;
  method?: AgreeMethod | null;
  showText?: boolean;
  /** Set when the person left without saving (Cancel, Back, system Back): the sheet says nothing was saved (B1). */
  notSaved?: 'capacity' | 'other' | null;
  status?: 'idle' | 'saving' | 'failed';
  online?: boolean;
  onRead: () => void;
  onCapacity: (on: boolean) => void;
  onAgreed: (on: boolean) => void;
  onMethod: (m: AgreeMethod) => void;
  onSave: () => void;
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
  const { look } = useScale();
  const name = p.name;
  const online = p.online ?? true;
  const saving = p.status === 'saving';
  const reason = !online ? t('family.needsConnection')
    : !(p.capacityTicked && p.agreedTicked) ? t('consent.managed.reason')
      : !p.method ? t('family.agree.reasonMethod') : null;
  const disabled = reason !== null || saving;

  const notSaved = p.notSaved ? (
    <Sheet onClose={p.onOk}>
      <Body testID="agree-notsaved">{p.undo ? t('family.withdraw.undoLeft') : t('family.agree.notSaved', { name })}{!p.undo && p.notSaved === 'capacity' ? <> {t('family.agree.notSavedCapacity', { name })}</> : null}</Body>
      <Button kind="primary" testID="agree-notsaved-ok" label={t('common.ok')} onPress={p.onOk} />
    </Sheet>
  ) : null;

  // Every entry of the shipped text, in file order. One accessible block, so a screen reader and a UI test read the whole text from the node with the id.
  const parts = [
    t('consent.managed.intro', { name }), t('consent.managed.keep', { name }), t('consent.managed.promise', { name }), t('consent.managed.family', { name }),
    t('consent.managed.where', { name }), t('consent.managed.notDevice', { name }), t('consent.managed.withdraw', { name }), t('consent.managed.grievance', { name }),
  ];
  if (p.showText) {
    return (
      <Screen header={<BackButton onPress={p.onCloseText ?? p.onRead} page={t('family.agree.title', { name })} />}>
        <Title testID="agree-read" focus>{t('consent.managed.title', { name })}</Title>
        <View testID="agree-text" accessible accessibilityLabel={parts.join(' ')}>
          {parts.map((x) => <Body key={x}>{x}</Body>)}
        </View>
        {notSaved}
      </Screen>
    );
  }
  return (
    <Screen
      header={<BackButton testID="agree-back" onPress={p.onBack} />}
      footer={(
        <>
          {reason ? <Body testID="agree-reason" muted live>{reason}</Body> : null}
          <Button kind="primary" testID="agree-save" label={saving ? t('family.saving') : t('family.agree.save')} disabled={disabled} onPress={p.onSave} />
        </>
      )}
    >
      <Title testID="agree-title" focus>{t('family.agree.title', { name })}</Title>
      <View style={look ? { marginBottom: space[3] } : null}><Button kind="outlined" between tight={look} testID="agree-read" label={t('consent.managed.title', { name })} onPress={p.onRead} /></View>
      <CheckRow testID="agree-capacity" label={t('consent.managed.capacity', { name })} checked={p.capacityTicked ?? false} onPress={() => p.onCapacity(!p.capacityTicked)} />
      <CheckRow testID="agree-agreed" label={t('consent.managed.agreed', { name })} checked={p.agreedTicked ?? false} onPress={() => p.onAgreed(!p.agreedTicked)} />
      <Heading>{t('family.agree.method', { name })}</Heading>
      <RadioRow testID="agree-method-oral" title={t('family.agree.oral')} checked={p.method === 'oral'} onPress={() => p.onMethod('oral')} />
      <RadioRow testID="agree-method-form" title={t('family.agree.form')} checked={p.method === 'signed_form'} onPress={() => p.onMethod('signed_form')} />
      {p.status === 'failed' ? <Banner testID="agree-banner" error>{t('family.nothingSaved')}</Banner> : null}
      {notSaved}
    </Screen>
  );
}
