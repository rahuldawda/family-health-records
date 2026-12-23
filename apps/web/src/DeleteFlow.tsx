import { useCallback, useState } from 'react';
import { requestAccountDeletion } from '@fhr/core';
import { DeleteAccountScreen, type DeleteResult, type DeleteStep } from './DeleteAccountScreen.tsx';
import { navigate, pathOf } from './router.ts';
import type { Services } from './App.tsx';

/** CN-7: the steps of "Delete my account", signed in. The server decides (the dates, who may ask); this only reacts to its answer. In Calm Mode there are two checks, in plain words. */
export function DeleteFlow({ s, calm, onDeleted, exits }: { s: Services; calm: boolean; onDeleted: (r: DeleteResult) => void; /** Opened from the consent screens (STORY-110 AC12, AC15, AC16): where each way out leads there. */ exits?: { onBack: () => void; onDownloadFirst: () => void; onTransfer: () => void; onOpenPeople: () => void } }) {
  const [step, setStep] = useState<DeleteStep>('explain');
  const [count, setCount] = useState(0);

  const send = useCallback(async () => {
    setStep('working');
    const r = await requestAccountDeletion({
      request: async (channel) => s.family.requestDeletion((await s.manager.getAccessToken()) ?? '', channel),
      status: async () => s.family.deletionStatus((await s.manager.getAccessToken()) ?? ''),
      signOutHere: () => s.manager.signOut(),
      wipeCache: async () => { /* the web keeps no health data in the browser (ADR-006 item 8) */ },
    }, 'web');
    if (r.ok) { onDeleted({ requestedAt: r.requestedAt, cancelUntil: r.cancelUntil, deleteBy: r.deleteBy, backupsGoneBy: r.backupsGoneBy }); return; }
    if (r.code === 'managed_profiles_remain') { setCount(r.count); setStep('managed'); }
    else setStep(r.code === 'owner_must_transfer' ? 'owner' : r.code === 'offline' ? 'offline' : 'error');
  }, [s, onDeleted]);

  return (
    <DeleteAccountScreen
      step={step} count={count}
      onDownloadFirst={exits?.onDownloadFirst ?? (() => navigate(pathOf('exportMine')))}
      onStart={() => setStep('confirm')}
      onKeep={() => { if (step !== 'explain') setStep('explain'); else if (exits) exits.onBack(); else navigate(pathOf('settingsPrivacy')); }}
      onConfirm={() => { if (calm) setStep('confirm_last'); else void send(); }}
      onConfirmLast={() => void send()}
      onTransfer={exits?.onTransfer ?? (() => navigate(pathOf('familyTransfer')))}
      onOpenPeople={exits?.onOpenPeople ?? (() => navigate(pathOf('family')))}
      onLeave={exits?.onBack ?? (() => navigate(pathOf('settingsPrivacy')))}
      onDone={() => {}}
      onRetry={() => setStep('explain')}
    />
  );
}
