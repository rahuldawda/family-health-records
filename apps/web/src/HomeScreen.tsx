import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { FamilyApi, PersonChoiceController } from '@fhr/core';
import { PersonBar, PersonLoadState } from './person/PersonBar.tsx';
import { useOptionalPersonChoice } from './person/usePersonChoice.ts';
import { AddReportFab } from './home/AddReportFab.tsx';
import { takeHomeTitleFocus } from './home/title-focus.ts';
import { EmergencySlot } from './home/EmergencySlot.tsx';
import { ShowDoctorSlot } from './home/ShowDoctorSlot.tsx';
import { SummarySlot } from './home/SummarySlot.tsx';
import { ValuesToCheckSlot } from './home/ValuesToCheckSlot.tsx';

/** Signed-in Home. Until the real Home arrives (Q1) it keeps the slice 1 content, plus the sign-out and settings controls, and the five slots of the plan in the order of NAVIGATION.md (each draws nothing until its own PR).
 *  `upload` is the interim add-a-report flow of S5-A3, passed in by the app so that Home itself draws only its own parts. */
export function HomeScreen({ onSignOut, onOpenSettings, onOpenEmergency, upload, choice, online = true, footer, token, family }: { onSignOut?: () => void; onOpenSettings?: () => void; upload?: ReactNode; /** "Whose reports?" (S5-B4): the session's person choice; the button is drawn once it has loaded and two people can be chosen. */ choice?: PersonChoiceController; online?: boolean; onOpenEmergency?: () => void; /** The disclaimer footer (STORY-090), passed in by the app like `upload`, so Home itself draws only its own parts. */ footer?: ReactNode; /** The reads of the Values to check card (S5-A11). */ token?: () => Promise<string | null>; family?: FamilyApi } = {}) {
  const { t } = useTranslation();
  const pc = useOptionalPersonChoice(choice);
  const title = t('home.title');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (takeHomeTitleFocus()) heading.current?.focus(); }, []);
  useEffect(() => {
    document.title = title;
  }, [title]);
  return (
    <>
      {/* The person button is outside <main>, as in Calm: a name is the person's own data, not a catalogue string (STORY-093 en-XA reads <main>). */}
      {choice ? <header className="home-bar" data-loaded-people={pc?.status === 'ready' ? 'true' : undefined}><PersonBar choice={choice} tab="home" online={online} /></header> : null}
    <main className="home">
      <h1 ref={heading} className="home-title" data-testid="home-title" tabIndex={-1}>{title}</h1>
      <p className="home-tagline">{t('home.tagline')}</p>
      {choice && pc?.status === 'error' ? <PersonLoadState choice={choice} online={online} /> : null}
      <ShowDoctorSlot />
      <SummarySlot />
      <ValuesToCheckSlot look="standard" choice={choice} token={token} online={online} family={family} />
      <EmergencySlot look="standard" onOpen={onOpenEmergency} />
      <AddReportFab />
      {upload}
      <p className="home-pages" data-testid="home-pages">{t('common.pages', { count: 2 })}</p>
      {onOpenSettings ? <button type="button" className="btn btn-outlined" data-testid="settings-open" onClick={onOpenSettings}>{t('home.settings')}</button> : null}
      {onSignOut ? <button type="button" className="btn btn-text" data-testid="signout-button" onClick={onSignOut}>{t('home.signOut')}</button> : null}
      {/* STORY-090 AC3, NAVIGATION 11.3: the footer ends the page; the spacer takes free height so a short page keeps it at the bottom of the window. */}
      {footer ? <><div className="calm-grow" aria-hidden="true" />{footer}</> : null}
    </main>
    </>
  );
}
