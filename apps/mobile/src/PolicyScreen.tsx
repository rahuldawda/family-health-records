import { useTranslation } from 'react-i18next';
import { CONSENT_VERSIONS, wrappableVersion } from '@fhr/core';
import { policySections, policyShort, roleKeys, type PolicyBlock } from '@fhr/ui';
import type { ReactNode } from 'react';
import { PrivacyContact } from './PrivacyContact.tsx';
import { BackButton, Body, Button, Heading, Screen, Title } from './kit.tsx';

function Block({ b, onDeleteAccount }: { b: PolicyBlock; onDeleteAccount: () => void }) {
  const { t } = useTranslation();
  switch (b.kind) {
    case 'p': case 'strong': return <Body>{t(b.key)}</Body>;
    case 'ul': return <>{b.keys.map((k) => <Body key={k}>{t(k)}</Body>)}</>;
    case 'roles': return <>{roleKeys.map((r) => <Body key={r.name}>{t('common.labelValue', { label: t(r.name), value: t(r.meaning) })}</Body>)}</>;
    case 'defs': return <>{b.items.map((i) => <Body key={i.title}>{t('common.labelValue', { label: t(i.title), value: t(i.body) })}</Body>)}</>;
    case 'deleteLink': return <Button kind="outlined" testID="policy-delete-account" onPress={onDeleteAccount} label={t(b.key)} />;
  }
}

/** The privacy policy inside the app, readable with no session (the sign-in screen links to it). Same words as the web page. */
export function PolicyScreen({ onBack, onDeleteAccount }: { onBack: () => void; onDeleteAccount: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen header={<BackButton testID="policy-back" onPress={onBack} />}>
      <Title testID="privacy-policy-title">{t('policy.title')}</Title>
      <Body>{t('policy.updated')}</Body>
      <Body>{t('policy.version', { version: wrappableVersion(CONSENT_VERSIONS.privacy_notice) })}</Body>
      <Heading>{t('policy.short.title')}</Heading>
      {policyShort.map((k) => <Body key={k}>{t(k)}</Body>)}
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
