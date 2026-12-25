import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { createReview, countsSending, log, REVIEW_CONFIG, type ReviewStore } from '@fhr/core';
import { useSnackbarMs } from '../kit.tsx';
import { countAnswered } from './access.ts';
import { reviewApi } from './api.ts';

// The store of the open review, so a sign-out can send the held answer first (the session must still be alive) and a lock or sign-out can drop it.
let current: ReviewStore | null = null;
// how long the snackbar stays (8 s, 15 s with TalkBack on): read when an answer is held, so a reader that turns on later is honoured
let readerMs = 8000;
/** The session ended some other way (removed, unauthorized, account deletion): nothing held is sent. */
export function dropReviewHold(): void { current?.endSession(); }
export async function flushReviewForSignOut(): Promise<void> { const s = current; if (s) await s.signOut(); }

/** One review store for the screens of one visit. The held answer is sent when the snackbar ends, on leaving, and at once when the app goes to the background. */
export function useReviewStore(token: () => Promise<string | null>): ReviewStore {
  const ms = useSnackbarMs();
  useEffect(() => { readerMs = ms; }, [ms]);
  const store = useMemo(() => createReview({
    api: reviewApi, token, durationMs: () => (readerMs > REVIEW_CONFIG.snackbarMs.android ? REVIEW_CONFIG.snackbarMs.androidScreenReader : REVIEW_CONFIG.snackbarMs.android),
    onAccepted: (personId, answer) => countAnswered(personId, answer),
    onCode: (c) => { if (c === 'review_load_failed') log('review_load_failed'); else if (c === 'review_save_failed') log('review_save_failed'); },
  }), [token]);
  useEffect(() => {
    current = store;
    const sub = AppState.addEventListener('change', (s) => { if (s === 'background' || s === 'inactive') void store.background(); });
    return () => { sub.remove(); if (current === store) current = null; void store.leave(); countsSending.track(store.unsent()); store.clear(); };
  }, [store]);
  return store;
}
export const useReviewState = (store: ReviewStore) => useSyncExternalStore(store.subscribe, store.state, store.state);
