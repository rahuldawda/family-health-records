import { useTranslation } from 'react-i18next';
import { CONSENT_VERSIONS, wrappableVersion } from '@fhr/core';
import { policySections, policyShort, roleKeys, type PolicyBlock } from '@fhr/ui';
import type { ReactNode } from 'react';
import { PrivacyContact } from './PrivacyContact.tsx';
import { BackButton, Body, Button, Heading, Screen, Title, useScale } from './kit.tsx';
import { AtLeft, Bullets } from './look-parts.tsx';

function Block({ b, onDeleteAccount }: { b: PolicyBlock; onDeleteAccount: () => void }) {
  const { t } = useTranslation();
  const { look } = useScale();
  switch (b.kind) {
    case 'p': case 'strong': return <Body>{t(b.key)}</Body>;
    case 'ul': return <Bullets lines={b.keys.map((k) => t(k))} />;
    case 'roles': return <Bullets lines={roleKeys.map((r) => t('common.labelValue', { label: t(r.name), value: t(r.meaning) }))} />;
    case 'defs': return <>{b.items.map((i) => <Body key={i.title}>{t('common.labelValue', { label: t(i.title), value: t(i.body) })}</Body>)}</>;
    case 'deleteLink': return look ? <AtLeft><Button kind="text" danger flush tight testID="policy-delete-account" onPress={onDeleteAccount} label={t(b.key)} /></AtLeft> : <Button kind="outlined" testID="policy-delete-account" onPress={onDeleteAccount} label={t(b.key)} />;
  }
}

/** The privacy policy inside the app, readable with no session (the sign-in screen links to it). Same words as the web page. */
export function PolicyScreen({ onBack, onDeleteAccount }: { onBack: () => void; onDeleteAccount: () => void }) {
  const { t } = useTranslation();
  const { look } = useScale();
  return (
    <Screen header={<BackButton testID="policy-back" onPress={onBack} />}>
      <Title testID="privacy-policy-title">{t('policy.title')}</Title>
      <Body muted={look} tight={look}>{t('policy.updated')}</Body>
      <Body muted={look}>{t('policy.version', { version: wrappableVersion(CONSENT_VERSIONS.privacy_notice) })}</Body>
      <Heading>{t('policy.short.title')}</Heading>
      <Bullets lines={policyShort.map((k) => t(k))} />
      {policySections.map((s) => (
        <Section key={s.id} title={t(s.title)}>
          {s.blocks.map((b, i) => <Block key={i} b={b} onDeleteAccount={onDeleteAccount} />)}
          {s.id === 'who' ? <PrivacyContact /> : null}
        </Section>
      ))}
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (<><Heading>{title}</Heading>{children}</>);
}
