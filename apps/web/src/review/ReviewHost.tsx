import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { choosablePeople, reviewStateFor, type FamilyApi, type PersonChoiceController, type ReviewState, type ReviewStore } from '@fhr/core';
import { navigate, reviewValueIdOf } from '../router.ts';
import { useOptionalPersonChoice } from '../person/usePersonChoice.ts';
import { askHomeTitleFocus } from '../home/title-focus.ts';
import { mayAnswer, reviewTarget, useReviewAccess } from './access.ts';
import { reviewReportIdOf, reviewReportPath } from './check/address.ts';
import { CheckHost } from './check/CheckHost.tsx';
import { CheckValue } from './CheckValue.tsx';
import { createPictures, type Pictures } from './pictures.ts';
import { ReportChecked } from './ReportChecked.tsx';
import { UnreadableRow } from './UnreadableRow.tsx';
import { useReviewState, useReviewStore } from './useReview.ts';
import { ValuesToCheck } from './ValuesToCheck.tsx';
import { reviewApi } from './api.ts';
import { LiveStatus } from './Notices.tsx';

const LIST = '/values-to-check';

/** The window's size, read again whenever it changes, so the wide layout appears when the window widens. */
function useWindowSize(): { w: number; h: number } {
  const [s, setS] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => { const on = () => setS({ w: window.innerWidth, h: window.innerHeight }); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  return s;
}

function usePath(): string {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const on = () => setPath(location.pathname);
    window.addEventListener('popstate', on);
    window.addEventListener('fhr:navigate', on);
    return () => { window.removeEventListener('popstate', on); window.removeEventListener('fhr:navigate', on); };
  }, []);
  return path;
}

export interface ReviewHostProps {
  look: 'standard' | 'calm'; choice?: PersonChoiceController; token: () => Promise<string | null>; online: boolean; family: FamilyApi; footer: ReactNode;
  /** "See Trends" and "Done": where VR-1 was opened from, and TR-1 for the same person. */
  onSeeTrends: () => void; onClose: () => void;
}

/**
 * Every screen of the review opens at its top: the picture of the paper is above the answers, and a kept scroll position would hide it.
 * The browser's own restoring is off while the review shows, or Back would put the list part-way down again. The titles and the progress line
 * take focus without scrolling.
 */
function useOpensAtTop(view: ReviewState['view'], valueId: string | null): void {
  useEffect(() => { history.scrollRestoration = 'manual'; return () => { history.scrollRestoration = 'auto'; }; }, []);
  useEffect(() => { window.scrollTo?.(0, 0); }, [view, valueId]);
}

/**
 * The review's route. `/values-to-check/report/<id>` is the page that checks a whole report (STORY-127); everything else is VR-1 to VR-5 for the chosen person, one value per screen. The address holds ids only. Both use
 * the same pictures, so going from one to the other fetches no report again.
 */
export function ReviewHost(p: ReviewHostProps) {
  const pictures = useMemo(() => createPictures(reviewApi, p.token), [p.token]);
  useEffect(() => () => pictures.dispose(), [pictures]);
  const reportId = reviewReportIdOf(usePath());
  const visit = useMemo(() => createVisit(), []);
  useEffect(() => { if (reportId) visit.arrive(); }, [reportId, visit]);
  if (reportId) return <CheckHost key={reportId} documentId={reportId} pictures={pictures} token={p.token} online={p.online} family={p.family} look={p.look} footer={p.footer} onClose={() => { if (visit.backToList()) history.back(); else p.onClose(); }} />;
  return <ReviewPages {...p} pictures={pictures} visit={visit} />;
}

/** What one visit of the review remembers: whether a page of it was shown (the list may then stay), and whether the report's page was opened from the list (its Back then goes there). */
function createVisit() {
  let arrived = false; let fromList = false;
  return { arrived: () => arrived, arrive: () => { arrived = true; }, leftList: () => { fromList = true; }, backToList: (): boolean => { const was = fromList; fromList = false; return was; } };
}
type PagesProps = ReviewHostProps & { pictures: Pictures; visit: ReturnType<typeof createVisit> };
function ReviewPages(p: PagesProps) {
  return <main className="review-main" tabIndex={-1}><ReviewBody {...p} /></main>;
}

function ReviewBody(p: PagesProps) {
  const store = useReviewStore(p.token);
  const state = useReviewState(store);
  return <><LiveStatus state={state} /><ReviewScreens {...p} store={store} state={state} /></>;
}

function ReviewScreens(p: PagesProps & { store: ReviewStore; state: ReviewState }) {
  const { store } = p;
  // the held answer is written before the next screen reads the counts (the Home card)
  // a slow save can end after the review was left another way (Back again, a tab): the close it was waiting to make is then nobody's (OD-046)
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  const leaveThen = (go: () => void) => () => { const then = () => { if (!gone.current) go(); }; void store.leave().then(then, then); };
  const pc = useOptionalPersonChoice(p.choice);
  const role = useReviewAccess(p.family, p.token);
  const { w: win, h: winHeight } = useWindowSize();
  const { pictures } = p;
  const path = usePath();
  const addressId = reviewValueIdOf(path);
  const [target] = useState(reviewTarget);

  const personId = target.personId ?? (p.choice && pc?.status === 'ready' ? p.choice.resolve('home').personId : null);
  const state = reviewStateFor(p.state, personId);
  useOpensAtTop(state.view, state.currentId);
  const people = pc ? choosablePeople(pc.people) : [];
  const person = people.find((x) => x.id === personId);
  const personName = person ? person.name : null;
  const forName = person?.name ?? '';
  // the side-by-side page needs a window 1280 wide and 800 high; shorter windows keep the strip, which is the same screen in one column
  const wide = p.look === 'standard' && win >= 1280 && winHeight >= 800;
  const calm = p.look === 'calm';

  // read the queue when the person is known, and again when the connection returns after a failed read
  useEffect(() => { if (personId) void store.load(personId); }, [personId, store]);
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && personId && (state.status === 'error' || state.status === 'offline')) void store.retry();
  }, [p.online, personId, state.status, store]);

  // An address naming a value that is not this person's (another's, unknown or not readable: all the same) goes to Home, without a word and without asking whose it is.
  const foreign = !!addressId && state.status === 'ready' && state.personId === personId && !store.knows(addressId);
  useEffect(() => { if (!foreign) return; if (p.look === 'standard') askHomeTitleFocus(); navigate('/', true); }, [foreign, p.look]);

  // "Check them" opens the page of the report (STORY-127) for someone who may answer: the one it was pressed on, or the only one that waits. With several, the list comes first.
  const { visit } = p;
  const { reports } = state.queue;
  const only = !addressId && !visit.arrived() && target.personId !== null && state.status === 'ready' && state.personId === personId ? target.documentId ?? (reports.length === 1 ? reports[0]!.documentId : null) : null;
  const toReport = only !== null && person !== undefined && role !== 'loading' && role !== null && mayAnswer(person.id);
  useEffect(() => { if (toReport && only) navigate(reviewReportPath(only), true); }, [toReport, only]);
  const waitForRole = only !== null && (role === 'loading' || person === undefined || toReport);

  // an address with a value id opens that value once the queue is read (a Viewer's direct route too)
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (state.status !== 'ready' || foreign || waitForRole) return;
    const first = !visit.arrived();
    visit.arrive();
    if (addressId && opened.current !== addressId) { opened.current = addressId; if (state.currentId !== addressId) store.openById(addressId); return; } // the address follows the screen: a value already open is not opened again (that would clear what it says)
    if (!addressId && first && target.documentId && opened.current !== `doc:${target.documentId}`) { opened.current = `doc:${target.documentId}`; store.start(target.documentId); }
  }, [state.status, addressId, store, target.documentId, state.currentId, foreign, waitForRole, visit]);

  // keep the address in step with the screen: ids only; stepping into a value is a new history entry, moving between values replaces it
  useEffect(() => {
    if (state.status !== 'ready' || foreign) return;
    const onValue = (state.view === 'check' || state.view === 'unreadable') && state.currentId;
    const want = onValue ? `${LIST}/${state.currentId}` : LIST;
    if (location.pathname === want) return;
    if (addressId && onValue) { navigate(want, true); return; }
    if (!addressId && onValue) { navigate(want); return; }
    if (addressId && !onValue && state.view === 'list' && opened.current === addressId) navigate(LIST, true);
    else if (addressId && !onValue) navigate(LIST, true);
  }, [state.status, state.view, state.currentId]); // eslint-disable-line react-hooks/exhaustive-deps
  // browser Back from a value to the list
  useEffect(() => {
    if (state.status === 'ready' && !addressId && (state.view === 'check' || state.view === 'unreadable') && location.pathname === LIST) void store.back();
  }, [addressId, state.status, state.view, store]);

  const current = state.currentId ? state.visit.find((v) => v.id === state.currentId) ?? null : null;
  const canAnswer = person !== undefined && role !== 'loading' && role !== null && mayAnswer(person.id);
  const back = useCallback(() => { if (history.length > 1 && addressId) history.back(); else void store.back(); }, [addressId, store]);

  if (!personId || state.status === 'idle' || foreign || waitForRole) return <ValuesToCheck state={{ ...state, status: 'loading' }} store={store} personName={personName} forName={forName} canAnswer={false} online={p.online} calm={calm} onBack={leaveThen(p.onClose)} onDone={leaveThen(p.onClose)} onSeeTrends={leaveThen(p.onSeeTrends)} footer={p.footer} />;
  if (state.view === 'rest' && state.rest) return <ReportChecked state={state} store={store} footer={p.footer} />;
  if ((state.view === 'check' || state.view === 'unreadable') && current) {
    const common = { state, store, pictures, value: current, docDate: current.documentId ? state.docDates[current.documentId] ?? null : null, personName, forName, canAnswer, online: p.online, wide, calm, footer: p.footer, onBack: back };
    return state.view === 'unreadable' && canAnswer ? <UnreadableRow key={current.id} {...common} /> : <CheckValue key={current.id} {...common} />;
  }
  return <ValuesToCheck state={state} store={store} personName={personName} forName={forName} canAnswer={canAnswer} online={p.online} calm={calm} onBack={leaveThen(p.onClose)} onDone={leaveThen(p.onClose)} onSeeTrends={leaveThen(p.onSeeTrends)} footer={p.footer}
    {...(canAnswer ? { onOpenReport: (id: string) => { visit.leftList(); navigate(reviewReportPath(id)); } } : {})} />;
}
