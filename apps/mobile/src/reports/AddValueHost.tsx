import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReviewValue } from '@fhr/core';
import { FullScreen } from '../FullScreen.tsx';
import { BackButton, Banner, Body, Button, Screen, Title } from '../kit.tsx';
import { reviewApi } from '../review/api.ts';
import { MissingValue } from '../review/check/MissingValue.tsx';
import type { Pictures } from '../review/pictures.ts';
import { LoadState } from '../LoadState.tsx';

/** STORY-127, STORY-134: "Add a missing value" opened from the report. It works when nothing waits, and for a photo the app could not read. The same form as on the page that checks a report; `onAdded` lets the report read its values again. */
export function AddValueHost(p: { documentId: string; personId: string; pages: number | null; pictures: Pictures; token: () => Promise<string | null>; online: boolean; onBack: () => void; onAdded: () => void }) {
  const { t } = useTranslation();
  const [values, setValues] = useState<readonly ReviewValue[] | 'failed' | null>(null);
  const [round, setRound] = useState(0);
  const { documentId, token, onAdded } = p;
  useEffect(() => {
    let live = true;
    void (async () => {
      const tk = await token().catch(() => null);
      const r = tk ? await reviewApi.ofReport(tk, documentId).catch(() => null) : null;
      // a failed second reading keeps what is there: the value was saved
      if (live) setValues((was) => (r?.ok ? r.values : was === null || was === 'failed' ? 'failed' : was));
    })();
    return () => { live = false; };
  }, [token, documentId, round]);
  const saved = useCallback(() => { setRound((n) => n + 1); onAdded(); }, [onAdded]);
  if (values !== null && values !== 'failed') return <MissingValue pictures={p.pictures} documentId={documentId} pages={p.pages} values={values} personId={p.personId} token={token} online={p.online} page={t('reports.values.title')} onBack={p.onBack} onSaved={saved} />;
  return (
    <FullScreen onBack={p.onBack}>
      <Screen header={<BackButton testID="missing-back" onPress={p.onBack} page={t('reports.values.title')} />}>
        <Title testID="missing-title" focus>{t('checkAll.missing.add')}</Title>
        {values === null ? <Body testID="missing-loading" live>{t('reports.values.loading')}</Body> : (
          <LoadState wordsTestID="missing-error" retryTestID="missing-retry" onRetry={() => { setValues(null); setRound((n) => n + 1); }}>
            <Banner error testID="missing-error">{t('common.loadFailed')}</Banner>
            <Button kind="outlined" testID="missing-retry" label={t('common.tryAgain')} onPress={() => { setValues(null); setRound((n) => n + 1); }} />
          </LoadState>
        )}
      </Screen>
    </FullScreen>
  );
}
