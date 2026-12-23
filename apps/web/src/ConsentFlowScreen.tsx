import { useEffect, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createConsentFlow, type ConsentResult, type ConsentTextVersions } from '@fhr/core';
import { roleKeys } from '@fhr/ui';
import { PageTitle } from './Heading.tsx';
import { onLinkClick } from './router.ts';

export interface ConsentFlowScreenProps {
  textVersions: ConsentTextVersions;
  memberCount: number;
  /** Google, claim and join are running after CN-4. */
  busy?: boolean;
  /** 'offline' | 'failed' after a try; shown as a banner on CN-4. */
  error?: 'offline' | 'failed' | null;
  /** Agreeing again, signed in (after "Keep my account"): the save is said, not a sign-in. `offline` is then a save with no answer. */
  again?: boolean;
  online?: boolean;
  /** "Not now" and "No, do not join": the flow closes, nothing was stored. */
  /** One line before step 1 (after "Keep my account": why the screens come again). */
  note?: string;
  onClosed: () => void;
  /** CN-4 "I understand": starts Google. */
  onAcknowledged: (result: ConsentResult) => void;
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

  if (step === 'closed') return null;
  const n = ['what_we_keep', 'family_visibility', 'where_data_lives', 'please_read'].indexOf(step) + 1;
  const ticked = flow.understood();

  return (
    <main className="page" key={step}>
      {p.note && step === 'what_we_keep' ? <p className="banner" role="status" data-testid="consent-note">{p.note}</p> : null}
      <p className="step" data-testid="consent-step">{t('consent.step', { n })}</p>
      <div data-testid="consent-body">
        {step === 'what_we_keep' ? (
          <>
            <PageTitle>{t('consent.what.title')}</PageTitle>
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
            <p>{t('consent.family.count', { count: p.memberCount })}</p>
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
            <section><h2 className="block-title">{t('consent.where.files.title')}</h2><p>{t('consent.where.files.body')}</p></section>
            <section><h2 className="block-title">{t('consent.where.db.title')}</h2><p>{t('consent.where.db.body')}</p></section>
            <section><h2 className="block-title">{t('consent.where.browser.title')}</h2><p>{t('consent.where.browser.body')}</p></section>
            <section><h2 className="block-title">{t('consent.where.backup.title')}</h2><p>{t('consent.where.backup.body')}</p></section>
            <section className="block"><h2 className="block-title">{t('consent.where.noAi.title')}</h2><p>{t('consent.where.noAiWeb')}</p></section>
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
          <button type="button" className="btn btn-outlined" data-testid="consent-decline" onClick={() => act(() => flow.decline())}>{t('consent.family.decline')}</button>
          <button type="button" className="btn btn-text" data-testid="consent-back" onClick={() => act(() => { flow.back(); })}>{t('common.back')}</button>
        </>
      ) : step === 'please_read' ? (
        <>
          {p.error === 'offline' && !p.again ? <p className="banner banner-error" role="alert">{t('signin.status.offline')}</p> : null}
          {p.error === 'failed' && !p.again ? <p className="banner banner-error" role="alert">{t('signin.status.failed')}</p> : null}
          {p.error === 'offline' && p.again ? <p className="banner" role="status" data-testid="consent-save-unsure">{t('consent.saveUnsure')}</p> : null}
          {p.error === 'failed' && p.again ? <p className="banner banner-error" role="alert" data-testid="consent-save-failed">{t('disclaimer.saveFailed')}</p> : null}
          {p.again && p.online === false ? <p className="note" role="status">{t('family.needsConnection')}</p> : null}
          <button
            type="button" className="btn btn-primary" data-testid="consent-acknowledge" aria-disabled={(p.busy ?? false) || (p.again === true && p.online === false)}
            onClick={() => { if (p.busy || (p.again && p.online === false)) return; flow.acknowledge(); const r = flow.result(); if (r) p.onAcknowledged(r); bump(); }}
          >
            {!p.busy ? t('consent.read.cta') : p.again ? t('disclaimer.saving') : t('signin.status.loading')}
          </button>
          {p.again ? null : <p className="note">{t('consent.read.next')}</p>}
          {raw === 'done' ? null : <button type="button" className="btn btn-text" data-testid="consent-back" onClick={() => act(() => { flow.back(); })}>{t('common.back')}</button>}
        </>
      ) : (
        <>
          <button type="button" className="btn btn-primary" data-testid="consent-next" onClick={() => act(() => { flow.next(); })}>{t('common.continue')}</button>
          {step === 'what_we_keep' ? (
            <button type="button" className="btn btn-text" data-testid="consent-not-now" onClick={() => act(() => flow.notNow())}>{t('common.notNow')}</button>
          ) : (
            <button type="button" className="btn btn-text" data-testid="consent-back" onClick={() => act(() => { flow.back(); })}>{t('common.back')}</button>
          )}
        </>
      )}
    </main>
  );
}
