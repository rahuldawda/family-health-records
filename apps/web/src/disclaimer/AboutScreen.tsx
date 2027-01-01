import { useTranslation } from 'react-i18next';
import { PageTitle } from '../Heading.tsx';
import { indiaDate } from '../indiaDate.ts';
import { withVersion } from '../version.tsx';

export interface AboutScreenProps {
  /** The time of the acknowledgement as an ISO instant, when the account has one and it could be read; otherwise nothing is drawn (no placeholder, no error). */
  agreedOn: string | null;
  version: string;
  /** The app's working name, from one place (the catalogue key home.title). */
  appName: string;
  look?: 'standard' | 'calm';
  /** The third-party licences bundled with the app, as plain text generated at build (no network). */
  licences: string;
  onBack: () => void;
}

/** S5-B5 screen B (STORY-090 AC4): About and disclaimer. The text is bundled, so it shows offline and signed in; the screen has no footer (the full text is the content). */
export function AboutScreen({ agreedOn, version, appName, licences, onBack }: AboutScreenProps) {
  const { t } = useTranslation();
  const day = agreedOn ? indiaDate(agreedOn) : '';
  return (
    <main className="page" data-testid="aboutapp-screen">
      <button type="button" className="btn btn-text btn-back" data-testid="aboutapp-back" onClick={onBack}>{t('common.back')}</button>
      <PageTitle testId="aboutapp-title">{t('settings.about')}</PageTitle>
      <p data-testid="aboutapp-body">{t('consent.read.body')}</p>
      <p><strong data-testid="aboutapp-bold">{t('consent.read.bold')}</strong></p>
      {day ? <p data-testid="aboutapp-agreed">{t('disclaimer.agreedOn', { date: day })}</p> : null}
      <p data-testid="aboutapp-name">{appName}</p>
      <p data-testid="aboutapp-version">{withVersion(t('disclaimer.version', { version }), version)}</p>
      <section data-testid="aboutapp-licences" aria-labelledby="aboutapp-licences-title">
        <h2 id="aboutapp-licences-title" className="block-title">{t('disclaimer.licences')}</h2>
        <pre className="licences">{licences}</pre>
      </section>
    </main>
  );
}
