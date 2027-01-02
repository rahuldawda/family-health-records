import { useEffect, useReducer, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionHeading } from './look/SectionHeading.tsx';
import { Notice } from './look/Notice.tsx';
import { createConsentFlow, type ConsentResult, type ConsentTextVersions } from '@fhr/core';
import { roleKeys } from '@fhr/ui';
import { PageTitle, useTopOfPage } from './Heading.tsx';
import { onLinkClick } from './router.ts';
import { YourData, type YourDataProps } from './YourData.tsx';

export interface ConsentFlowScreenProps {
  textVersions: ConsentTextVersions;
  /** How many people of the family can sign in; 0: not known, and the line is left out (a family always has one). */
  memberCount: number;
  /** Google, claim and join are running after CN-4. */
  busy?: boolean;
  /** 'offline' | 'failed' after a try; shown as a banner on CN-4. */
  error?: 'offline' | 'failed' | null;
  /** "Not now" and "No, do not join": the flow closes, nothing was stored. */
  /** One line before step 1 (after "Keep my account": why the screens come again). */
  note?: string;
  onClosed: () => void;
  /** CN-4 "I understand": starts Google. */
  onAcknowledged: (result: ConsentResult) => void;
  /** STORY-110: a member who has to agree again. Three screens, no CN-4: "Continue" on CN-3 records, "Not now" on each records nothing. The title says "We changed" unless the person withdrew before; the family sentence shows only while the family can see (AC17). */
  again?: { familyCanSee: boolean; withdrewBefore: boolean; saving: boolean; error: 'unsure' | 'failed' | null; online: boolean; onAgree: () => void; /** Shown in place of the screens (download or delete, AC12); the step is kept. */ aside?: ReactNode } & Omit<YourDataProps, 'online' | 'busy'>;
}

/** CN-1 to CN-4 (web). The state machine is core's; this only draws it. The checkbox is never pre-ticked and "I agree" only works once ticked. */
export function ConsentFlowScreen(p: ConsentFlowScreenProps) {
  const { t } = useTranslation();
  const [flow] = useState(() => createConsentFlow({ textVersions: p.textVersions }));
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const raw = flow.step();
  // After "I understand" the flow is done but the screen stays (Google and the join run; a failure leaves the person here to try again).
  const step = raw === 'done' ? 'please_read' : raw;
  const act = (fn: () => void) => { fn(); bump(); };

  useEffect(() => { if (flow.step() === 'closed') p.onClosed(); });
  // Each step opens at its title, "Back" included; a return to one of the two rows of "Your data" stays at the row.
  useTopOfPage(p.again?.aside ? 'aside' : step, !!p.again?.aside || !!p.again?.focusRow);

  if (step === 'closed') return null;
  if (p.again?.aside) return <>{p.again.aside}</>;
  const n = ['what_we_keep', 'family_visibility', 'where_data_lives', 'please_read'].indexOf(step) + 1;
  const ticked = flow.understood();
  const again = p.again;
  const changed = again !== undefined && !again.withdrewBefore && step === 'what_we_keep';
  const notNow = (kind: 'btn-text' | 'btn-outlined') => (
    <>
      <button type="button" className={`btn ${kind}`} data-testid="consent-not-now" aria-disabled={again?.saving ?? false} onClick={() => { if (!again?.saving) act(() => flow.notNow()); }}>{t('common.notNow')}</button>
      <p className="note" data-testid="consent-again-not-now-line">{t('consent.again.notNow')}</p>
    </>
  );
  // AC12: the tick is empty again when the person comes back.
  const data = again ? <YourData {...again} busy={again.saving} onDownload={() => { act(() => flow.setUnderstood(false)); again.onDownload(); }} onDelete={() => { act(() => flow.setUnderstood(false)); again.onDelete(); }} /> : null;
  const back = <button type="button" className="btn btn-text" data-testid="consent-back" onClick={() => act(() => { flow.back(); })}>{t('common.back')}</button>;

  return (
    <main className="page" key={step}>
      {p.note && step === 'what_we_keep' ? Notice({ live: 'status', testId: 'consent-note', children: p.note }) : null}
      <p className="step" data-testid="consent-step">{again ? t('consent.again.step', { n }) : t('consent.step', { n })}</p>
      {changed ? (
        <>
          <PageTitle testId="consent-again-title">{t('consent.again.title')}</PageTitle>
          {again?.familyCanSee ? <p data-testid="consent-again-family">{t('consent.again.family')}</p> : null}
          <p data-testid="consent-again-why">{t('consent.again.why')}</p>
        </>
      ) : null}
      <div data-testid="consent-body">
        {step === 'what_we_keep' ? (
          <>
            {changed ? <SectionHeading>{t('consent.what.title')}</SectionHeading> : <PageTitle>{t('consent.what.title')}</PageTitle>}
            <ul className="list">
              <li>{t('consent.what.b1')}</li><li>{t('consent.what.b2')}</li><li>{t('consent.what.b3')}</li><li>{t('consent.what.b4')}</li><li>{t('consent.what.b5')}</li>
            </ul>
            <p>{t('consent.what.why')}</p>
            <p>{t('consent.what.promise')}</p>
            <p>{t('consent.what.adults')}</p>
            <p><a className="link" href="/privacy" data-testid="consent-policy-link" onClick={onLinkClick('/privacy')}>{t('consent.what.policy')}</a></p>
          </>
        ) : null}
        {step === 'family_visibility' ? (
          <>
            <PageTitle>{t('consent.family.title')}</PageTitle>
            <p>{t('consent.family.body')}</p>
            {p.memberCount > 0 ? <p>{t('consent.family.count', { count: p.memberCount })}</p> : null}
            <ul className="list">
              {roleKeys.map((r) => <li key={r.name}><strong>{t(r.name)}</strong> {t(r.meaning)}</li>)}
            </ul>
            <p>{t('consent.family.leave')}</p>
            <p>{t('consent.family.withdraw')}</p>
          </>
        ) : null}
        {step === 'where_data_lives' ? (
          <>
            <PageTitle>{t('consent.where.title')}</PageTitle>
            <section><SectionHeading>{t('consent.where.files.title')}</SectionHeading><p>{t('consent.where.files.body')}</p></section>
            <section><SectionHeading>{t('consent.where.db.title')}</SectionHeading><p>{t('consent.where.db.body')}</p></section>
            <section><SectionHeading>{t('consent.where.browser.title')}</SectionHeading><p>{t('consent.where.browser.body')}</p></section>
            <section><SectionHeading>{t('consent.where.backup.title')}</SectionHeading><p>{t('consent.where.backup.body')}</p></section>
            <section className="block"><SectionHeading>{t('consent.where.noAi.title')}</SectionHeading><p>{t('consent.where.noAiWeb')}</p></section>
            <p>{t('consent.where.regions')}</p>
          </>
        ) : null}
        {step === 'please_read' ? (
          <>
            <PageTitle>{t('consent.read.title')}</PageTitle>
            <p>{t('consent.read.body')}</p>
            <p><strong>{t('consent.read.bold')}</strong></p>
          </>
        ) : null}
      </div>

      {step === 'family_visibility' ? (
        <>
          <label className="check-row">
            <input type="checkbox" data-testid="consent-understood" checked={ticked} onChange={(e) => act(() => flow.setUnderstood(e.target.checked))} />
            <span>{t('consent.family.understood')}</span>
          </label>
          <button type="button" className="btn btn-primary" data-testid="consent-agree" aria-disabled={!ticked} aria-describedby="consent-reason" onClick={() => { if (ticked) act(() => { flow.agree(); }); }}>
            {t('consent.family.agree')}
          </button>
          <p id="consent-reason" className="note" role="status">{ticked ? '' : t('consent.family.reason')}</p>
          {again ? notNow('btn-outlined') : <button type="button" className="btn btn-outlined" data-testid="consent-decline" onClick={() => act(() => flow.decline())}>{t('consent.family.decline')}</button>}
          {back}
        </>
      ) : again && step === 'where_data_lives' ? (
        <>
          {again.error === 'failed' ? Notice({ kind: 'failed', live: 'alert', testId: 'consent-again-error', children: t('disclaimer.saveFailed') }) : null}
          {again.error === 'unsure' ? Notice({ live: 'status', testId: 'consent-save-unsure', children: t('consent.saveUnsure') }) : null}
          {again.online ? null : <p id="consent-offline" className="note">{t('family.needsConnection')}</p>}
          <button
            type="button" className="btn btn-primary" data-testid="consent-next" aria-disabled={again.saving || !again.online} aria-describedby={again.online ? undefined : 'consent-offline'}
            onClick={() => { if (!again.saving && again.online) again.onAgree(); }}
          >
            {again.saving ? t('disclaimer.saving') : t('common.continue')}
          </button>
          {notNow('btn-text')}
          {back}
        </>
      ) : step === 'please_read' ? (
        <>
          {p.error === 'offline' ? Notice({ kind: 'offline', live: 'alert', children: t('signin.status.offline') }) : null}
          {p.error === 'failed' ? Notice({ kind: 'failed', live: 'alert', children: t('signin.status.failed') }) : null}
          <button
            type="button" className="btn btn-primary" data-testid="consent-acknowledge" aria-disabled={p.busy ?? false}
            onClick={() => { if (p.busy) return; flow.acknowledge(); const r = flow.result(); if (r) p.onAcknowledged(r); bump(); }}
          >
            {p.busy ? t('signin.status.loading') : t('consent.read.cta')}
          </button>
          <p className="note">{t('consent.read.next')}</p>
          {raw === 'done' ? null : <button type="button" className="btn btn-text" data-testid="consent-back" onClick={() => act(() => { flow.back(); })}>{t('common.back')}</button>}
        </>
      ) : (
        <>
          <button type="button" className="btn btn-primary" data-testid="consent-next" onClick={() => act(() => { flow.next(); })}>{t('common.continue')}</button>
          {again ? <>{notNow('btn-text')}{step === 'what_we_keep' ? null : back}</> : step === 'what_we_keep' ? (
            <button type="button" className="btn btn-text" data-testid="consent-not-now" onClick={() => act(() => flow.notNow())}>{t('common.notNow')}</button>
          ) : (
            <button type="button" className="btn btn-text" data-testid="consent-back" onClick={() => act(() => { flow.back(); })}>{t('common.back')}</button>
          )}
        </>
      )}
      {data}
    </main>
  );
}
