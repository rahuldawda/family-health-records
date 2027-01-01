import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { choosablePeople, reviewStateFor, type FamilyApi, type PersonChoiceController } from '@fhr/core';
import { useOptionalPersonChoice } from '../person/usePersonChoice.ts';
import type { ScreenName } from '../secure-screens.ts';
import { useUnsavedWork } from '../unsaved-work.ts';
import { mayAnswer, reviewTarget, useReviewAccess } from './access.ts';
import { reviewApi } from './api.ts';
import { CheckValue } from './CheckValue.tsx';
import { createPictures } from './pictures.ts';
import { ReportChecked } from './ReportChecked.tsx';
import { UnreadableRow } from './UnreadableRow.tsx';
import { useReviewState, useReviewStore } from './useReview.ts';
import { ValuesToCheck } from './ValuesToCheck.tsx';

export interface ReviewHostProps {
  choice?: PersonChoiceController; token: () => Promise<string | null>; online: boolean; family: FamilyApi; footer: ReactNode;
  /** Tells the app which of the four secure screens is showing. */
  onScreen: (s: ScreenName) => void;
  /** "See Trends" and "Done": where VR-1 was opened from, and TR-1 for the same person. */
  onSeeTrends: () => void; onClose: () => void;
  /** The app's Back handler asks this first: true when the review took the press (a step back inside it). */
  backRef?: { current: (() => boolean) | null };
  /** The screen was a value screen before a lock: start again at the first value still waiting (the queue is the place). */
  resume?: boolean;
}

/** The review's screens for the chosen person, one value per screen: VR-1 Values to check, VR-2 Check this value, VR-3 as a sheet on it, VR-4 Unreadable row, VR-5 Report checked. */
export function ReviewHost(p: ReviewHostProps) {
  const store = useReviewStore(p.token);
  const read = useReviewState(store);
  useUnsavedWork(read.snackbar?.undo === true); // an answer still waiting with "Undo": another screen would send it and take the Undo away
  const pc = useOptionalPersonChoice(p.choice);
  const role = useReviewAccess(p.family, p.token);
  const pictures = useMemo(() => createPictures(reviewApi, p.token), [p.token]);
  useEffect(() => () => { void pictures.dispose(); }, [pictures]);
  const [target] = useState(reviewTarget);
  const personId = target.personId ?? (p.choice && pc?.status === 'ready' ? p.choice.resolve('home').personId : null);
  const state = reviewStateFor(read, personId);
  const people = pc ? choosablePeople(pc.people) : [];
  const person = people.find((x) => x.id === personId);
  const personName = person ? person.name : null;
  const forName = person?.name ?? '';

  useEffect(() => { if (personId) void store.load(personId); }, [personId, store]);
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && personId && (state.status === 'error' || state.status === 'offline')) void store.retry();
  }, [p.online, personId, state.status, store]);
  const started = useRef(false);
  const [resume] = useState(p.resume === true);
  useEffect(() => {
    if (state.status === 'ready' && !started.current && (target.documentId || resume)) { started.current = true; store.start(target.documentId ?? undefined); }
  }, [state.status, store, target.documentId, resume]);

  const current = state.currentId ? state.visit.find((v) => v.id === state.currentId) ?? null : null;
  const screen: ScreenName = state.view === 'rest' && state.rest ? 'reportChecked' : (state.view === 'check' || state.view === 'unreadable') && current ? (state.view === 'unreadable' && person && mayAnswer(person.id) ? 'unreadableRow' : 'checkValue') : 'valuesToCheck';
  const { onScreen } = p;
  useEffect(() => { onScreen(screen); }, [screen, onScreen]);
  // A slow save can end after the review was left another way (Back again, a tab): the close it was waiting to make is then nobody's (OD-046)
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  const leaveThen = (go: () => void) => () => { const then = () => { if (!gone.current) go(); }; void store.leave().then(then, then); };
  // the system Back: a value goes back to the list (the held answer is sent first), the list goes back to where it was opened
  const { backRef, onClose } = p;
  useEffect(() => {
    if (!backRef) return;
    backRef.current = () => { if (state.view !== 'list') { void store.back(); return true; }
      // OD-046: an answer still held goes first, as with the Back on the screen, so that Home is drawn with the count the server has
      if (store.held()) { const then = () => { if (!gone.current) onClose(); }; void store.leave().then(then, then); return true; }
      return false; };
    return () => { backRef.current = null; };
  }, [backRef, state.view, store, onClose]);

  const canAnswer = person !== undefined && role !== 'loading' && role !== null && mayAnswer(person.id);
  if (!personId || state.status === 'idle') return <ValuesToCheck state={{ ...state, status: 'loading' }} store={store} personName={personName} forName={forName} canAnswer={false} online={p.online} onBack={leaveThen(p.onClose)} onDone={leaveThen(p.onClose)} onSeeTrends={leaveThen(p.onSeeTrends)} footer={p.footer} />;
  if (state.view === 'rest' && state.rest) return <ReportChecked state={state} store={store} footer={p.footer} />;
  if ((state.view === 'check' || state.view === 'unreadable') && current) {
    const common = { state, store, pictures, value: current, docDate: current.documentId ? state.docDates[current.documentId] ?? null : null, personName, forName, canAnswer, online: p.online, footer: p.footer, onBack: () => { void store.back(); } };
    return state.view === 'unreadable' && canAnswer ? <UnreadableRow key={current.id} {...common} /> : <CheckValue key={current.id} {...common} />;
  }
  return <ValuesToCheck state={state} store={store} personName={personName} forName={forName} canAnswer={canAnswer} online={p.online} onBack={leaveThen(p.onClose)} onDone={leaveThen(p.onClose)} onSeeTrends={leaveThen(p.onSeeTrends)} footer={p.footer} />;
}
