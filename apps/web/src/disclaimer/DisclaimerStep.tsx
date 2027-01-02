import { useTranslation } from 'react-i18next';
import { Notice } from '../look/Notice.tsx';
import { PageTitle } from '../Heading.tsx';
import { PageHead } from '../look/PageTop.tsx';
import { EmergencySlot } from '../home/EmergencySlot.tsx';

export interface DisclaimerStepProps {
  /** `checking`: the gate is deciding (Home is not drawn). `ready`: the step. `saving`: "I understand" was pressed. `error`: the save did not go through; the step stays. */
  status: 'checking' | 'ready' | 'saving' | 'error';
  look: 'standard' | 'calm';
  /** Offline the step looks and works the same (Decision 8): there is no reason line. */
  offline?: boolean;
  onUnderstand: () => void;
  onSignOut: () => void;
  /** The card is never behind the step: shown while checking too (Decision 2). */
  onEmergency: () => void;
}

/** S5-B5 screen A (STORY-090 AC2): "Please read". The wording is the CN-4 text (consent.read.*); the screen decides nothing, the gate is core's. */
export function DisclaimerStep({ status, look, onUnderstand, onSignOut, onEmergency }: DisclaimerStepProps) {
  const { t } = useTranslation();
  if (status === 'checking') {
    return (
      <main className="page">
        <p role="status" data-testid="disclaimer-checking">{t('common.loading')}</p>
        <EmergencySlot look={look} onOpen={onEmergency} testId="disclaimer-emergency" />
      </main>
    );
  }
  const saving = status === 'saving';
  return (
    <main className="page" data-testid="disclaimer-screen">
      <PageHead><PageTitle testId="disclaimer-title">{t('consent.read.title')}</PageTitle></PageHead>
      <p data-testid="disclaimer-body">{t('consent.read.body')}</p>
      <p><strong data-testid="disclaimer-bold">{t('consent.read.bold')}</strong></p>
      {status === 'error' ? <Notice kind="failed" live="alert" testId="disclaimer-error">{t('disclaimer.saveFailed')}</Notice> : null}
      <button type="button" className="btn btn-primary" data-testid="disclaimer-understand" aria-disabled={saving} onClick={() => { if (!saving) onUnderstand(); }}>
        {saving ? t('disclaimer.saving') : t('consent.read.cta')}
      </button>
      <EmergencySlot look={look} onOpen={onEmergency} testId="disclaimer-emergency" />
      <button type="button" className="btn btn-text" data-testid="disclaimer-signout" onClick={onSignOut}>{t('home.signOut')}</button>
    </main>
  );
}
