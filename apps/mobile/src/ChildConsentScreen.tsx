import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Banner, Body, Button, CheckRow, Screen, Title } from './kit.tsx';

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

/** FS-4 You are adding a child's profile (C10, Android). The title and text are the parental consent text; nothing is saved before "I agree". */
export function ChildConsentScreen(p: ChildConsentProps) {
  const { t } = useTranslation();
  const name = p.childName;
  if (p.notParent) {
    return (
      <Screen footer={<Button kind="primary" testID="child-notparent-ok" label={t('common.ok')} onPress={p.onOk} />}>
        <Body testID="child-notparent">{p.undo ? t('family.withdraw.undoLeft') : t('consent.parental.notParent', { name })}</Body>
      </Screen>
    );
  }
  const online = p.online ?? true;
  const saving = p.status === 'saving';
  const reason = !online ? t('family.needsConnection') : !(p.parentTicked && p.agreeTicked) ? t('consent.parental.reason') : null;
  const disabled = reason !== null || saving;
  // The body, promise, withdraw and grievance of the shipped text, in file order, as one accessible block.
  const parts = [t('consent.parental.body', { name }), t('consent.parental.promise', { name }), t('consent.parental.withdraw', { name }), t('consent.parental.grievance', { name })];
  return (
    <Screen
      footer={(
        <>
          {reason ? <Body testID="child-reason" muted live>{reason}</Body> : null}
          <Button kind="primary" testID="child-agree" label={saving ? t('family.saving') : t('family.child.agree')} disabled={disabled} onPress={p.onAgree} />
          <Button kind="text" testID="child-cancel" label={t('family.child.cancel')} onPress={p.onCancel} />
        </>
      )}
    >
      <Title testID="child-title">{t('consent.parental.title')}</Title>
      {p.undo ? <Body testID="child-undo-invite">{t('family.withdraw.undoInvite', { name })}</Body> : null}
      {p.status === 'failed' ? <Banner testID="child-banner" error>{t('family.nothingSaved')}</Banner> : null}
      <View testID="child-text" accessible accessibilityLabel={parts.join(' ')}>
        {parts.map((x) => <Body key={x}>{x}</Body>)}
      </View>
      <CheckRow testID="child-tick-parent" label={t('consent.parental.tickParent', { name })} checked={p.parentTicked ?? false} onPress={() => p.onTickParent(!p.parentTicked)} />
      <CheckRow testID="child-tick-agree" label={t('consent.parental.tickAgree', { name })} checked={p.agreeTicked ?? false} onPress={() => p.onTickAgree(!p.agreeTicked)} />
    </Screen>
  );
}
