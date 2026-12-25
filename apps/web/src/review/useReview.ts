import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { REVIEW_CONFIG, createReview, countsSending, log, type ReviewStore } from '@fhr/core';
import { countAnswered } from './access.ts';
import { reviewApi } from './api.ts';

/** One review store for the screens of one visit; the held answer is sent when the visit ends, the page is hidden or it is closed. */
export function useReviewStore(token: () => Promise<string | null>): ReviewStore {
  const store = useMemo(() => createReview({
    api: reviewApi, token, durationMs: () => REVIEW_CONFIG.snackbarMs.web, keepaliveOnLeave: true,
    onAccepted: (personId, answer) => countAnswered(personId, answer),
    onCode: (c) => { if (c === 'review_load_failed') log('review_load_failed'); else if (c === 'review_save_failed') log('review_save_failed'); },
  }), [token]);
  const first = useRef(true);
  useEffect(() => {
    const hide = () => { void store.background(); };
    const vis = () => { if (document.visibilityState === 'hidden') hide(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', hide);
    window.addEventListener('beforeunload', hide); // Firefox and Safari: the write starts before the page is torn down
    first.current = false;
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', hide); window.removeEventListener('beforeunload', hide); void store.leave(); countsSending.track(store.unsent()); store.clear(); };
  }, [store]);
  return store;
}
export const useReviewState = (store: ReviewStore) => useSyncExternalStore(store.subscribe, store.state, store.state);
