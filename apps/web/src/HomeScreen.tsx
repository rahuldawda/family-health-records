import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { FamilyApi, PersonChoiceController } from '@fhr/core';
import { PersonBar, PersonLoadState } from './person/PersonBar.tsx';
import { useOptionalPersonChoice } from './person/usePersonChoice.ts';
import { AddReportFab } from './home/AddReportFab.tsx';
import { useSteady } from './home/steady.ts';
import { AddHere } from './look/Nothing.tsx';
import { useNothingYet } from './home/nothing-yet.ts';
import { takeHomeTitleFocus } from './home/title-focus.ts';
import { EmergencySlot } from './home/EmergencySlot.tsx';
import { HomeResults } from './home/HomeResults.tsx';
import { LatestReport } from './home/LatestReport.tsx';
import { ShowDoctorSlot } from './home/ShowDoctorSlot.tsx';
import { SummarySlot } from './home/SummarySlot.tsx';
import { ValuesToCheckSlot } from './home/ValuesToCheckSlot.tsx';

/** Signed-in Home, in the order of NAVIGATION "Home region order" (STORY-120): the emergency card before everything that waits for an answer, then the results, drawn together. Settings and "Sign out" are under More.
 *  `upload` is the add-a-report flow of S5-A3, passed in by the app so that Home itself draws only its own parts. */
export function HomeScreen({ onOpenEmergency, upload, uploadAnswered, choice, online = true, footer, token, family, laptop = false, phone = false, canAdd = false, onAccount }: { /** On a phone the way to add a report is in the bar; a person with nothing yet has a button too. */ canAdd?: boolean; /** A phone in the Standard look (STORY-133): the name as the title, the card in the corner, and the results as rows. */ phone?: boolean; /** Settings and Activity, behind the name (on a phone, where no sidebar has them). */ onAccount?: ((to: 'settings' | 'activity') => void) | undefined; /** From 768 px in the Standard look (STORY-133): one line with the name, then the results as lists. */ laptop?: boolean; /** Not drawn here (STORY-120 AC2): Settings is under More and "Sign out" is in Settings. The slot tests of STORY-093 still hand them over. */ onSignOut?: () => void; onOpenSettings?: () => void; upload?: ReactNode; /** False until "who may add" has answered. */ uploadAnswered?: boolean; /** "Whose reports?" (S5-B4): the session's person choice; the button is drawn once it has loaded and two people can be chosen. */ choice?: PersonChoiceController; online?: boolean; onOpenEmergency?: () => void; /** The disclaimer footer (STORY-090), passed in by the app like `upload`, so Home itself draws only its own parts. */ footer?: ReactNode; /** The reads of the Values to check card (S5-A11). */ token?: () => Promise<string | null>; family?: FamilyApi } = {}) {
  const { t } = useTranslation();
  const pc = useOptionalPersonChoice(choice);
  // a person with nothing yet: "Add a report" is the one thing to do, so it stands under the words, not in the top line (STORY-133)
  const empty = useNothingYet();
  const nothing = useSteady(empty && laptop && !!upload, () => true); // "Add a report" leaves the top line only while nothing is pressed (NAVIGATION rule 11)
  const title = t('nav.home');
  const app = t('home.title');
  const heading = useRef<HTMLHeadingElement>(null);
  const [countsFor, setCountsFor] = useState<string | null>(null);
  useEffect(() => { if (takeHomeTitleFocus()) heading.current?.focus(); }, []);
  useEffect(() => {
    document.title = [title, app].join(' - ');
  }, [title, app]);
  if (phone) {
    return (
      <>
        <header className="look-top look-top--phone" data-loaded-people={pc?.status === 'ready' ? 'true' : undefined}>
          <h1 ref={heading} className="look-top__title look-top__title--large" data-testid="home-title" tabIndex={-1}>{choice ? <PersonBar choice={choice} tab="home" online={online} part="button" place="page" onAccount={onAccount} /> : title}</h1>
          <EmergencySlot look="corner" onOpen={onOpenEmergency} />
        </header>
        <div className="look-phone-line"><LatestReport /><ValuesToCheckSlot line choice={choice} token={token} online={online} family={family} onAnswered={setCountsFor} /></div>
        <main className="look-page">
          {upload}
          {choice ? <PersonBar choice={choice} tab="home" online={online} part="notices" /> : null}
          {choice && pc?.status === 'error' ? <><PersonLoadState choice={choice} online={online} />{onAccount ? <p><button type="button" className="look-button look-button--text look-button--start" data-testid="home-settings" onClick={() => onAccount('settings')}>{t('home.settings')}</button></p> : null}</> : null}
          <HomeResults laptop choice={choice} hasCard={!!(choice && token)} addAnswered={uploadAnswered} countsFor={countsFor}>{() => (empty ? <div className="look-nothing"><SummarySlot phone />{canAdd ? <AddHere /> : null}</div> : <SummarySlot phone />)}</HomeResults>
          {footer}
        </main>
      </>
    );
  }
  if (laptop) {
    return (
      <>
        {/* outside <main>, as on a phone: a name is the person's own data. What waits for an answer stands left of the emergency card, and the room of "Add a report" is kept, so nothing moves when it comes (NAVIGATION rule 11). */}
        <header className="look-top look-top--home" data-loaded-people={pc?.status === 'ready' ? 'true' : undefined}>
          <h1 ref={heading} className="look-top__title" data-testid="home-title" tabIndex={-1}>{choice ? <PersonBar choice={choice} tab="home" online={online} part="button" place="page" /> : title}</h1>
          <LatestReport />
          <span className="look-top__space" />
          <ValuesToCheckSlot line choice={choice} token={token} online={online} family={family} onAnswered={setCountsFor} />
          <EmergencySlot look="laptop" onOpen={onOpenEmergency} />
          {nothing ? null : upload}
        </header>
        <main className="look-page">
          {choice ? <PersonBar choice={choice} tab="home" online={online} part="notices" /> : null}
          {choice && pc?.status === 'error' ? <PersonLoadState choice={choice} online={online} /> : null}
          <HomeResults laptop choice={choice} hasCard={!!(choice && token)} addAnswered={uploadAnswered} countsFor={countsFor}>{() => (nothing ? <div className="look-nothing"><SummarySlot laptop />{upload}</div> : <SummarySlot laptop />)}</HomeResults>
          {footer}
        </main>
      </>
    );
  }
  return (
    <>
      {/* The person button is outside <main>, as in Calm: a name is the person's own data, not a catalogue string (STORY-093 en-XA reads <main>). */}
      {choice ? <header className="home-bar" data-loaded-people={pc?.status === 'ready' ? 'true' : undefined}><PersonBar choice={choice} tab="home" online={online} part="button" /></header> : null}
    <main className="home">
      <h1 ref={heading} className="home-title" data-testid="home-title" tabIndex={-1}>{title}</h1>
      <ShowDoctorSlot />
      <EmergencySlot look="standard" onOpen={onOpenEmergency} />
      {/* what is said about the person choice stands below the emergency card, never above it (NAVIGATION rule 11) */}
      {choice ? <PersonBar choice={choice} tab="home" online={online} part="notices" /> : null}
      {choice && pc?.status === 'error' ? <PersonLoadState choice={choice} online={online} /> : null}
      <HomeResults choice={choice} hasCard={!!(choice && token)} addAnswered={uploadAnswered}>
        {(onCounts) => (
          <>
            {/* OD-046: while a value waits, "Values to check" stands above the results; when nothing waits it draws nothing */}
            <ValuesToCheckSlot look="standard" choice={choice} token={token} online={online} family={family} onAnswered={onCounts} />
            <SummarySlot />
            <AddReportFab />
            {upload}
          </>
        )}
      </HomeResults>
      {/* STORY-090 AC3, NAVIGATION 11.3: the footer ends the page; the spacer takes free height so a short page keeps it at the bottom of the window. */}
      {footer ? <><div className="calm-grow" aria-hidden="true" />{footer}</> : null}
    </main>
    </>
  );
}
