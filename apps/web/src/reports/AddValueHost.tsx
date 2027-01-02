import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { reportScreenData, type FamilyApi, type ReviewValue } from '@fhr/core';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { PageTitle } from '../Heading.tsx';
import { NotAllowedNotice } from '../NotAllowedNotice.tsx';
import { reviewApi } from '../review/api.ts';
import { checkClass, useCheckLayout } from '../review/check/layout.ts';
import { MissingValue } from '../review/check/MissingValue.tsx';
import { useReportScreen } from './hooks.ts';
import { picturesFor } from './visit.ts';
import '../review/check-all.css';

/** STORY-127 "Add a missing value" opened from the report: it works when nothing waits, and for a photo the app could not read. The same form as in "Check values"; the report reads its values again when it opens. */
export function AddValueHost(p: { documentId: string; api: FamilyApi; token: () => Promise<string | null>; online: boolean; look: 'standard' | 'calm'; onBack: () => void }) {
  const { t } = useTranslation();
  const layout = useCheckLayout(p.look === 'calm');
  const ctl = useReportScreen(p.api, p.token);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  const [values, setValues] = useState<readonly ReviewValue[] | 'failed' | null>(null);
  const { documentId, token } = p;
  const [round, setRound] = useState(0);
  const read = useCallback(() => setRound((n) => n + 1), []);
  useEffect(() => { void ctl.load(documentId); }, [ctl, documentId]);
  useEffect(() => {
    let live = true;
    void (async () => {
      const tk = await token().catch(() => null);
      const r = tk ? await reviewApi.ofReport(tk, documentId) : null;
      // a failed second reading keeps what is there: the value was saved
      if (live) setValues((was) => (r?.ok ? r.values : was === null || was === 'failed' ? 'failed' : was));
    })();
    return () => { live = false; };
  }, [token, documentId, round]);
  useEffect(() => { window.scrollTo?.(0, 0); }, []);
  const { view } = st;
  const frame = (children: ReactNode) => <main className="review-main" tabIndex={-1}><div className={checkClass(layout)}>{children}</div></main>;
  const around = (children: ReactNode) => frame(<><button type="button" className="btn btn-text btn-back" data-testid="missing-back" onClick={p.onBack}>{t('common.back')}</button><PageTitle testId="missing-title">{t('checkAll.missing.add')}</PageTitle>{children}<DisclaimerFooter mode={p.look} /></>);
  if (st.status === 'gone' || (view && (view.trashDays !== null || view.report.unknownVersion))) return around(<p role="alert" data-testid="missing-gone">{t('reports.report.gone')}</p>);
  if (view && !view.mayChange) return <NotAllowedNotice onBack={p.onBack} />;
  if (st.status === 'error' || st.status === 'offline' || values === 'failed') return around(<div role="alert" data-testid="missing-error"><p>{t('common.loadFailed')}</p><button type="button" className="btn btn-outlined check-btn" data-testid="missing-retry" onClick={() => { setValues(null); void ctl.load(documentId); read(); }}>{t('common.tryAgain')}</button></div>);
  if (!view || values === null) return around(<p role="status" data-testid="missing-loading">{t('reports.values.loading')}</p>);
  return frame(
    <>
      <MissingValue pictures={picturesFor(documentId, token)} documentId={documentId} pages={reportScreenData(view).pages} values={values} personId={view.report.profileId} token={token} online={p.online} back={t('common.back')} onBack={p.onBack} onSaved={read} />
      <DisclaimerFooter mode={p.look} />
    </>,
  );
}
