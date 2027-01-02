import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionHeading } from './look/SectionHeading.tsx';
import { CONSENT_VERSIONS } from '@fhr/core';
import { policySections, policyShort, roleKeys, type PolicyBlock } from '@fhr/ui';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';
import { PrivacyContact } from './PrivacyContact.tsx';
import { hasInAppHistory, navigate, onLinkClick } from './router.ts';
import { withVersion } from './version.tsx';

/** Header and footer of the public pages. No app shell, no script from anyone else, no request to Google. */
function PublicFrame({ title, heading, children }: { title: string; heading: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  useEffect(() => { document.title = [title, t('public.home')].join(' - '); }, [title, t]);
  return (
    <>
      <a className="skip" href="#main">{t('public.skip')}</a>
      <header className="public-header"><a className="link" href="/" onClick={onLinkClick('/')}>{t('public.home')}</a></header>
      <main id="main" className="page">
        <PageHead onBack={hasInAppHistory() ? () => history.back() : undefined} backTestId="public-back">{heading}</PageHead>
        {children}
      </main>
      <footer className="public-footer">
        <nav aria-label={t('public.navLabel')}>
          <a className="link" href="/privacy" onClick={onLinkClick('/privacy')}>{t('public.privacyLink')}</a>
          <a className="link" href="/delete-account" onClick={onLinkClick('/delete-account')}>{t('public.deleteLink')}</a>
        </nav>
        <p className="note">{t('disclaimer.footer')}</p>
      </footer>
    </>
  );
}

function Block({ b }: { b: PolicyBlock }) {
  const { t } = useTranslation();
  switch (b.kind) {
    case 'p': return <p>{t(b.key)}</p>;
    case 'strong': return <p><strong>{t(b.key)}</strong></p>;
    case 'ul': return <ul className="list">{b.keys.map((k) => <li key={k}>{t(k)}</li>)}</ul>;
    case 'roles': return <ul className="list">{roleKeys.map((r) => <li key={r.name}><strong>{t(r.name)}</strong> {t(r.meaning)}</li>)}</ul>;
    case 'defs': return <dl>{b.items.map((i) => <div key={i.title}><dt><strong>{t(i.title)}</strong></dt><dd>{t(i.body)}</dd></div>)}</dl>;
    case 'deleteLink': return <p><a className="link" href="/delete-account" onClick={onLinkClick('/delete-account')}>{t(b.key)}</a></p>;
  }
}

/** /privacy: public, reads without signing in. */
export function PolicyPage() {
  const { t } = useTranslation();
  return (
    <PublicFrame title={t('policy.title')} heading={<PageTitle>{t('policy.title')}</PageTitle>}>
      <p>{t('policy.updated')}</p>
      <p>{withVersion(t('policy.version', { version: CONSENT_VERSIONS.privacy_notice }), CONSENT_VERSIONS.privacy_notice)}</p>
      <section className="block" aria-labelledby="short-h">
        <SectionHeading id="short-h">{t('policy.short.title')}</SectionHeading>
        <ul className="list">{policyShort.map((k) => <li key={k}>{t(k)}</li>)}</ul>
      </section>
      <nav aria-label={t('policy.contents')}>
        <SectionHeading>{t('policy.contents')}</SectionHeading>
        <ul className="list">{policySections.map((s) => <li key={s.id}><a className="link" href={`#${s.id}`}>{t(s.title)}</a></li>)}</ul>
      </nav>
      {policySections.map((s) => (
        <section key={s.id} id={s.id} className="policy-section" aria-labelledby={`${s.id}-h`}>
          <h2 id={`${s.id}-h`} className="block-title">{t(s.title)}</h2>
          {s.blocks.map((b, i) => <Block key={i} b={b} />)}
          {s.id === 'who' ? <PrivacyContact /> : null}
        </section>
      ))}
    </PublicFrame>
  );
}

/** /delete-account: public. The request itself is STORY-088 (not in this slice), so for now the page explains and gives the contact route. */
export function DeleteAccountPage() {
  const { t } = useTranslation();
  return (
    <PublicFrame title={t('deleteAccount.title')} heading={<PageTitle>{t('deleteAccount.title')}</PageTitle>}>
      <p>{t('deleteAccount.body')}</p>
      <ul className="list"><li>{t('deleteAccount.b1')}</li><li>{t('deleteAccount.b2')}</li><li>{t('deleteAccount.b3')}</li><li>{t('deleteAccount.b4')}</li></ul>
      <p>{t('deleteAccount.told')}</p>
      <SectionHeading>{t('deleteAccount.keptTitle')}</SectionHeading>
      <p>{t('deleteAccount.kept')}</p>
      <SectionHeading>{t('deleteAccount.askTitle')}</SectionHeading>
      <p>{t('deleteAccount.ask')}</p>
      <PrivacyContact />
      <p><a className="link" href="/privacy" data-testid="delete-privacy-link" onClick={onLinkClick('/privacy')}>{t('public.privacyLink')}</a></p>
      <button type="button" className="btn btn-text" onClick={() => navigate('/')}>{t('common.back')}</button>
    </PublicFrame>
  );
}
