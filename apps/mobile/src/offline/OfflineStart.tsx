// STORY-028, STORY-051, STORY-073 (contract S5-B8 section 4, NAVIGATION 11.2): what the app draws when it starts without a connection, in the look the person chose, which the phone keeps. Nothing of the family is read or named
// here: this part is given no API, no token and no person, so the emergency card, which has its own saved copy, stays the only thing that opens (security conditions a and b of the offline cold start). The tabs say what they need.
import { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CalmShell, type CalmTabName } from '../CalmShell.tsx';
import { CalmTab } from '../CalmTab.tsx';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { HomeScreen } from '../HomeScreen.tsx';
import { Screen, Title } from '../kit.tsx';
import { LoadState } from '../LoadState.tsx';
import { SummaryRegion } from '../summary/SummaryRegion.tsx';
import type { AddReportEntry } from '../upload/UploadHost.tsx';
import { WithTabs, type StandardTab } from '../WithTabs.tsx';

/** Who may add is not known before the family has been read: the entry keeps its place in the bar, switched off, and says why. Calm has it in the page, where it would say "Needs a connection" a third time: it is left out there. */
const addLater: AddReportEntry = { canAdd: false, unavailable: true, onOpen: () => {}, focusKey: 0, answered: true };

export function OfflineStart({ look, online, onOpenEmergency, onRetry }: { look: 'calm' | 'standard'; /** True while the checks of a start run or got no answer after the connection came back. */ online: boolean; onOpenEmergency: () => void; /** Makes the checks of a start again; they open the app when they pass. */ onRetry: () => void }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<StandardTab>('home');
  // Back leads to Home first, as from every tab
  useEffect(() => {
    if (tab === 'home') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setTab('home'); return true; });
    return () => sub.remove();
  }, [tab]);
  const results = <SummaryRegion view={{ kind: 'offline' }} look={look} online={online} onRetry={onRetry} />;
  if (look === 'calm') {
    const at = tab as CalmTabName; // Calm has no Family tab, so nothing sets it here
    // Settings is left out: it opens only after the checks of a start, as before
    return (
      <CalmShell tab={at} onTab={setTab} online={online} offlineWords="page">
        {at === 'home'
          ? <CalmTab tab="home" role={null} status="empty" personState={results} online={online} onOpenEmergency={onOpenEmergency} />
          : <CalmTab tab={at} role={null} status={online ? 'loading' : 'offline'} online={online} />}
      </CalmShell>
    );
  }
  const title = { reports: t('reports.title'), trends: t('trends.title'), family: t('family.list.title') };
  return (
    <WithTabs current={tab} go={setTab} online={online} add={addLater}>
      {tab === 'home'
        ? <HomeScreen online={online} onOpenEmergency={onOpenEmergency} instead={results} footer={<DisclaimerFooter />} />
        : <Screen key={tab}><Title root testID={`${tab}-title`}>{title[tab]}</Title><LoadState offline noticeAbove={!online} testID="tab-offline" retryTestID="tab-retry" onRetry={onRetry} /></Screen>}
    </WithTabs>
  );
}
