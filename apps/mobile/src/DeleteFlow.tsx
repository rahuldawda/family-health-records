import { useCallback, useState } from 'react';
import { requestAccountDeletion, type FamilyApi } from '@fhr/core';
import { DeleteAccountScreen, type DeleteResult, type DeleteStep } from './DeleteAccountScreen.tsx';

/** CN-7 on the phone: the steps of "Delete my account". The server decides (the dates, who may ask); the app only reacts, and wipes the local cache and signs out here only after the server said yes.
 *  In Calm Mode there are two checks, in plain words. */
export function DeleteFlow({ family, token, calm, signOutHere, wipeCache, onDeleted, onDownloadFirst, onTransfer, onOpenPeople, onBack, page }: {
  family: FamilyApi; token: () => Promise<string>; calm: boolean; signOutHere: () => Promise<void>; wipeCache: () => Promise<void>;
  onDeleted: (r: DeleteResult) => void; onDownloadFirst: () => void; onTransfer: () => void; onOpenPeople: () => void; onBack: () => void; /** The page it was opened from, for the words beside Back. */ page?: string;
}) {
  const [step, setStep] = useState<DeleteStep>('explain');
  const [count, setCount] = useState(0);

  const send = useCallback(async () => {
    setStep('working');
    const r = await requestAccountDeletion({ request: async (channel) => family.requestDeletion(await token(), channel), status: async () => family.deletionStatus(await token()), signOutHere, wipeCache }, 'app');
    if (r.ok) { onDeleted({ requestedAt: r.requestedAt, cancelUntil: r.cancelUntil, deleteBy: r.deleteBy, backupsGoneBy: r.backupsGoneBy }); return; }
    if (r.code === 'managed_profiles_remain') { setCount(r.count); setStep('managed'); }
    else setStep(r.code === 'owner_must_transfer' ? 'owner' : r.code === 'offline' ? 'offline' : 'error');
  }, [family, token, signOutHere, wipeCache, onDeleted]);

  return (
    <DeleteAccountScreen
      step={step} count={count} page={page}
      onDownloadFirst={onDownloadFirst}
      onStart={() => setStep('confirm')}
      onKeep={() => { if (step === 'explain') onBack(); else setStep('explain'); }}
      onConfirm={() => { if (calm) setStep('confirm_last'); else void send(); }}
      onConfirmLast={() => void send()}
      onTransfer={onTransfer}
      onOpenPeople={onOpenPeople}
      onLeave={onBack}
      onDone={() => {}}
      onRetry={() => setStep('explain')}
    />
  );
}
