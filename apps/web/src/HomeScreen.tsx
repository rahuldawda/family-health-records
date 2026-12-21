import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AddReportFab } from './home/AddReportFab.tsx';
import { EmergencySlot } from './home/EmergencySlot.tsx';
import { ShowDoctorSlot } from './home/ShowDoctorSlot.tsx';
import { SummarySlot } from './home/SummarySlot.tsx';
import { ValuesToCheckSlot } from './home/ValuesToCheckSlot.tsx';

/** Signed-in Home. Until the real Home arrives (Q1) it keeps the slice 1 content, plus the sign-out and settings controls, and the five slots of the plan in the order of NAVIGATION.md (each draws nothing until its own PR).
 *  `upload` is the interim add-a-report flow of S5-A3, passed in by the app so that Home itself draws only its own parts. */
export function HomeScreen({ onSignOut, onOpenSettings, upload, onOpenEmergency, footer }: { /** The disclaimer footer (STORY-090), passed in by the app like `upload`, so Home itself draws only its own parts. */ footer?: ReactNode; onOpenEmergency?: () => void; onSignOut?: () => void; onOpenSettings?: () => void; upload?: ReactNode } = {}) {
  const { t } = useTranslation();
  const title = t('home.title');
  useEffect(() => {
    document.title = title;
  }, [title]);
  return (
    <main className="home">
      <h1 className="home-title" data-testid="home-title" tabIndex={-1}>{title}</h1>
      <p className="home-tagline">{t('home.tagline')}</p>
      <ShowDoctorSlot />
      <SummarySlot />
      <ValuesToCheckSlot />
      <EmergencySlot look="standard" onOpen={onOpenEmergency} />
      <AddReportFab />
      {upload}
      <p className="home-pages" data-testid="home-pages">{t('common.pages', { count: 2 })}</p>
      {onOpenSettings ? <button type="button" className="btn btn-outlined" data-testid="settings-open" onClick={onOpenSettings}>{t('home.settings')}</button> : null}
      {onSignOut ? <button type="button" className="btn btn-text" data-testid="signout-button" onClick={onSignOut}>{t('home.signOut')}</button> : null}
      {/* STORY-090 AC3, NAVIGATION 11.3: the footer ends the page; the spacer takes free height so a short page keeps it at the bottom of the window. */}
      {footer ? <><div className="calm-grow" aria-hidden="true" />{footer}</> : null}
    </main>
  );
}
