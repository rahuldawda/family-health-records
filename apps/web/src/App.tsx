import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CONSENT_VERSIONS, accountEmailFromToken, accountIdFromToken, afterKeep, agreeAgain, keepDeletedAccount, saveAboutReadBack, afterSignIn, createPersonChoice, createUiMode, personChoicePort, clearInvite, joinWithInvite, noInvite, openInvite, retryInvite, withPreview, type InviteState, parsePastedInvite, signInWithGoogle,
  type AuthPort, type Backend, type DisclaimerAck, type FamilyApi, type SummaryApi, type SummaryRead, type createExportSource, todayInIndia, type ConsentRecord, type ConsentResult, type GooglePort, type JoinStatus, type SessionManager, createAgreeAgainCheck, type AgreeAgainCheck, type AgreeAgainResult,
} from '@fhr/core';
import { AboutYouScreen } from './AboutYouScreen.tsx';
import { AppNav } from './AppNav.tsx';
import { FamilyFlow, clearKnownNames } from './FamilyFlow.tsx';
import { webJoinPorts } from './join-ports.ts';
import { useFamilyRole } from './useFamilyRole.ts';
import { useOnline } from './useOnline.ts';
import { CalmHost } from './CalmHost.tsx';
import { CalmSide, type CalmTabName } from './CalmShell.tsx';
import type { SidebarAccount } from './Sidebar.tsx';
import { useCompactPages, useLaptop } from './sidebar-state.ts';
import { useLookPick } from './useLookPick.ts';
import { LookChoiceScreen } from './LookChoiceScreen.tsx';
import { MoreScreen } from './MoreScreen.tsx';
import { UpdateNeededScreen } from './UpdateNeededScreen.tsx';
import { JoinOutdatedScreen } from './JoinOutdatedScreen.tsx';
import { ConsentFlowScreen } from './ConsentFlowScreen.tsx';
import { DeleteAccountScreen, type DeleteResult } from './DeleteAccountScreen.tsx';
import { DeleteFlow } from './DeleteFlow.tsx';
import { DeletionPendingScreen } from './DeletionPendingScreen.tsx';
import { ExportPage } from './ExportPage.tsx';
import { useExportRunning } from './export-run.ts';
import { loadRole } from './role.ts';
import { ConsentSettings } from './ConsentSettings.tsx';
import { PageTitle, useTopOfPage } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';
import { HomeScreen } from './HomeScreen.tsx';
import { TrendsPage } from './trends/TrendsPage.tsx';
import { ReviewHost } from './review/ReviewHost.tsx';
import { clearReviewAccess, closeReview, useReviewAccess } from './review/access.ts';
import { UploadHost } from './upload/UploadHost.tsx';
import { InviteOnlyScreen } from './InviteOnlyScreen.tsx';
import { InviteProblemScreen, InviteScreen, type InvitePreview, type ProblemKind } from './InviteScreens.tsx';
import { portFromReturn, type GoogleReturn, type Intent } from './google-redirect.ts';
import { DeleteAccountPage, PolicyPage } from './PublicPages.tsx';
import { EmergencyFlow } from './emergency/EmergencyFlow.tsx';
import { DisclaimerFooter } from './DisclaimerFooter.tsx';
import { AboutScreen } from './disclaimer/index.ts';
import { DisclaimerStep } from './disclaimer/index.ts';
import { Disclaimer } from './look/Disclaimer.tsx';
import { reviewReportIdOf } from './review/check/address.ts';
import { LaptopSettings } from './LaptopSettings.tsx';
import { LICENCES } from './disclaimer/licences.generated.ts';
import { emergencyIdOf, navigate, navigatePast, personIdOf, reportIdOf, reportAddOf, reportPageOf, hasInAppHistory, setLeaveHold, useRoute } from './router.ts';
import { ReportHost } from './reports/ReportHost.tsx';
import { AddValueHost } from './reports/AddValueHost.tsx';
import { ReportPageHost } from './reports/ReportPageHost.tsx';
import { endReportVisit, leaveReportVisit } from './reports/visit.ts';
import { stopDownloads } from './reports/save-report.ts';
import { forgetReport } from './reports/hooks.ts';
import { ReportsTab } from './reports/ReportsTab.tsx';
import { SettingsScreen } from './SettingsScreen.tsx';
import { SummaryProvider, type SummaryPage } from './summary/SummaryProvider.tsx';
import { SeeOnReport } from './reports/SeeOnReport.tsx';
import { summaryReader } from './summary/summary-read.ts';
import { resetTrendHop } from './summary/trend-entry.ts';
import { SignInScreen, type SignInStatus } from './SignInScreen.tsx';
import type { DataRow } from './YourData.tsx';
import { OwnerExit } from './OwnerExit.tsx';

export interface Services {
  backend: Backend;
  family: FamilyApi;
  /** S5-B8 (STORY-028): the Home summary's read. Without it Home draws no summary. */
  summary?: SummaryApi;
  /** STORY-087: the reads, signed links and file download of the data export. */
  exportSource: (scope: 'mine' | 'family') => ReturnType<typeof createExportSource>;
  manager: SessionManager;
  /** S5-B5: the disclaimer step's check, queue and send (the rules are core's). */
  disclaimer: DisclaimerAck;
  google: { forIntent(i: Intent): GooglePort };
  /** The invite token read from the address on load (already removed from the address bar), or null. */
  initialInviteToken: string | null;
  /** Set when the page has just come back from Google's redirect. */
  googleReturn: GoogleReturn | null;
  origin: string;
}

type Auth = 'loading' | 'in' | 'out' | 'again';
/** The disclaimer step (S5-B5): not asked yet, being decided, due (with the state of its save), or settled. */
type Disc = { k: 'idle' } | { k: 'checking' } | { k: 'needed'; status: 'idle' | 'saving' | 'failed' } | { k: 'done' };
type Preview = { kind: 'loading' } | { kind: 'ok'; preview: InvitePreview } | { kind: 'failed' } | { kind: 'unusable' };
const TEXT_VERSIONS = { privacy_notice: CONSENT_VERSIONS.privacy_notice, family_visibility: CONSENT_VERSIONS.family_visibility };

/** Wires core logic to the screens. No decisions of its own: the flows are in @fhr/core. */
export function App({ s }: { s: Services }) {
  const { t } = useTranslation();
  const route = useRoute();
  const online = useOnline();
  const [auth, setAuth] = useState<Auth>('loading');
  // signed out (or the session ended): the review's worker, with any report it held, ends and the role is forgotten
  useEffect(() => { if (auth !== 'in' && auth !== 'loading') clearReviewAccess(); }, [auth]);
  useEffect(() => { if (auth !== 'in' && auth !== 'loading') endReportVisit(); }, [auth]);
  // the file of a report is held only while the person is in that report (S5-B10, security plan R3.1)
  useEffect(() => { leaveReportVisit(route === 'report' ? reportIdOf(location.pathname) : route === 'reportPage' ? reportPageOf(location.pathname)?.documentId ?? reportAddOf(location.pathname) : null); });
  const [status, setStatus] = useState<SignInStatus>('idle');
  const [inviteOnly, setInviteOnly] = useState(false);
  // Every opened link and every retry is a new `seq`; a preview is never reused across links, even for the same token.
  const [invite, setInvite] = useState<InviteState>(() => (s.initialInviteToken ? openInvite(noInvite, s.initialInviteToken) : noInvite));
  const inviteToken = invite.token;
  const preview: Preview = invite.value ?? { kind: 'loading' };
  const [consentOpen, setConsentOpen] = useState(false);
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState<'offline' | 'failed' | null>(null);
  const [joinOutdated, setJoinOutdated] = useState(false);
  const [problem, setProblem] = useState<ProblemKind | null>(null);
  const [resuming, setResuming] = useState(false);
  // After a Google redirect that fails, the consent the person already gave is kept, so they do not repeat the four steps.
  const [savedConsent, setSavedConsent] = useState<ConsentResult | null>(null);

  // FS-1 gate (STORY-100): a signed-in person whose age is not confirmed meets "About you" before anything else; if the check fails they stay on a waiting
  // page with a retry. Nothing of the family is drawn until it is done.
  type Gate = { k: 'checking' } | { k: 'failed' } | { k: 'ok' } | { k: 'form'; name: string; date?: { day: string; month: string; year: string }; handover: boolean; status: 'idle' | 'saving' | 'failed' | 'unsure' } | { k: 'under_18' } | { k: 'reconsent'; familyCanSee: boolean; withdrewBefore: boolean; kept: boolean; busy: boolean; error: 'unsure' | 'failed' | null; seq: number } | { k: 'update'; familyCanSee: boolean } | { k: 'deletion'; keep: 'idle' | 'busy' | 'failed' | 'offline'; canKeep: boolean; deleteBy: string; cancelUntil: string; backupsGoneBy: string };
  const [gate, setGate] = useState<Gate>({ k: 'checking' });
  const [gateTry, setGateTry] = useState(0);
  const keeping = useRef(false);
  // The confirmation of a request just made: the person is signed out, and this is shown until OK (STORY-088 AC9, AC11).
  const [deleted, setDeleted] = useState<DeleteResult | null>(null);
  useEffect(() => {
    // A new sign-in starts the check again; the refusal screen is kept until its OK.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (auth !== 'in') { setGate((g) => (g.k === 'under_18' ? g : { k: 'checking' })); return; }
    let live = true;
    void (async () => {
      const token = await s.manager.getAccessToken();
      // A deletion request under way comes first (STORY-088 AC12): nothing of the family is drawn, and a status that cannot be read never opens the family.
      const st = token ? await s.family.deletionStatus(token) : null;
      if (!live) return;
      const after = afterSignIn(st);
      if (after === 'retry') { setGate({ k: 'failed' }); return; }
      if (after !== 'family' && st) { setGate({ k: 'deletion', keep: 'idle', canKeep: after === 'pending', deleteBy: st.delete_by ?? '', cancelUntil: st.cancel_until ?? '', backupsGoneBy: st.backups_gone_by ?? '' }); return; }
      const r = token ? await s.family.getAboutYou(token) : null;
      if (!live) return;
      if (!r || !r.ok) { setGate({ k: 'failed' }); return; }
      if (r.about.confirmed) {
        // STORY-110 AC1: asked before Home. A check that fails (an error, or no answer in time) opens the app as it does offline; it records nothing and is made again later.
        const check = createAgreeAgainCheck({ read: async () => { const tk = await s.manager.getAccessToken(); return tk ? s.family.consentState(tk) : null; } });
        agreeCheck.current = check;
        const c = await check.start();
        if (!live) return;
        if (c && c.decision !== 'none') showAgreeAgain(c);
        else setGate({ k: 'ok' });
        return;
      }
      const parts = r.about.dateOfBirth ? r.about.dateOfBirth.split('-') : null;
      setGate({ k: 'form', name: r.about.fullName, handover: parts !== null, status: 'idle', date: parts ? { day: String(Number(parts[2])), month: String(Number(parts[1])), year: parts[0] ?? '' } : undefined });
    })();
    return () => { live = false; };
  }, [auth, gateTry, s]);
  const agreeCheck = useRef<AgreeAgainCheck | null>(null);
  const [askLater, setAskLater] = useState<AgreeAgainResult | null>(null);
  // STORY-110 AC12: download or delete opened from "agree again" or "needs an update". The person has agreed to nothing and comes back to the same screen.
  const [aside, setAside] = useState<'download' | 'delete' | 'download-first' | 'transfer' | 'people' | null>(null);
  useTopOfPage(aside, aside === null); // download, delete, transfer and the people list open at their top
  const [dataRow, setDataRow] = useState<DataRow | null>(null);
  const clearDataRow = useCallback(() => setDataRow(null), []);
  // AC15, AC16: what the person did from here on the way to deleting, said on the screen they come back to.
  const [newOwner, setNewOwner] = useState<string | null>(null);
  const [canDelete, setCanDelete] = useState(false);
  const [uploading, setUploading] = useState(false);
  // Nothing is waited for in here: the session that asked is still the one on the screen, so its step is never set up for the next one.
  function showAgreeAgain(c: AgreeAgainResult) {
    if (c.decision === 'update') { setGate({ k: 'update', familyCanSee: c.familyCanSee }); return; }
    setGate({ k: 'reconsent', familyCanSee: c.familyCanSee, withdrewBefore: c.withdrewBefore, kept: false, busy: false, error: null, seq: 0 });
  }
  // After a failed check: again when the page comes back to the front or the connection returns (at most once a minute, core).
  useEffect(() => {
    if (auth !== 'in' || gate.k !== 'ok') return;
    const again = () => {
      const check = agreeCheck.current;
      // a late answer counts only for the session that asked, never for the next person who signs in here
      if (document.visibilityState !== 'hidden') void check?.recheck().then((c) => { if (c && c.decision !== 'none' && agreeCheck.current === check) setAskLater(c); });
    };
    window.addEventListener('online', again); window.addEventListener('focus', again); document.addEventListener('visibilitychange', again);
    return () => { window.removeEventListener('online', again); window.removeEventListener('focus', again); document.removeEventListener('visibilitychange', again); };
  }, [auth, gate.k]);
  // Never over an unfinished upload or form (AC1): it waits for Home with no report being added.
  useEffect(() => {
    if (!askLater || auth !== 'in' || gate.k !== 'ok' || route !== 'home' || uploading) return;
    setAskLater(null); // eslint-disable-line react-hooks/set-state-in-effect
    showAgreeAgain(askLater);
  }, [askLater, auth, gate.k, route, uploading]);
  useEffect(() => { if (auth !== 'in') { agreeCheck.current = null; setAskLater(null); setAside(null); setDataRow(null); setNewOwner(null); setCanDelete(false); } }, [auth]); // eslint-disable-line react-hooks/set-state-in-effect
  // S5-B5 (STORY-090 AC2): after FS-1 and before Home, a person with no current acknowledgement meets "Please read". Anything the app cannot tell shows the step: it never skips and never blocks.
  const [disc, setDisc] = useState<Disc>({ k: 'idle' });
  const discRun = useRef(0);
  useEffect(() => {
    if (auth !== 'in') { discRun.current++; setDisc((d) => (d.k === 'idle' ? d : { k: 'idle' })); return; } // eslint-disable-line react-hooks/set-state-in-effect
    if (gate.k !== 'ok' || disc.k !== 'idle') return;
    const run = ++discRun.current;
    setDisc({ k: 'checking' });
    void (async () => {
      const token = await s.manager.getAccessToken();
      const me = token ? accountIdFromToken(token) : null;
      const r = me ? await s.disclaimer.check(me) : { needed: true };
      if (run === discRun.current) setDisc(r.needed ? { k: 'needed', status: 'idle' } : { k: 'done' });
    })();
  }, [auth, gate.k, disc.k, s]);
  // A queued acknowledgement is sent when the connection returns.
  useEffect(() => {
    if (auth !== 'in' || !online) return;
    void (async () => { const token = await s.manager.getAccessToken(); const me = token ? accountIdFromToken(token) : null; if (me) await s.disclaimer.flush(me); })();
  }, [auth, online, s]);
  async function understand() {
    if (disc.k !== 'needed' || disc.status === 'saving') return;
    const run = discRun.current;
    setDisc({ k: 'needed', status: 'saving' });
    const token = await s.manager.getAccessToken();
    const me = token ? accountIdFromToken(token) : null;
    const r = me ? await s.disclaimer.acknowledge(me) : 'failed';
    if (run === discRun.current) setDisc(r === 'done' ? { k: 'done' } : { k: 'needed', status: 'failed' });
  }
  async function saveAbout(v: { full_name: string; date_of_birth: string }) {
    setGate((g) => (g.k === 'form' ? { ...g, status: 'saving' } : g));
    const token = await s.manager.getAccessToken();
    const r = token ? await saveAboutReadBack(s.family, token, v) : null;
    if (r && r.ok && r.status === 'saved') { setGate({ k: 'ok' }); return; }
    if (r && r.ok) {
      // Under 18: the server has already deleted the account. Clear the sign-in in the browser first, then draw the refusal (nothing typed is kept).
      await s.manager.signOut(); clearKnownNames(); resetTrendHop();
      setGate({ k: 'under_18' }); setAuth('out'); setInvite(clearInvite);
      return;
    }
    // the account no longer exists (a lost answer): signed out, with no claim why
    if (r && !r.ok && r.code === 'gone') { await signOut(); setAuth('again'); setGate({ k: 'checking' }); return; }
    if (r && !r.ok && r.code === 'already_saved') { setGate({ k: 'ok' }); return; }
    setGate((g) => (g.k === 'form' ? { ...g, status: r && !r.ok && r.code === 'unread' ? 'unsure' : 'failed' } : g));
  }

  // The look of the app (STORY-072): one controller per sign-in; the layout is applied in place, with no reload, by setting data-ui-mode on <html>.
  const newUiMode = useCallback(() => createUiMode({
    async read() {
      const token = await s.manager.getAccessToken();
      const me = token ? accountIdFromToken(token) : null;
      return token && me ? s.family.readUiMode(token, me) : null;
    },
    async write(mode) {
      const token = await s.manager.getAccessToken();
      return token ? s.family.writeUiMode(token, mode) : false;
    },
  }), [s]);
  const [ui, setUi] = useState(newUiMode);
  const look = useSyncExternalStore(ui.subscribe, ui.state);
  const exportRunning = useExportRunning();
  const [pick, setPick] = useLookPick(ui, route === 'settingsLook');
  useEffect(() => { document.documentElement.dataset.uiMode = look.mode; }, [look.mode]);
  // STORY-128: laptop sizes for the Standard look, only inside the app: signing in, the consent and first pages and the public pages keep the large ones
  const laptop = useLaptop();
  // the Standard look (STORY-133) on a laptop, and on a phone, where a bar at the bottom takes the place of the sidebar
  const phone = !laptop && look.mode === 'standard';
  const inside = auth === 'in' && gate.k === 'ok' && disc.k === 'done' && aside === null && route !== 'privacy' && route !== 'deleteAccount';
  useCompactPages(laptop && look.mode === 'standard' && inside, phone && inside);
  useEffect(() => {
    if (gate.k === 'ok' || gate.k === 'reconsent' || gate.k === 'update') void ui.load(); // the consent screens come in the look the person chose (STORY-110 AC1)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else if (gate.k === 'checking') setUi((u) => (u.state().status === 'loading' ? u : newUiMode()));
  }, [gate.k, ui, newUiMode]);
  // A save that did not go through is tried again when the connection returns, and every 15 seconds while the tab is open (the browser keeps nothing).
  useEffect(() => {
    const again = () => { void ui.retry(); };
    window.addEventListener('online', again);
    const id = look.sync === 'pending' ? setInterval(again, 15_000) : undefined;
    return () => { window.removeEventListener('online', again); if (id) clearInterval(id); };
  }, [ui, look.sync]);

  const getToken = useCallback(() => s.manager.getAccessToken(), [s]);
  // The person's own email for the account menu, out of the token the app already holds: kept in memory while signed in, never stored or logged.
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    if (auth !== 'in' || gate.k !== 'ok') return undefined;
    let on = true;
    void getToken().then((token) => { if (on) setEmail(token ? accountEmailFromToken(token) : null); });
    return () => { on = false; setEmail(null); };
  }, [auth, gate.k, getToken]);
  // "Whose reports?" (S5-B4): one controller per sign-in; the choice is kept in the account, nothing about it in the browser. A new sign-in starts a fresh one.
  const newChoice = useCallback(() => createPersonChoice(personChoicePort(s.family, getToken)), [s, getToken]);
  const [choice, setChoice] = useState(newChoice);
  const choiceState = useSyncExternalStore(choice.subscribe, choice.state);
  useEffect(() => {
    if (gate.k === 'ok') void choice.load();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else if (gate.k === 'checking') setChoice((c) => (c.state().status === 'loading' ? c : newChoice()));
  }, [gate.k, choice, newChoice]);
  // Back online after the people or the stored choice failed to load: load again by itself.
  const choiceWasOnline = useRef(online);
  useEffect(() => {
    const returned = online && !choiceWasOnline.current;
    choiceWasOnline.current = online;
    if (returned && gate.k === 'ok' && choiceState.status === 'error') void choice.load();
  }, [online, gate.k, choiceState.status, choice]);
  // who has "Add" in the bar of a phone: a viewer has none (STORY-001 AC8)
  const navRole = useReviewAccess(s.family, getToken, phone && inside);
  const settingsRole = useFamilyRole(s.family, getToken, look.mode === 'calm' && route === 'settings');

  // The Home summary (S5-B8): the read of the person Home shows. Without the service, Home has no summary.
  const summaryRead = useMemo<SummaryRead | null>(() => (s.summary ? summaryReader(s.summary, s.manager, getToken) : null), [s, getToken]);
  // "See on report" on a Home card (STORY-028 AC-8): DF-4 over Home, as over a chart
  const summaryPage: SummaryPage = (source, o) => <SeeOnReport documentId={source.documentId} pageNo={source.pageNo ?? 1} valueId={source.valueId} api={s.family} token={getToken} online={o.online} look={o.look} onClose={o.close} />;
  const withSummary = (node: ReactNode) => (summaryRead ? <SummaryProvider choice={choice} read={summaryRead} family={s.family} getToken={getToken} online={online} page={summaryPage}>{node}</SummaryProvider> : node);

  const authPort: AuthPort = useMemo(() => ({
    async signInWithIdToken(i) {
      const r = await s.backend.signInWithIdToken({ token: i.token, nonce: i.nonce });
      if (!r.ok) return r;
      await s.manager.adopt(r.session!);
      return { ok: true };
    },
  }), [s]);

  // Signed-in Home is its own history entry (push), so after sign-out Back lands on the sign-in screen at "/" and never leaves the app.
  const signedIn = useCallback(() => { setAuth('in'); navigate('/'); }, []);

  const acknowledgeAfterJoin = useCallback(async () => {
    try {
      const token = await s.manager.getAccessToken();
      const me = token ? accountIdFromToken(token) : null;
      if (me) await s.disclaimer.acknowledge(me);
    } catch { /* the step shows after joining if this did not go through */ }
  }, [s]);
  const runJoin = useCallback(async (token: string, consent: ConsentResult, google: GooglePort) => {
    setJoinBusy(true); setJoinError(null);
    const r = await joinWithInvite({
      token, consent, google, auth: authPort,
      ...webJoinPorts({ backend: s.backend, manager: s.manager, forgetNames: () => { clearKnownNames(); resetTrendHop(); } }),
    });
    setJoinBusy(false); setResuming(false); setSavedConsent(consent);
    const st: JoinStatus = r.status;
    // The person has just read the same text in CN-4: it is recorded as their acknowledgement, queued like any other (S5-B5), before the gate looks.
    if (st === 'joined') { await acknowledgeAfterJoin(); setInvite(clearInvite); setConsentOpen(false); signedIn(); }
    else if (st === 'member') { setProblem('member'); setAuth('in'); }
    else if (st === 'unknown' || st === 'used' || st === 'expired') setProblem(st);
    else if (st === 'offline' || st === 'failed') setJoinError(st);
    else if (st === 'outdated') setJoinOutdated(true);
  }, [acknowledgeAfterJoin, authPort, s, signedIn]);

  // Boot: is there a session? Then, if the page came back from Google, finish what the person started.
  useEffect(() => {
    let live = true;
    void (async () => {
      const token = await s.manager.getAccessToken();
      if (!live) return;
      const next: Auth = token || s.manager.state() === 'signed_in' ? 'in' : s.manager.state() === 'needs_sign_in' ? 'again' : 'out';
      setAuth(next);
      const back = s.googleReturn;
      if (back && next !== 'in') {
        const port = portFromReturn(back);
        if (back.intent.kind === 'join') {
          const resumeToken = back.intent.inviteToken;
          setInvite((cur) => openInvite(cur, resumeToken)); setResuming(true);
          navigate('/join', true);
          void runJoin(back.intent.inviteToken, back.intent.consent, port);
        } else {
          setStatus('busy');
          void doSignIn(port);
        }
      }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function doSignIn(port: GooglePort) {
    setStatus('busy'); setInviteOnly(false);
    const r = await signInWithGoogle({ google: port, auth: authPort });
    if (r.status === 'signed_in') { setStatus('idle'); signedIn(); }
    else if (r.status === 'invite_only') { setStatus('idle'); setInviteOnly(true); }
    else setStatus(r.status === 'cancelled' ? 'idle' : r.status);
  }

  // The invite preview, once, for a signed-out visitor on /join.
  useEffect(() => {
    if (route !== 'join' || auth === 'loading' || auth === 'in' || !inviteToken || resuming) return;
    let live = true;
    const seq = invite.seq;
    const done = (value: Exclude<Preview, { kind: 'loading' }>) => { if (live) setInvite((cur) => withPreview(cur, seq, value)); };
    s.backend.invitePreview(inviteToken).then(
      (r) => done(r.ok ? { kind: 'ok', preview: { familyName: r.familyName, inviterFirstName: r.inviterFirstName, memberCount: r.memberCount } } : r.code === 'rate_limited' ? { kind: 'failed' } : { kind: 'unusable' }),
      () => done({ kind: 'failed' }),
    );
    return () => { live = false; };
  }, [route, auth, inviteToken, invite.seq, resuming, s]);

  const leaveInvite = () => { setSavedConsent(null); setInvite(clearInvite); setConsentOpen(false); setProblem(null); setJoinError(null); setJoinBusy(false); setJoinOutdated(false); navigate('/', true); };
  const useInviteLink = (value: string): boolean => {
    const p = parsePastedInvite(value, { allowedOrigins: [s.origin] });
    if (!p) return false;
    setInviteOnly(false); setInvite((cur) => openInvite(cur, p.token)); setProblem(null); setConsentOpen(false); navigate('/join');
    return true;
  };
  // "Keep my account": the request is cancelled; consent is not restored, so the consent screens follow (afterKeep). The gate is checked again.
  async function keepAccount() {
    if (keeping.current) return;
    keeping.current = true;
    setGate((g) => (g.k === 'deletion' ? { ...g, keep: 'busy' } : g));
    try {
      const token = await s.manager.getAccessToken();
      const r = token ? await keepDeletedAccount({ cancel: () => s.family.cancelDeletion(token), status: () => s.family.deletionStatus(token) }) : 'failed';
      if (r !== 'ok' || afterKeep() !== 'consent') { setGate((g) => (g.k === 'deletion' ? { ...g, keep: r === 'offline' ? 'offline' : 'failed' } : g)); return; }
      setGate({ k: 'reconsent', familyCanSee: false, withdrewBefore: true, kept: true, busy: false, error: null, seq: 0 });
    } finally { keeping.current = false; }
  }
  // The person agrees again (CN-1 to CN-3); both consents are recorded by the server, then the gate runs as for any sign-in. `consent_missing`: the texts changed, so the check is made again.
  async function reconsent() {
    setGate((g) => (g.k === 'reconsent' ? { ...g, busy: true, error: null } : g));
    const token = await s.manager.getAccessToken().catch(() => null);
    const r = token
      ? await agreeAgain({ record: () => s.family.recordConsentAgain(token, { privacyTextVersion: TEXT_VERSIONS.privacy_notice, familyTextVersion: TEXT_VERSIONS.family_visibility }), consent: () => s.backend.myPrivacyConsent(token) }, TEXT_VERSIONS.privacy_notice)
      : { ok: false as const, code: 'failed' as const };
    if (r.ok) { setGate({ k: 'checking' }); setGateTry((n) => n + 1); return; }
    if (r.code === 'consent_missing' || r.code === 'consent_outdated') {
      const c = await agreeCheck.current?.recheckNow();
      // `consent_outdated`: a newer text replaced this page's, whether or not the check gets an answer.
      if (c?.decision === 'update' || r.code === 'consent_outdated') { setGate((g) => ({ k: 'update', familyCanSee: c ? c.familyCanSee : g.k === 'reconsent' && g.familyCanSee })); return; }
    }
    // No answer: nothing is claimed about what was saved.
    setGate((g) => (g.k === 'reconsent' ? { ...g, busy: false, error: r.code === 'offline' ? 'unsure' : 'failed', seq: r.code === 'consent_missing' ? g.seq + 1 : g.seq } : g));
  }
  const signOut = async () => { stopDownloads(); await s.manager.signOut(); clearKnownNames(); resetTrendHop(); setInvite(clearInvite); setAuth('out'); setStatus('idle'); setLeaveHold(null); navigate('/', true); }; // nothing may hold the way Home: the address must not keep a report's id (security-s127, 1)

  const account: SidebarAccount | null = auth === 'in' ? { name: choiceState.people.find((x) => x.isYou)?.name ?? '', email, onSignOut: () => void signOut() } : null;
  /** A signed-in page that has no tabs on a phone: from 48rem the sidebar stands beside it, so every page starts at the same left edge (STORY-121). */
  const beside = (page: ReactNode, tab?: CalmTabName, alone?: string) => (look.mode === 'calm' ? <CalmSide tab={tab} account={account} off={exportRunning !== null} alone={alone}>{page}</CalmSide> : <AppNav canAdd={navRole !== 'viewer'} sideOnly route={route} account={account} off={exportRunning !== null}>{page}</AppNav>);

  function deletedHere(r: DeleteResult) { clearKnownNames(); resetTrendHop(); setInvite(clearInvite); setAuth('out'); setStatus('idle'); setDeleted(r); }

  if (route === 'privacy') return <PolicyPage />;
  if (route === 'deleteAccount') return <DeleteAccountPage />;
  if (auth === 'loading') return null;
  if (gate.k === 'under_18') {
    return <AboutYouScreen initialName="" today={todayInIndia(new Date())} status="under_18" onContinue={() => {}} onOk={() => { setGate({ k: 'checking' }); navigate('/', true); }} />;
  }

  if (route === 'join') {
    if (joinOutdated) return <JoinOutdatedScreen online={online} onReload={() => location.assign('/')} onBack={leaveInvite} />;
    if (auth === 'in' && !joinBusy) return <InviteProblemScreen kind="member" onBack={leaveInvite} />;
    if (resuming) return <main className="page"><PageHead><PageTitle>{<JoiningText />}</PageTitle></PageHead></main>;
    if (problem) return <InviteProblemScreen kind={problem} onBack={leaveInvite} />;
    if (!inviteToken || preview.kind === 'unusable') return <InviteProblemScreen kind="unknown" onBack={leaveInvite} />;
    if (consentOpen && preview.kind === 'ok') {
      return (
        <ConsentFlowScreen
          textVersions={TEXT_VERSIONS} memberCount={preview.preview.memberCount} busy={joinBusy} error={joinError}
          onClosed={leaveInvite}
          onAcknowledged={(consent) => void runJoin(inviteToken, consent, s.google.forIntent({ kind: 'join', inviteToken, consent }))}
        />
      );
    }
    return (
      <InviteScreen
        preview={preview.kind === 'ok' ? preview.preview : null} loading={preview.kind === 'loading'} failed={preview.kind === 'failed'} error={joinError} resume={!!savedConsent}
        onJoin={() => { if (savedConsent && inviteToken) void runJoin(inviteToken, savedConsent, s.google.forIntent({ kind: 'join', inviteToken, consent: savedConsent })); else setConsentOpen(true); }} onNotNow={leaveInvite} onRetry={() => setInvite(retryInvite)}
      />
    );
  }

  if (deleted) {
    const none = () => {};
    return <DeleteAccountScreen step="done" result={deleted} onDownloadFirst={none} onStart={none} onKeep={none} onConfirm={none} onConfirmLast={none} onTransfer={none} onRetry={none} onDone={() => { setDeleted(null); navigate('/', true); }} />;
  }

  if (auth !== 'in') {
    if (inviteOnly) return <InviteOnlyScreen onBack={() => setInviteOnly(false)} onUseInviteLink={useInviteLink} />;
    return (
      <SignInScreen
        status={status === 'idle' && auth === 'again' ? 'again' : status}
        onContinueWithGoogle={() => void doSignIn(s.google.forIntent({ kind: 'signin' }))}
        onUseInviteLink={useInviteLink}
      />
    );
  }

  if (gate.k === 'checking' || gate.k === 'failed') {
    if (gate.k === 'checking') return <div className="page"><p role="status"><Loading /></p></div>;
    return (
      <main className="page">
        {gate.k === 'failed' ? <><p className="banner banner-error" role="alert" data-testid="gate-failed">{<FamilyLoadFailed />}</p><button type="button" className="btn btn-primary" data-testid="gate-retry" onClick={() => { setGate({ k: 'checking' }); setGateTry((n) => n + 1); }}><TryAgain /></button></> : <p role="status"><Loading /></p>}
      </main>
    );
  }
  if (gate.k === 'reconsent' || gate.k === 'update') {
    const back = (row: DataRow) => () => { setAside(null); setDataRow(row); };
    // The line about the new owner goes when the person leaves the screen (3a).
    const leave = (to: 'download' | 'delete') => () => { setNewOwner(null); setCanDelete(false); setAside(to); };
    const data = { online, newOwner, canDelete, focusRow: dataRow, onFocused: clearDataRow, onDownload: leave('download'), onDelete: leave('delete') };
    const exit = (kind: 'transfer' | 'people') => <OwnerExit api={s.family} token={getToken} kind={kind} online={online} fromUpdate={gate.k === 'update'} onBack={back('delete')} onDone={() => { setCanDelete(true); back('delete')(); }} onTransferred={(name) => { setNewOwner(name); back('delete')(); }} />;
    const screen = aside === 'download' ? <ExportPage s={s} scope="mine" onBack={back('download')} />
      : aside === 'download-first' ? <ExportPage s={s} scope="mine" onBack={() => setAside('delete')} />
      : aside === 'delete' ? <DeleteFlow s={s} calm={look.mode === 'calm'} onDeleted={deletedHere} exits={{ onBack: back('delete'), onDownloadFirst: () => setAside('download-first'), onTransfer: () => setAside('transfer'), onOpenPeople: () => setAside('people') }} />
      : aside === 'transfer' || aside === 'people' ? exit(aside)
      : null;
    if (gate.k === 'update') return screen ?? <UpdateNeededScreen {...data} familyCanSee={gate.familyCanSee} onReload={() => location.reload()} onSignOut={() => void signOut()} />;
    return <ConsentFlowScreen key={gate.seq} textVersions={TEXT_VERSIONS} memberCount={0 /* not known here: only the server can count, and it does so for an invite */} note={gate.kept || gate.withdrewBefore ? t('del.keptAgree') : undefined} onClosed={() => void signOut()} onAcknowledged={() => {}} again={{ ...data, aside: screen, familyCanSee: gate.familyCanSee, withdrewBefore: gate.withdrewBefore, saving: gate.busy, error: gate.error, onAgree: () => void reconsent() }} />;
  }
  if (gate.k === 'deletion') {
    return (
      <DeletionPendingScreen
        deleteBy={gate.deleteBy} cancelUntil={gate.cancelUntil} backupsGoneBy={gate.backupsGoneBy} canKeep={gate.canKeep} keepState={gate.keep}
        onKeep={() => void keepAccount()} onSignOut={() => void signOut()}
      />
    );
  }
  if (gate.k === 'form') {
    return (
      <AboutYouScreen
        key="about" online={online} initialName={gate.name} initialDate={gate.date} handover={gate.handover} status={gate.status} today={todayInIndia(new Date())}
        onContinue={(v) => void saveAbout(v)} onOk={() => {}}
      />
    );
  }
  const emergencyRoute = route === 'emergency' || route === 'emergencyPerson';
  const emergencyScreen = () => {
    const flow = <EmergencyFlow key={emergencyIdOf(location.pathname) ?? ''} api={s.family} token={getToken} online={online} look={look.mode} laptop={laptop && look.mode === 'standard'} personId={emergencyIdOf(location.pathname)} />;
    return beside(flow); // the card has the page for itself on a phone, with "Call" at its end (STORY-133)
  };
  // The emergency card is never behind the step (S5-B5 Decision 2): it opens from the step and from the check, and Back returns to the step.
  if (disc.k !== 'done' && emergencyRoute) return <EmergencyFlow key={emergencyIdOf(location.pathname) ?? ''} api={s.family} token={getToken} online={online} look={look.mode} laptop={laptop && look.mode === 'standard'} personId={emergencyIdOf(location.pathname)} />; // no app navigation while the step is due
  if (disc.k !== 'done') {
    const status = disc.k !== 'needed' || look.status === 'loading' ? 'checking' : disc.status === 'saving' ? 'saving' : disc.status === 'failed' ? 'error' : 'ready';
    return <DisclaimerStep status={status} look={look.mode} offline={!online} onUnderstand={() => void understand()} onSignOut={() => void signOut()} onEmergency={() => navigate('/emergency')} />;
  }
  // Waiting for the look is not a page: no `main` landmark until there is content, so a reader or a test that finds `main` finds the real screen.
  if (look.status === 'loading') return <div className="page"><p role="status"><Loading /></p></div>;
  if (look.needsSetup) {
    return <LookChoiceScreen variant="setup" selected={pick} onSelect={setPick} onSubmit={() => { if (pick) { void ui.choose(pick); setPick(null); } }} />;
  }
  // A running export keeps its screen when the browser's Back is pressed: the export carries on and its progress stays in view.
  if (exportRunning && route !== 'exportMine' && route !== 'exportFamily') return beside(<ExportPage s={s} scope={exportRunning} />);
  if (route === 'settingsLook') {
    const chosen = pick ?? look.mode;
    return beside(<LookChoiceScreen variant="settings" selected={chosen} onSelect={setPick} onBack={() => navigate('/settings')} onSubmit={() => { void ui.choose(chosen); setPick(null); navigate('/'); }} />);
  }
  // Calm: the three-tab shell replaces the Standard frame (STORY-073). Reports and Trends have no Standard page yet, so Standard shows Home for them.
  // Calm has no More or Activity: an address to one of them opens Calm Home. Family has no tab either, but its pages open (without a frame) because the delete screen leads
  // to them: "Transfer ownership" and "Go to Family" (STORY-088 AC13, AC14). Settings stays reachable from the top bar.
  const calmTab = route === 'review' || route === 'settings' || route === 'settingsPrivacy' || route === 'exportMine' || route === 'exportFamily' || route === 'settingsDelete' || route === 'settingsAbout' || route.startsWith('family') || route === 'report' || route === 'reportPage' ? null : route === 'reports' ? 'reports' : route === 'trends' ? 'trends' : 'home';
  // Calm has exactly three entries and no More: the emergency pages are level-2 pages without the Standard bar (STORY-073 AC1). Standard keeps the bar.
  if (emergencyRoute) return emergencyScreen();
  // a page of "Add a report" keeps the sidebar; once a file is chosen leaving would lose it, so the sidebar is seen, not used (STORY-133)
  const uploadFrame = (page: ReactNode, off: boolean) => <AppNav canAdd={navRole !== 'viewer'} sideOnly account={account} route="reports" off={off}>{page}</AppNav>;
  // from a person on the Family page to their results, reports or card: the person choice follows, as with the person button
  const showPerson = (id: string, what: 'home' | 'reports' | 'emergency') => { if (what === 'emergency') { navigatePast(`/emergency/${id}`); return; } void choice.pick(id); navigate(what === 'home' ? '/' : '/reports'); };
  // from Standard Home, which speaks of one person, straight to that person's card, and Back returns to Home (STORY-133)
  const openEmergency = () => { const who = look.mode === 'standard' && choiceState.status === 'ready' ? choice.resolve('home').personId : null; if (who) navigatePast(`/emergency/${who}`); else navigate('/emergency'); };
  // A report (DF-3) is a level-2 page: Calm has no frame around it, Standard keeps the bar with Reports current.
  if (route === 'report') {
    const id = reportIdOf(location.pathname);
    const screen = id ? <ReportHost key={id} documentId={id} api={s.family} token={getToken} online={online} look={look.mode} laptop={laptop && look.mode === 'standard'} phone={phone} onGone={(gone) => forgetReport(choice, gone)} /> : null;
    return look.mode === 'calm' ? beside(screen, 'reports') : <AppNav canAdd={navRole !== 'viewer'} account={account} route={route} online={online}>{screen}</AppNav>;
  }
  // The page view (DF-4) is one level under the report; ids and a page number only in the address.
  if (route === 'reportPage') {
    const addTo = reportAddOf(location.pathname);
    if (addTo) {
      const done = () => { if (hasInAppHistory()) history.back(); else navigate(`/reports/${addTo}`, true); };
      const add = <AddValueHost key={addTo} documentId={addTo} api={s.family} token={getToken} online={online} look={look.mode} onBack={done} />;
      return look.mode === 'calm' ? add : <AppNav route={route} online={online}>{add}</AppNav>;
    }
    const at = reportPageOf(location.pathname)!;
    const back = () => { if (hasInAppHistory()) history.back(); else navigate(`/reports/${at.documentId}`, true); };
    const screen = <ReportPageHost key={at.documentId + location.search} documentId={at.documentId} pageNo={at.pageNo} rowId={new URLSearchParams(location.search).get('row')} api={s.family} token={getToken} online={online} look={look.mode} onBack={back} />;
    return look.mode === 'calm' ? beside(screen, 'reports') : <AppNav canAdd={navRole !== 'viewer'} account={account} route={route} online={online}>{screen}</AppNav>;
  }
  if (route === 'reports' && look.mode === 'standard') return <UploadHost api={s.family} token={getToken} online={online} look="standard" line bar={phone} frame={laptop ? uploadFrame : undefined} onBusy={setUploading}>{(entry) => <AppNav canAdd={navRole !== 'viewer'} account={account} route={route} online={online}><ReportsTab laptop api={s.family} token={getToken} online={online} choice={choice} addReport={entry} /></AppNav>}</UploadHost>;
  if (look.mode === 'calm' && calmTab) return <UploadHost api={s.family} token={getToken} online={online} look="calm" onBusy={setUploading}>{(entry, answered) => withSummary(<CalmHost account={account} api={s.family} token={getToken} tab={calmTab} online={online} addReport={entry} addAnswered={answered} choice={choice} onOpenEmergency={openEmergency} />)}</UploadHost>;
  // Calm: the Family pages have no Standard frame. "Leave the family" is in Settings (CM-5), so its Back and Cancel return there.
  if (look.mode === 'calm' && route.startsWith('family')) return beside(<div className="family-calm"><FamilyFlow key={`${route}:${personIdOf(location.pathname) ?? ''}`} calm={route === 'familyLeave'} fromDelete={route !== 'familyLeave'} personId={personIdOf(location.pathname)} online={online} api={s.family} route={route} token={getToken} /></div>);
  if (route === 'review') {
    const calm = look.mode === 'calm';
    const host = <ReviewHost look={look.mode} choice={choice} token={getToken} online={online} family={s.family} footer={calm ? <DisclaimerFooter mode="calm" /> : <Disclaimer />} onSeeTrends={() => navigate('/trends')} onClose={closeReview} />;
    return calm ? beside(<div className="calm-main">{host}</div>, 'home', 'calm') : <AppNav canAdd={navRole !== 'viewer'} account={account} route={reviewReportIdOf(location.pathname) ? 'reports' : 'home'} online={online}>{host}</AppNav>;
  }
  if (route === 'trends') return <UploadHost api={s.family} token={getToken} online={online} look="standard" line bar={phone} frame={laptop ? uploadFrame : undefined} onBusy={setUploading}>{(entry) => <AppNav canAdd={navRole !== 'viewer'} account={account} route={route} online={online}><TrendsPage look="standard" laptop family={s.family} choice={choice} token={getToken} online={online} addReport={entry} /></AppNav>}</UploadHost>;
  if (route === 'more') return <AppNav canAdd={navRole !== 'viewer'} account={account} route={route} online={online}><MoreScreen /></AppNav>;
  if (route === 'family' || route === 'familyAdd' || route === 'familyRoles' || route === 'familyTransfer' || route === 'familyInvite' || route === 'familyInvites' || route === 'familyLeave' || route === 'familyRequests' || route === 'activity' || route === 'familyPerson') {
    return <AppNav canAdd={navRole !== 'viewer'} account={account} route={route} online={online}><FamilyFlow key={`${route}:${personIdOf(location.pathname) ?? ''}`} sidebar onShow={showPerson} phone={phone} personId={personIdOf(location.pathname)} online={online} api={s.family} route={route} token={getToken} /></AppNav>;
  }
  if (route === 'settings' && look.mode === 'standard') return beside(<LaptopSettings phone={phone} account={account} uiMode={look.mode} onLook={(mode) => { if (mode !== look.mode) void ui.choose(mode); }} />);
  if (route === 'settings') return beside(<SettingsScreen uiMode={look.mode} roleLoading={look.mode === 'calm' && settingsRole === 'loading'} showLeave={look.mode === 'calm' && settingsRole !== null && settingsRole !== 'loading' && settingsRole !== 'owner'} onSignOut={() => void signOut()} />);
  if (route === 'settingsPrivacy') return beside(<PrivacySettingsPage s={s} />);
  if (route === 'settingsAbout') return beside(<AboutPage s={s} look={look.mode} />);
  if (route === 'settingsDelete') {
    return beside(<DeleteFlow s={s} calm={look.mode === 'calm'} onDeleted={deletedHere} />);
  }
  if (route === 'exportMine') return beside(<ExportPage s={s} scope="mine" />);
  if (route === 'exportFamily') return beside(<ExportPage s={s} scope="family" />);
  return <UploadHost api={s.family} token={getToken} online={online} look="standard" line bar={phone} frame={laptop ? uploadFrame : undefined} onBusy={setUploading}>{(entry, answered) => <AppNav canAdd={navRole !== 'viewer'} account={account} route={route} online={online}>{withSummary(<HomeScreen laptop={laptop} phone={phone} onAccount={phone ? (to) => navigate(to === 'settings' ? '/settings' : '/activity') : undefined} choice={choice} token={getToken} family={s.family} online={online} onOpenEmergency={openEmergency} upload={entry} uploadAnswered={answered} footer={<Disclaimer />} />)}</AppNav>}</UploadHost>;
}

function FamilyLoadFailed() {
  const { t } = useTranslation();
  return <>{t('family.loadFailed')}</>;
}
function TryAgain() {
  const { t } = useTranslation();
  return <>{t('common.tryAgain')}</>;
}
function Loading() {
  const { t } = useTranslation();
  return <>{t('common.loading')}</>;
}

function JoiningText() {
  const { t } = useTranslation();
  return <>{t('signin.invite.joining')}</>;
}

/** About and disclaimer (S5-B5): the bundled text always shows; "Agreed on" only when the account's acknowledgement time could be read. */
function AboutPage({ s, look }: { s: Services; look: 'standard' | 'calm' }) {
  const { t } = useTranslation();
  const [agreedAt, setAgreedAt] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      const token = await s.manager.getAccessToken();
      const me = token ? accountIdFromToken(token) : null;
      const r = me ? await s.disclaimer.check(me) : null;
      if (live && r) setAgreedAt(r.agreedAt);
    })();
    return () => { live = false; };
  }, [s]);
  return <AboutScreen agreedOn={agreedAt} version={import.meta.env.VITE_APP_VERSION ?? ''} appName={t('home.title')} licences={LICENCES} look={look} onBack={() => navigate('/settings')} />;
}

function PrivacySettingsPage({ s }: { s: Services }) {
  const { t } = useTranslation();
  const [rec, setRec] = useState<ConsentRecord | null | 'failed'>(null);
  const [again, setAgain] = useState(0);
  // The role comes from the server (the membership row). Until it is known, or if it cannot be read, no family export is offered.
  const [role, setRole] = useState<'owner' | 'caregiver' | 'member' | 'viewer' | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void (async () => {
      const token = await s.manager.getAccessToken();
      const r = token ? await s.backend.myPrivacyConsent(token).catch(() => null) : null;
      const mine = await loadRole(s);
      if (live) { setRole(mine); setRec(r ?? 'failed'); }
    })();
    return () => { live = false; };
  }, [s, again]);
  if (rec && rec !== 'failed') return <ConsentSettings agreedAt={rec.grantedAt} policyVersion={rec.textVersion} role={role} onDownloadMine={() => navigate('/settings/privacy/download')} onExportFamily={() => navigate('/settings/privacy/export-family')} onDeleteAccount={() => navigate('/settings/privacy/delete')} onBack={() => navigate('/settings')} />;
  return (
    <main className="page">
      <PageHead><PageTitle>{t('privacy.title')}</PageTitle></PageHead>
      {rec === 'failed' ? <button type="button" className="btn btn-primary" onClick={() => { setRec(null); setAgain((n) => n + 1); }}>{t('common.tryAgain')}</button> : <p role="status">{t('common.loading')}</p>}
    </main>
  );
}
