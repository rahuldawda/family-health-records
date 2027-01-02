// The Android app's root: one state machine over the slice 2 screens (sign-in, invite deep link, consent, join, Home, settings, lock).
// No decisions of its own: sign-in, joining, consent order, lock timing and the lock toggle are @fhr/core's. This file only connects the
// screens to the adapters (src/services.ts). Links (https invite links, the E2E debug link) are read here through src/early-links.ts, because
// +native-intent.ts keeps Expo Router on "/".
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, BackHandler, Linking as NativeLinking, View } from 'react-native';
import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { emergencyDrafts, clearEmergencyDrafts,
  CONSENT_VERSIONS, accountIdFromToken, afterKeep, agreeAgain, keepDeletedAccount, saveAboutReadBack, afterSignIn, heldInviteStep, type HeldInvite, syncGroupMembership, createPersonChoice, createUiMode, personChoicePort, todayInIndia, type UiMode, clearInvite, createAppLock, inviteView, noInvite, openInvite, retryInvite, withPreview, type InviteState, type PreviewValue, decideLockToggleWithReason, joinWithInvite, parseInviteLink, signInWithGoogle,
  type AppLock, type AuthPort, type SummaryRead, type ConsentRecord, type ConsentResult, type LockExplain, createAgreeAgainCheck, type AgreeAgainCheck, type AgreeAgainResult,
} from '@fhr/core';
import { color } from '@fhr/ui';
import { log, staleOfflineIds } from '@fhr/core';
import { sweepEngineTemps, sweepSettledWithin } from './engine-temps.ts';
import { purgeHttpCache } from '../modules/fhr-http-cache/index.ts';
import { AboutYouScreen } from './AboutYouScreen.tsx';
import { UpdateNeededScreen } from './UpdateNeededScreen.tsx';
import { JoinOutdatedScreen } from './JoinOutdatedScreen.tsx';
import { ConsentFlowScreen } from './ConsentFlowScreen.tsx';
import { ConsentSettings } from './ConsentSettings.tsx';
import { DeleteAccountScreen, type DeleteResult } from './DeleteAccountScreen.tsx';
import { DeleteFlow } from './DeleteFlow.tsx';
import { DeletionPendingScreen } from './DeletionPendingScreen.tsx';
import { setErrorScale } from './ErrorBoundary.tsx';
import { ExportFlow } from './ExportFlow.tsx';
import { ExportLeftoverNotice } from './ExportLeftoverNotice.tsx';
import { CalmHost } from './CalmHost.tsx';
import { TrendsPage } from './trends/TrendsPage.tsx';
import { ReviewHost } from './review/ReviewHost.tsx';
import { clearReviewAccess, registerReviewOpener } from './review/access.ts';
import { dropReviewHold, flushReviewForSignOut } from './review/useReview.ts';
import { UploadHost } from './upload/UploadHost.tsx';
import { DroppedNote } from './upload/UploadNotes.tsx';
import { useFamilyRole } from './useFamilyRole.ts';
import { ReportHost, SeeOnReport } from './reports/ReportHost.tsx';
import { forgetReport } from './reports/hooks.ts';
import { ReportsTab } from './reports/ReportsTab.tsx';
import { useOnline } from './useOnline.ts';
import { phoneOnline } from './online.ts';
import { choiceDue, mayEnterOffline, offlineBody, recheckVerdict } from './offline/cold-start.ts';
import { OfflineStart } from './offline/OfflineStart.tsx';
import type { CalmTabName } from './CalmShell.tsx';
import { showLookSetup } from './lookFlow.ts';
import { FamilyFlow } from './FamilyFlow.tsx';
import { GateWaiting } from './GateScreens.tsx';
import { HomeScreen } from './HomeScreen.tsx';
import { SummaryProvider, type SummaryPage } from './summary/SummaryProvider.tsx';
import { openTrendFromHome, resetTrendHop } from './summary/trend-entry.ts';
import { InviteOnlyScreen } from './InviteOnlyScreen.tsx';
import { InviteProblemScreen, InviteScreen, UseInviteScreen, type ProblemKind } from './InviteScreens.tsx';
import { LockScreen } from './LockScreen.tsx';
import { LookChoiceScreen } from './LookChoiceScreen.tsx';
import { PolicyScreen } from './PolicyScreen.tsx';
import { PrivacyContact } from './PrivacyContact.tsx';
import { RemovedScreen } from './RemovedScreen.tsx';
import { authResultFromError } from './auth-error.ts';
import { markOwnSignOuts, screenAfterCard, screenAfterSignedOut } from './auth-route.ts';
import { unsavedWork } from './unsaved-work.ts';
import { createScreenSecurity, isSecureScreen, type ScreenName } from './secure-screens.ts';
import { SettingsScreen } from './SettingsScreen.tsx';
import { SignInScreen, type SignInStatus } from './SignInScreen.tsx';
import { Heading, ScaleProvider, SettingsLoading } from './kit.tsx';
import { LookSizes } from './regular-sizes.tsx';
import { WithTabs, type StandardTab } from './WithTabs.tsx';
import { createForegroundSync, toServerCards } from './offline/foreground-sync.ts';
import { DELETE_PAGE_URL, ackLocal, backend, disclaimerAck, deviceAuth, exportLeftover, exportSource, familyApi, summaryApi, google, groupStore, inviteOrigins, lockPreference, offlineLocal, offlineRuntime, saf, secureWindow, supabase } from './services.ts';
import { EmergencyFlow } from './emergency/EmergencyFlow.tsx';
import { DisclaimerFooter } from './DisclaimerFooter.tsx';
import { AboutScreen, DisclaimerStep } from './disclaimer/index.ts';
import { ReadMore } from './read-more.tsx';
import { LICENCES } from './disclaimer/licences.generated.ts';
import { subscribeLinks } from './early-links.ts';
import { createLinkInbox } from './link-inbox.ts';
import { mobileJoinPorts } from './join-ports.ts';
import { stepApplies } from './disclaimer/step-applies.ts';
import type { EmergencyStore } from './offline/emergency-store.ts';
import type { DataRow } from './YourData.tsx';
import { OwnerExit } from './OwnerExit.tsx';
import { shownVersion } from './update/installed-version.ts';

const TEXT_VERSIONS = { privacy_notice: CONSENT_VERSIONS.privacy_notice, family_visibility: CONSENT_VERSIONS.family_visibility };
const security = createScreenSecurity(secureWindow);

/** The look of the app (STORY-072): one controller per sign-in, over the account's own row and the set_my_ui_mode function. */
const newUiMode = () => createUiMode({
  async read() {
    const token = await accessToken();
    const me = token ? accountIdFromToken(token) : null;
    return token && me ? familyApi.readUiMode(token, me) : null;
  },
  async write(mode) {
    const token = await accessToken();
    return token ? familyApi.writeUiMode(token, mode) : false;
  },
});

/** "Whose reports?" (S5-B4): one controller per sign-in, over the account's own row and the set_my_person_choice functions. Nothing about it is kept on the phone. */
const newChoice = () => createPersonChoice(personChoicePort(familyApi, async () => (await accessToken()) || null));

/** S5-B8: the summary read of the Home person; a missing token is a failed read. */
const summaryRead: SummaryRead = async (personId) => { const token = await accessToken(); return token ? summaryApi.read(token, personId) : { ok: false, code: 'failed' }; };
const accessToken = async () => (await supabase.auth.getSession()).data.session?.access_token ?? '';
/** Tells an end of the session made by the server from a sign-out of the app's own (auth-route.ts). */
const ends = markOwnSignOuts(supabase.auth);
// STORY-051 L-B3-3 (ADR-006): the offline copy is refreshed when the app comes to the front (debounced), so a card this phone may no longer keep goes soon; offline or failing, it does nothing.
const foregroundSync = createForegroundSync({
  now: () => Date.now(),
  run: async () => {
    const rt = await offlineRuntime; const token = await accessToken();
    if (!rt || !token) return;
    const mark = emergencyDrafts.mark();
    const r = await familyApi.offlineEmergencyCards(token);
    if (r.ok && await rt.store.sync(toServerCards(r.cards))) emergencyDrafts.copied(mark);
  },
});
const authPort: AuthPort = {
  async signInWithIdToken(i) {
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: i.token, nonce: i.nonce });
    return authResultFromError(error); // a real network failure throws (core reads it as "offline"); a server answer, including a 5xx, is a failure
  },
};

export function AppRoot() {
  const { t } = useTranslation();
  const online = useOnline();
  const [screen, setScreen] = useState<ScreenName>('boot');
  const reviewBack = useRef<(() => boolean) | null>(null);
  const reviewOpen = useRef<ScreenName>('home');
  useEffect(() => {
    registerReviewOpener((fromHome) => { if (fromHome) reviewOpen.current = 'home'; else if (screen !== 'valuesToCheck' && screen !== 'checkValue' && screen !== 'unreadableRow' && screen !== 'reportChecked') reviewOpen.current = screen; setScreen('valuesToCheck'); });
    return () => registerReviewOpener(null);
  }, [screen]);
  const [engineSelfTest, setEngineSelfTest] = useState(false); // E2E build only (S5-A5): the CI engine self-test screen
  const [gate, setGate] = useState<{ failed: boolean }>({ failed: false });
  const [about, setAbout] = useState<{ name: string; date?: { day: string; month: string; year: string }; handover: boolean; status: 'idle' | 'saving' | 'failed' | 'unsure' | 'under_18' }>({ name: '', handover: false, status: 'idle' });
  // Offline cold start (security conditions a to e): only the saved copy is drawn, with the look and the own profile id kept locally. The reconnect effect below ends it.
  const [offlineOnly, setOfflineOnly] = useState<{ look: 'calm' | 'standard'; own: string | null } | null>(null);
  const [offlineTry, setOfflineTry] = useState(0); // "Try again" there: the same checks, now
  const [signedIn, setSignedIn] = useState(false);
  const signedInRef = useRef(false);
  const refusedRef = useRef(false);
  const removedRef = useRef(false); // SI-6 is up (STORY-069 AC2): the removal's own sign-out does not carry the person away from it
  const [ui, setUi] = useState(newUiMode);
  const look = useSyncExternalStore(ui.subscribe, ui.state);
  const [choice, setChoice] = useState(newChoice);
  const choiceState = useSyncExternalStore(choice.subscribe, choice.state);
  const choiceStarted = useRef(false);
  useEffect(() => {
    if (!signedIn) {
      // A new sign-in starts a fresh controller: nothing of the last person's choice or names stays in memory.
      if (choiceStarted.current) { choiceStarted.current = false; setChoice(newChoice()); }
      return;
    }
    if (choiceDue({ screen, savedCopy: offlineOnly !== null, started: choiceStarted.current })) { choiceStarted.current = true; void choice.load(); }
  }, [signedIn, screen, choice, offlineOnly]);
  // Back online after the people or the stored choice failed to load: load again by itself.
  const choiceWasOnline = useRef(true);
  useEffect(() => {
    const returned = online && !choiceWasOnline.current;
    choiceWasOnline.current = online;
    if (returned && choiceStarted.current && choiceState.status === 'error') void choice.load();
  }, [online, choiceState.status, choice]);
  // The error screen sits above this component: it learns the look here, so it is drawn at the sizes the person chose.
  useEffect(() => { setErrorScale(look.mode === 'calm' ? 'calm' : 'standard'); }, [look.mode]);
  const settingsRole = useFamilyRole(familyApi, accessToken, look.mode === 'calm' && screen === 'settings');
  // S5-B5 (STORY-090 AC2): the catch-up step. Anything the app cannot tell shows the step: it never skips and never blocks.
  const [disc, setDisc] = useState<{ k: 'idle' | 'checking' | 'done' } | { k: 'needed'; status: 'ready' | 'saving' | 'error' }>({ k: 'idle' });
  const discRun = useRef(0);
  const [agreedAt, setAgreedAt] = useState<string | null>(null);
  const [lookSetup, setLookSetup] = useState(false);
  const [lookOpen, setLookOpen] = useState(false);
  const [pick, setPick] = useState<UiMode | null>(null);
  const [calmTab, setCalmTab] = useState<CalmTabName>('home');
  const [leaveFromSettings, setLeaveFromSettings] = useState(false);
  // The report screen (S5-B9, DF-3) and where Back goes: the Reports tab (Standard), the Calm Reports tab (home) or Activity.
  const [report, setReport] = useState<{ id: string; from: 'reports' | 'home' | 'activity'; entry?: string } | null>(null);
  // True only between Back from a report and the list (or Activity) that it returns to: that is the one time the kept pages, scroll and focus are used.
  const [returning, setReturning] = useState(false);
  useEffect(() => { if (returning && screen !== 'report' && screen !== 'reports' && screen !== 'home' && screen !== 'activity') setReturning(false); }, [screen, returning]); // eslint-disable-line react-hooks/set-state-in-effect
  const reportsRole = useFamilyRole(familyApi, accessToken, screen === 'reports');
  // STORY-088 AC13: "Transfer ownership" on the delete screen opens the family flow on the transfer screen, not on the list.
  const [transferFirst, setTransferFirst] = useState(false);
  const uiRef = useRef(ui);
  useEffect(() => { uiRef.current = ui; });
  const [status, setStatus] = useState<SignInStatus>('idle');
  // Every opened link and every retry is a new `seq`; a preview is never reused across links, even for the same token.
  const [invite, setInvite] = useState<InviteState>(noInvite);
  const inviteToken = invite.token;
  // STORY-067: a tapped invite link waits here until the step in hand is finished (core: heldInviteStep). Memory only, the newest one only, never logged.
  const [held, setHeld] = useState<HeldInvite | null>(null);
  const [problem, setProblem] = useState<ProblemKind>('unknown');
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState<'offline' | 'failed' | null>(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [lock, setLock] = useState<AppLock | null>(null);
  const [, setTick] = useState(0);
  const bump = () => setTick((n) => n + 1);
  const [lockProblem, setLockProblem] = useState<'no_screen_lock' | 'failed' | null>(null);
  const [dropped, setDropped] = useState(false); // the lock ended a report being added: Home says so once
  const flowActive = useRef(false);
  const flowMaybeSaved = useRef(false);
  const [droppedUnsure, setDroppedUnsure] = useState(false);
  const [explain, setExplain] = useState<LockExplain>(null);
  const [consentRec, setConsentRec] = useState<ConsentRecord | null | 'failed'>(null);
  // STORY-087: the role comes from the server (the membership row); unknown means no family export is offered. `exportScope` is the export screen under Your privacy.
  const [role, setRole] = useState<'owner' | 'caregiver' | 'member' | 'viewer' | undefined>(undefined);
  const [exportScope, setExportScope] = useState<'mine' | 'family' | null>(null);
  const keeping = useRef(false);
  // S5-B3: the emergency card screens (EC-1, EC-2); `emergencyStore` is null until the no-backup folder is known (then there is no saved copy).
  const [emergencyStore, setEmergencyStore] = useState<EmergencyStore | null>(null);
  const emergencyBack = useRef<(() => boolean) | null>(null);
  useEffect(() => { let live = true; void offlineRuntime.then((rt) => { if (live && rt) setEmergencyStore(rt.store); }); return () => { live = false; }; }, []);
  // E2E build only: set by fhr-e2e://crash, thrown on the next render, so the outermost ErrorBoundary shows its screen (it is a fresh component after "Try again", so the crash is one shot).
  const [crash, setCrash] = useState<Error | null>(null);
  // E2E build only: set by fhr-e2e://db-selfcheck (STORY-051 R1.3): 'pass' or 'fail', drawn as an empty marker with a test id.
  const [selfCheck, setSelfCheck] = useState<'pass' | 'fail' | null>(null);
  const exportBack = useRef<(() => boolean) | null>(null);
  // STORY-088: the delete screen under Your privacy; the confirmation shown after the request (the person is signed out by then); a request under way met at sign-in.
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleted, setDeleted] = useState<DeleteResult | null>(null);
  const [reconsent, setReconsent] = useState<{ isOwner: boolean; familyCanSee: boolean; withdrewBefore: boolean; kept: boolean; busy: boolean; error: 'unsure' | 'failed' | null; seq: number } | null>(null);
  // STORY-110: the app does not hold the current text; a check that failed at start and has an answer now waits here for Home with nothing unfinished.
  const [updateNeeded, setUpdateNeeded] = useState<{ familyCanSee: boolean; isOwner: boolean } | null>(null);
  const agreeCheck = useRef<AgreeAgainCheck | null>(null);
  const [askLater, setAskLater] = useState<AgreeAgainResult | null>(null);
  // STORY-110 AC12: download or delete opened from "agree again" or "needs an update". The person has agreed to nothing and comes back to the same screen.
  const [aside, setAside] = useState<'download' | 'delete' | 'download-first' | 'transfer' | 'people' | null>(null);
  const [dataRow, setDataRow] = useState<DataRow | null>(null);
  const clearDataRow = useCallback(() => setDataRow(null), []);
  const closeAside = useCallback((row: DataRow) => { setAside(null); setDataRow(row); }, []);
  // AC15, AC16: what the person did from here on the way to deleting, said on the screen they come back to.
  const [newOwner, setNewOwner] = useState<string | null>(null);
  const [canDelete, setCanDelete] = useState(false);
  const ownerBack = useRef<(() => void) | null>(null);
  // a screen holds unsaved work (unsaved-work.ts): neither a tapped link nor "agree again" takes its place
  const unsaved = useSyncExternalStore(unsavedWork.subscribe, unsavedWork.held);
  const [deletion, setDeletion] = useState<{ keep: 'idle' | 'busy' | 'failed' | 'offline'; canKeep: boolean; deleteBy: string; cancelUntil: string; backupsGoneBy: string } | null>(null);
  const [consentTry, setConsentTry] = useState(0);
  const [windowSecure, setWindowSecure] = useState(false);
  const consentBack = useRef<(() => void) | null>(null);
  const [lockOffNotice, setLockOffNotice] = useState(false);

  const device = useMemo(() => deviceAuth({ message: t('lock.hint'), cancelLabel: t('common.notNow') }), [t]);
  const preview: PreviewValue | null = invite.value;
  const snap = lock?.snapshot();
  const locked = signedIn && (snap?.locked ?? true);
  // The lock ends a report that was being added (the host goes, every copy goes with it): after unlock Home says it was not saved, once.
  useEffect(() => { if (locked && flowActive.current) { flowActive.current = false; setDroppedUnsure(flowMaybeSaved.current); setDropped(true); } }, [locked]);
  const unusable = screen === 'invite' && preview?.kind === 'unusable';
  const effective: ScreenName = locked ? 'lock' : unusable ? 'problem' : screen;

  // S5-B3 (STORY-080): the saved emergency cards, their key and every file of the feature are wiped BEFORE the next screen is drawn, on every way out of the account; `next` is that screen.
  const endOffline = useCallback(async (reason: 'sign_out' | 'unauthorized' | 'deletion_requested' | 'membership_ended', next: () => void = () => {}): Promise<void> => {
    // the saved-copy mode is not ended here: each caller ends it with its screen change, or the normal Home would be drawn (and ask for the people) during the wipe
    clearEmergencyDrafts(); // what was typed on an emergency card is in memory only and goes first (EC-3), before anything that waits
    resetTrendHop(); // nothing of the card-to-trend hop stays in memory after a sign-out or an ended membership
    // S5-A11: a held answer is sent while the session is still alive on a person's own sign-out; after any other end of the session it is dropped, never sent
    if (reason === 'sign_out') await flushReviewForSignOut(); else dropReviewHold();
    clearReviewAccess();
    await offlineLocal.clear(); await ackLocal.clear(); // the queued acknowledgement and its local memory go with the session (S5-B5)
    const rt = await offlineRuntime;
    if (rt) await rt.session.end(reason, next); else next();
  }, []);

  // STORY-080 / R4.3: a person who is no longer mine to keep (handed over, not managed any more, consent withdrawn, profile deleted) loses their saved card as soon as the family is read again.
  const dropStaleCards = useCallback(async (rows: Parameters<typeof staleOfflineIds>[1], me: string, withdrawn: string[]): Promise<void> => {
    // the own profile id, for the order of the offline list (security condition e): an id, no name
    await offlineLocal.save(me, { ownProfileId: rows.memberships.find((m) => m.account_id === me)?.own_profile_id ?? null });
    const rt = await offlineRuntime; if (!rt) return;
    const stored = await rt.store.ids().catch(() => [] as string[]);
    for (const id of staleOfflineIds(stored, rows, me, withdrawn)) await rt.session.profileLeft(id);
  }, []);

  // The look the person chose is kept locally (by account id) so an offline cold start can draw it (security condition d); only once it was read from the account.
  useEffect(() => {
    if (!signedIn || look.status !== 'ready' || !look.chosen) return;
    let live = true;
    void (async () => { const tk = await accessToken(); const me = tk ? accountIdFromToken(tk) : null; if (live && me) await offlineLocal.save(me, { look: look.mode }); })();
    return () => { live = false; };
  }, [signedIn, look.status, look.chosen, look.mode]);
  // The screen the emergency card was opened from; it is the card's alone, and is forgotten when the card is left or the sign-in ends.
  // Read from the pending state, not from a render: a link that starts the app arrives before 'gate' is drawn.
  const beforeCard = useRef<ScreenName>('home');
  const setIn = useCallback((v: boolean) => {
    if (!v) beforeCard.current = 'home';
    signedInRef.current = v; setSignedIn(v); if (v) setStatus('idle');
    // a link that waited while an account was signed in ends with that sign-in
    setHeld((x) => (!x ? x : v ? { ...x, bound: true } : x.bound ? null : x));
  }, []);
  // STORY-069 AC2: asks the server which family this person is in. If it is no longer the one this phone knew (the owner removed them), the phone wipes what
  // it stores, signs out and draws SI-6. An approved leave of their own (STORY-068) only updates what the phone knows. Offline changes nothing.
  const syncGroup = useCallback(async () => {
    await syncGroupMembership({
      load: groupStore.load, save: groupStore.save, clear: groupStore.clear,
      accountId: async () => { const tk = await accessToken(); return tk ? accountIdFromToken(tk) : null; },
      readState: async () => {
        const token = await accessToken();
        if (!token) throw new Error('no session'); // no token is "offline", never signed out: a request without one is refused, which reads as removed
        const r = await familyApi.loadGroupState(token);
        if (!r.ok) throw Object.assign(new Error('not read'), { status: r.status }); // the status lets a 401 or 403 reach the guard
        return r.state;
      },
      signOut: async () => { removedRef.current = true; await endOffline('membership_ended'); await supabase.auth.signOut({ scope: 'local' }); setStatus('idle'); setOfflineOnly(null); setIn(false); setScreen('removed'); },
      now: () => new Date().toISOString(),
    });
  }, [setIn, endOffline]);
  const leaveInvite = useCallback(() => { setInvite(clearInvite); setJoinError(null); setJoinBusy(false); setScreen('signin'); }, []);

  // A link that arrives while the app is still starting (a `url` event before boot has chosen the first screen) is kept and handled once the
  // first screen is set; handling it earlier let boot overwrite the invite screen with sign-in.

  const goTab = (to: StandardTab) => { if (to === 'family') setTransferFirst(false); setScreen(to); };
  const openCard = useCallback(() => setScreen((s) => { if (s !== 'emergencyWho') beforeCard.current = s; return 'emergencyWho'; }), []);

  const actOnLink = useCallback((url: string, kind: 'initial' | 'event') => {
    // The literal flag lets Metro drop these branches, and the stand-in code with them, from every build that is not the E2E build.
    if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1') {
      // The logger keeps a code only: the reason the link was or was not accepted. No origin, path or token reaches the log (STORY-096).
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('./link-diagnostic.ts') as typeof import('./link-diagnostic.ts')).logLink(url, inviteOrigins);
    }
    void kind;
    if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1' && url.startsWith('fhr-e2e://engines-selftest')) { setEngineSelfTest(true); return; }
    if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1' && url.startsWith('fhr-e2e://crash')) {
      // STORY-096 AC4 (E2E build only): a one-shot crash for the error boundary proof, acted on whenever it arrives (after sign-in too: before any invite or signed-in check).
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const crashLink = (require('./crash-link.ts') as typeof import('./crash-link.ts')).parseCrashLink(url);
      if (crashLink) { setCrash(crashLink); return; }
    }
    if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1' && url.replace(/\/+$/, '') === 'fhr-e2e://db-selfcheck') {
      // STORY-051 R1.3 (E2E build only): the app reopens its own offline database with the stored key (must open) and a random key (must fail). The answer is one word; no key, path or card text leaves the check.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      void (require('./offline/db-selfcheck-device.ts') as typeof import('./offline/db-selfcheck-device.ts')).dbSelfCheck().then(setSelfCheck);
      return;
    }
    if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1' && url.startsWith('fhr-e2e://')) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      void (require('./google-standin.ts') as typeof import('./google-standin.ts')).handleStandinLink(url);
      return;
    }
    // STORY-051 R7.2: `fhr://emergency` asks for the emergency card list when signed in. It only asks: the app lock still comes first (`effective` shows the lock screen while locked), and a signed-out person is not taken anywhere.
    if (url.replace(/\/+$/, '') === 'fhr://emergency') { if (signedInRef.current) openCard(); return; }
    const parsed = parseInviteLink(url, { allowedOrigins: inviteOrigins });
    if (!parsed) return;
    setHeld({ token: parsed.token, bound: signedInRef.current });
  }, [openCard]);
  // A link that arrives while the app is booting is kept and acted on once boot is done (an invite tapped in WhatsApp cold-starts the app with it).
  // eslint-disable-next-line react-hooks/refs -- the callback reads a ref only when a link is acted on (after render), never while rendering
  const [inbox] = useState(() => createLinkInbox(actOnLink));
  const handleUrl = useCallback((url: string, kind: 'initial' | 'event') => inbox.receive(url, kind), [inbox]);

  // FS-1 gate (STORY-100): a signed-in person whose age is not confirmed lands on "About you" before anything else. If the check fails the person stays
  // on the waiting screen with a retry; nothing of the family is drawn.
  // Each run of the checks has a number. An answer that comes back after a newer run began, or after the sign-out, chooses no screen: it can be another account's.
  const enterRun = useRef(0);
  // After About you: read the look; a person who has not chosen one meets CM-1 (on the gate screen, in the Standard scale) before Home.
  const afterAbout = useCallback(async (u: ReturnType<typeof newUiMode>) => {
    const run = enterRun.current;
    await u.load();
    if (!signedInRef.current || run !== enterRun.current) return;
    if (u.state().needsSetup) { setPick(null); setLookSetup(true); setScreen('gate'); } else { setLookSetup(false); setScreen('home'); }
  }, []);

  const showAgreeAgain = useCallback(async (c: AgreeAgainResult, u: ReturnType<typeof newUiMode>) => {
    const check = agreeCheck.current;
    const run = enterRun.current;
    await u.load(); // the consent screens come in the look the person chose (STORY-110 AC1)
    const tk = await accessToken();
    const fam = tk ? await familyApi.loadFamilyRows(tk).catch(() => null) : null;
    if (run !== enterRun.current) return; // newer checks have begun, maybe another account's
    if (!signedInRef.current || agreeCheck.current !== check) return; // the session ended meanwhile: its step is not set up for the next one
    const isOwner = !!(fam && fam.ok && fam.memberships.find((m) => m.account_id === accountIdFromToken(tk ?? ''))?.role === 'owner');
    if (c.decision === 'update') setUpdateNeeded({ familyCanSee: c.familyCanSee, isOwner });
    else setReconsent({ isOwner, familyCanSee: c.familyCanSee, withdrewBefore: c.withdrewBefore, kept: false, busy: false, error: null, seq: 0 });
    setScreen('gate');
  }, []);

  const enterApp = useCallback(async () => {
    if (!signedInRef.current) return; // an answer that arrives after the sign-out starts no checks: the waiting screen would have no way out
    const run = ++enterRun.current;
    const over = () => !signedInRef.current || run !== enterRun.current; // asked after every wait below
    setLookSetup(false); setLookOpen(false); setPick(null);
    setGate({ failed: false }); setDeletion(null); setReconsent(null); setUpdateNeeded(null); setAskLater(null); setAside(null); setDataRow(null); setNewOwner(null); setCanDelete(false); setScreen('gate');
    // the generation of the saved copy when this sign-in began: a sign-out (a wipe) meanwhile makes this start stale, so it opens nothing and sets no account (STORY-080)
    const rt0 = await offlineRuntime; const seen = rt0?.session.generation();
    const token = await accessToken();
    if (over()) return;
    // The saved emergency cards: a pending wipe is finished, a different account's copy is wiped, before anything of the account is drawn (STORY-080 AC4, AC6).
    const me = token ? accountIdFromToken(token) : null;
    let savedCopy: 'ready' | 'empty' | 'unavailable' | null = null;
    if (me) { const rt = await offlineRuntime; if (over()) return; if (rt) savedCopy = await rt.session.start(me, seen).catch(() => 'empty' as const); }
    if (over()) return;
    // No connection and a saved copy: Home with the emergency card from that copy; nothing of the gate can be read (design EC-1, offline cold start).
    const reachHomeOffline = async () => {
      if (!me || !mayEnterOffline({ phoneOnline: await phoneOnline(), savedCopy })) return false;
      const local = await offlineLocal.load(me);
      if (over()) return true;
      setOfflineOnly({ look: local.look ?? 'standard', own: local.ownProfileId }); setLookSetup(false); setScreen('home'); return true;
    };
    // A deletion request under way comes first (STORY-088 AC12): nothing of the family is drawn, and a status that cannot be read never opens the family.
    const st = token ? await familyApi.deletionStatus(token) : null;
    if (over()) return;
    const after = afterSignIn(st);
    if (after === 'retry') { if (!(await reachHomeOffline()) && !over()) setGate({ failed: true }); return; }
    if (after !== 'family' && st) { setDeletion({ keep: 'idle', canKeep: after === 'pending', deleteBy: st.delete_by ?? '', cancelUntil: st.cancel_until ?? '', backupsGoneBy: st.backups_gone_by ?? '' }); return; }
    const r = token ? await familyApi.getAboutYou(token) : null;
    if (over()) return;
    if (!r || !r.ok) { if (!(await reachHomeOffline()) && !over()) setGate({ failed: true }); return; }
    if (r.about.confirmed) {
      // STORY-110 AC1: asked before Home. A check that fails (an error, or no answer in time) opens the app as it does offline; it records nothing and is made again later.
      const check = createAgreeAgainCheck({ read: async () => { const tk = await accessToken(); return tk ? familyApi.consentState(tk) : null; } });
      agreeCheck.current = check;
      const c = await check.start();
      if (over()) return;
      if (c && c.decision !== 'none') await showAgreeAgain(c, uiRef.current); else await afterAbout(uiRef.current);
      void syncGroup(); return;
    }
    const parts = r.about.dateOfBirth ? r.about.dateOfBirth.split('-') : null;
    setAbout({
      name: r.about.fullName, handover: parts !== null, status: 'idle',
      date: parts ? { day: String(Number(parts[2])), month: String(Number(parts[1])), year: parts[0] ?? '' } : undefined,
    });
    setScreen('aboutYou');
  }, [afterAbout, showAgreeAgain, syncGroup]);

  // After a failed check: again when the app comes back to the front or the connection returns (at most once a minute, core).
  // A late answer belongs to the run that asked: after a sign-out, or newer checks, it is dropped, so it can never ask the next account to agree again.
  const recheckConsent = useCallback(() => {
    const run = enterRun.current;
    if (signedInRef.current) void agreeCheck.current?.recheck().then((c) => { if (c && c.decision !== 'none' && signedInRef.current && run === enterRun.current) setAskLater(c); });
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') recheckConsent(); });
    return () => sub.remove();
  }, [recheckConsent]);
  useEffect(() => { if (online) recheckConsent(); }, [online, recheckConsent]);
  // Never over an unfinished upload or form (AC1): it waits for Home with no report being added.
  useEffect(() => {
    if (!askLater || !signedIn || screen !== 'home' || unsavedWork.held()) return; // read now: a screen drawn in this pass has already said so
    setAskLater(null); // eslint-disable-line react-hooks/set-state-in-effect
    void showAgreeAgain(askLater, uiRef.current);
  }, [askLater, signedIn, screen, unsaved, showAgreeAgain]);
  // The emergency card leads back to a step before Home, never past it.
  const leaveCard = () => {
    const to = screenAfterCard(beforeCard.current, !!(reconsent || updateNeeded));
    beforeCard.current = 'home';
    setScreen((s) => (s === 'emergencyWho' ? to : s)); // a second Back before the next render changes nothing
  };
  // "Already a member" comes only after every step before Home: it never uses the step the card was once opened from.
  const fromCard = () => setScreen(reconsent || updateNeeded ? 'gate' : 'home');

  // The phone is back online: the deletion and About you checks run again, in the background, before any online data shows (security condition c). A check that cannot be made now keeps the saved copy and is asked again; only a definite no wipes it and signs out.
  useEffect(() => {
    if (!offlineOnly || (!online && offlineTry === 0)) return; // `attempt` asks the phone itself first
    let live = true; let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = async (n: number): Promise<void> => {
      if (!live || !(await phoneOnline())) return;
      let verdict: 'pass' | 'negative' | 'unknown';
      try {
        const token = await accessToken();
        const st = token ? await familyApi.deletionStatus(token) : null;
        const about = token && st ? await familyApi.getAboutYou(token) : null;
        verdict = recheckVerdict({ status: st, about: about === null ? null : about.ok ? { confirmed: about.about.confirmed } : null });
      } catch { verdict = 'unknown'; }
      if (!live) return;
      if (verdict === 'pass') { setOfflineOnly(null); await enterApp(); return; }
      if (verdict === 'negative') { await endOffline('membership_ended'); await supabase.auth.signOut({ scope: 'local' }); setStatus('signed_out'); setOfflineOnly(null); setIn(false); setScreen('signin'); return; }
      // no answer: stay on the saved copy and ask again, slower each time (2 s, 4 s ... at most 60 s)
      timer = setTimeout(() => { void attempt(n + 1); }, Math.min(60_000, 2000 * 2 ** n));
    };
    void attempt(0);
    return () => { live = false; if (timer) clearTimeout(timer); };
  }, [offlineOnly, online, offlineTry]); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveAbout(v: { full_name: string; date_of_birth: string }) {
    setAbout((a) => ({ ...a, status: 'saving' }));
    const run = enterRun.current; // an answer that arrives after the next account's checks began is nobody's: it neither moves them nor signs them out
    // '' when the token expired and could not be refreshed: nothing is sent (the server's 401 would read as "the account is gone")
    const token = await accessToken();
    const r = token ? await saveAboutReadBack(familyApi, token, v) : { ok: false as const, status: 0, code: 'offline' as const };
    if (run !== enterRun.current) return;
    // saved, but the session has ended meanwhile: the sign-in screen stays
    const passed = async () => { if (!signedInRef.current) return; setScreen('gate'); await afterAbout(uiRef.current); };
    if (r.ok && r.status === 'saved') { await passed(); return; }
    if (r.ok) {
      // Under 18: the server has already deleted the account. Clear the sign-in on the phone first, then draw the refusal (nothing typed is kept).
      // The flag goes up first, so the sign-out event below cannot carry the person away from the refusal; only OK goes to sign-in.
      refusedRef.current = true;
      await supabase.auth.signOut({ scope: 'local' });
      setIn(false);
      setAbout({ name: '', handover: false, status: 'under_18' });
      return;
    }
    // the account no longer exists (a lost answer): signed out, with no claim why
    if (r.code === 'gone') { await supabase.auth.signOut({ scope: 'local' }); setStatus('signed_out'); setIn(false); setAbout({ name: '', handover: false, status: 'idle' }); setScreen('signin'); return; }
    if (r.code === 'already_saved') { await passed(); return; }
    setAbout((a) => ({ ...a, status: r.code === 'unread' ? 'unsure' : 'failed' }));
  }

  // Boot: the lock preference, the stored session, then the link that opened the app.
  useEffect(() => {
    let live = true;
    sweepEngineTemps(); // a crash or a kill can leave picked-file copies and engine temporaries: they go at every start (security S5-A7 R3.3)
    void (async () => {
      // A failure to read the stored state must never leave the app on a blank boot screen. The lock preference already fails closed
      // (lockPreference.load); an unreadable session is treated as signed out, which shows the sign-in screen.
      // A missing preference means the lock is off (the default); only a read error means locked (lockPreference.load fails closed).
      // Neither read may wait forever: after 5 s the boot goes on, with the lock on and no session, so the sign-in screen still shows.
      const on = await Promise.race([lockPreference.load(), new Promise<boolean>((r) => setTimeout(() => r(true), 5000))]);
      let hasSession = false;
      try {
        hasSession = !!(await Promise.race([supabase.auth.getSession().then((x) => x.data.session), new Promise<null>((r) => setTimeout(() => r(null), 5000))]));
      } catch { /* unreadable session: signed out */ }
      if (!live) return;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      setLock(createAppLock({ now: () => Date.now(), enabled: on, backgroundMs: process.env.EXPO_PUBLIC_E2E_STANDIN === '1' ? (require('./lock-timeout.ts') as typeof import('./lock-timeout.ts')).E2E_BACKGROUND_LOCK_MS : undefined }));
      setIn(hasSession);
      setScreen(hasSession ? 'gate' : 'signin');
      if (hasSession) void enterApp();
      // Nothing is awaited between the first screen and this: a link held during boot must not wait on anything that may never answer (STORY-067).
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1') (require('./link-diagnostic.ts') as typeof import('./link-diagnostic.ts')).logStep('boot_done');
      inbox.bootDone();
    })();
    // every link, also one that arrived before this screen mounted, comes from early-links.ts, once
    const unsubscribeLinks = subscribeLinks((url, source) => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1') (require('./link-diagnostic.ts') as typeof import('./link-diagnostic.ts')).logStep(source);
      if (source === 'initial') inbox.receiveInitial(url); else handleUrl(url, 'event');
    });
    const { data: auth } = supabase.auth.onAuthStateChange((event) => {
      // Every way out ends here (the button, a removed member, account deletion, sign in again): the engine temporary copies of reports go with the session (STORY-080, THREAT_MODEL P-M5),
      // then the saved cards are wiped, and only then is the next screen drawn.
      if (event === 'SIGNED_OUT') { sweepEngineTemps(); clearEmergencyDrafts(); clearReviewAccess(); if (ends.endedByServer()) setStatus('signed_out'); purgeHttpCache(); void endOffline('unauthorized', () => { void sweepSettledWithin().then(() => { setOfflineOnly(null); setLookSetup(false); setLookOpen(false); setPick(null); setIn(false); setUi(newUiMode()); setScreen((s) => screenAfterSignedOut(s, refusedRef.current, removedRef.current)); }); }); }
    });
    return () => { live = false; unsubscribeLinks(); auth.subscription.unsubscribe(); };
  }, [inbox, handleUrl, setIn, enterApp, endOffline]);

  // A look that was not saved (offline or a failed save) is sent again when the app comes back and every 15 seconds while it waits.
  useEffect(() => {
    const again = () => { void ui.retry(); };
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') again(); });
    const id = look.sync === 'pending' ? setInterval(again, 15_000) : undefined;
    return () => { sub.remove(); if (id) clearInterval(id); };
  }, [ui, look.sync]);

  // The app lock follows the app going to the background and coming back (core decides: 5 minutes).
  useEffect(() => {
    if (!lock) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') lock.background();
      else if (s === 'active') lock.foreground();
      bump();
    });
    return () => sub.remove();
  }, [lock]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active' && signedInRef.current) void foregroundSync.onActive(); });
    return () => sub.remove();
  }, []);

  // The phone checks its family again whenever the app comes back to the front.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active' && signedInRef.current) void syncGroup(); });
    return () => sub.remove();
  }, [syncGroup]);

  // Told before the first tap: when the lock screen opens, check whether the phone still has a screen lock. Only 'none' means it has not;
  // an unknown level is never read as "no lock".
  useEffect(() => {
    if (!locked) return;
    let live = true;
    void device.screenLockState().then((st) => { if (live && st === 'none') setLockProblem('no_screen_lock'); });
    return () => { live = false; };
  }, [locked, device]);

  // FLAG_SECURE: a secure screen draws only once the window is secure (fail closed).
  useEffect(() => {
    let live = true;
    void security.show(effective).then((ok) => { if (live) setWindowSecure(isSecureScreen(effective) ? ok : false); });
    return () => { live = false; };
  }, [effective]);

  // The step's check starts when the person is past the gate, on any screen that is behind it; a sign-out resets it.
  const stepNow = stepApplies(screen, signedIn);
  useEffect(() => {
    if (!signedIn) { discRun.current++; setDisc((d) => (d.k === 'idle' ? d : { k: 'idle' })); return; } // eslint-disable-line react-hooks/set-state-in-effect
    if (!stepNow || disc.k !== 'idle') return;
    const run = ++discRun.current;
    setDisc({ k: 'checking' });
    void (async () => {
      const me = accountIdFromToken(await accessToken());
      const needed = me ? await disclaimerAck.due(me) : true;
      if (run === discRun.current) setDisc(needed ? { k: 'needed', status: 'ready' } : { k: 'done' });
    })();
  }, [signedIn, stepNow, disc.k]);
  // A queued acknowledgement is sent when the connection returns.
  useEffect(() => {
    if (!signedIn || !online) return;
    void (async () => { const me = accountIdFromToken(await accessToken()); if (me) await disclaimerAck.flush(me); })();
  }, [signedIn, online]);
  async function understand() {
    if (disc.k !== 'needed' || disc.status === 'saving') return;
    const run = discRun.current;
    setDisc({ k: 'needed', status: 'saving' });
    const me = accountIdFromToken(await accessToken());
    const r = me ? await disclaimerAck.acknowledge(me) : 'failed';
    if (run === discRun.current) setDisc(r === 'done' ? { k: 'done' } : { k: 'needed', status: 'error' });
  }
  // About and disclaimer: "Agreed on" only when the account's time can be read.
  useEffect(() => {
    if (screen !== 'settingsAbout') return;
    let live = true;
    void (async () => { const me = accountIdFromToken(await accessToken()); const r = me ? await disclaimerAck.check(me) : null; if (live && r) setAgreedAt(r.agreedAt); })();
    return () => { live = false; };
  }, [screen]);

  // STORY-067: the held link is acted on, once, as soon as nothing before Home is left to finish.
  useEffect(() => {
    if (!held) return;
    const step = heldInviteStep({ signedIn, screen, signingIn: status === 'busy', joining: joinBusy, savedCopy: offlineOnly !== null, unsavedWork: unsavedWork.held(), accountDeleted: deleted !== null, sameInvite: held.token === inviteToken });
    if (step === 'wait') return;
    setHeld((x) => (x === held ? null : x)); // eslint-disable-line react-hooks/set-state-in-effect -- a newer link may have arrived since this render: it stays
    if (step === 'member') { setProblem('member'); setScreen('problem'); }
    else if (step === 'invite') { setInvite((cur) => openInvite(cur, held.token)); setJoinError(null); setScreen('invite'); }
  }, [held, signedIn, screen, status, joinBusy, offlineOnly, unsaved, deleted, inviteToken]);

  // The invite preview, once per token.
  useEffect(() => {
    if (screen !== 'invite' || !inviteToken || inviteView(invite) !== 'loading') return;
    const seq = invite.seq;
    let live = true;
    const done = (value: PreviewValue) => { if (live) setInvite((cur) => withPreview(cur, seq, value)); };
    const diag = (result: string, status: number) => {
      // E2E build only (literal flag, stripped from release builds). Never the token.
      if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1') log('invite_preview', { errorCode: result === 'ok' ? 'ok' : result === 'timeout' ? 'timeout' : result === 'network' ? 'network' : result === 'rate_limited' ? 'rate_limited' : 'invite_unusable', count: status });
    };
    // The preview must answer within 10 s; a hang is a failed check, never an offer to join.
    const timeout = new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), 10_000));
    Promise.race([backend.invitePreviewDetailed(inviteToken), timeout]).then(
      (r) => {
        if (r === 'timeout') { diag('timeout', 0); done({ kind: 'failed' }); return; }
        const x = r.result;
        diag(x.ok ? 'ok' : x.code, r.status);
        done(x.ok ? { kind: 'ok', preview: { familyName: x.familyName, inviterFirstName: x.inviterFirstName, memberCount: x.memberCount } } : x.code === 'rate_limited' ? { kind: 'failed' } : { kind: 'unusable' });
      },
      () => { diag('network', 0); done({ kind: 'failed' }); },
    );
    return () => { live = false; };
  }, [screen, inviteToken, invite.seq]);  // eslint-disable-line react-hooks/exhaustive-deps

  // The person's own consent record for Settings, Your privacy.
  useEffect(() => {
    if (screen !== 'settingsPrivacy') return;
    let live = true;
    void (async () => {
      const token = await accessToken();
      const r = token ? await backend.myPrivacyConsent(token).catch(() => null) : null;
      const fam = token ? await familyApi.loadFamilyRows(token).catch(() => null) : null;
      const me = token ? accountIdFromToken(token) : null;
      const mine = fam && fam.ok ? fam.memberships.find((m) => m.account_id === me)?.role : undefined;
      if (live) { setRole(mine === 'owner' || mine === 'caregiver' || mine === 'member' || mine === 'viewer' ? mine : undefined); setConsentRec(r ?? 'failed'); }
    })();
    return () => { live = false; };
  }, [screen, consentTry]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (locked) return true; // the lock screen has no way back
      if (policyOpen) { setPolicyOpen(false); return true; }
      if (screen === 'emergencyWho') { if (!emergencyBack.current?.()) leaveCard(); return true; }
      if (screen === 'gate' && aside && (reconsent || updateNeeded)) { // STORY-110 AC12: Back leads to the screen the person came from
        if (aside === 'delete') closeAside('delete');
        else if (aside === 'transfer' || aside === 'people') ownerBack.current?.();
        else if (!exportBack.current?.()) { if (aside === 'download-first') setAside('delete'); else closeAside('download'); }
        return true;
      }
      if (screen === 'gate' && reconsent && consentBack.current) { consentBack.current(); return true; }
      if (screen === 'settingsPrivacy' && deleteOpen) { setDeleteOpen(false); return true; }
      if (screen === 'settingsPrivacy' && exportScope) { if (!exportBack.current?.()) setExportScope(null); return true; } // a running export asks "Stop making your file?" first
      if (screen === 'settingsPrivacy') { setScreen('settings'); return true; }
      if (screen === 'settingsAbout') { setScreen('settings'); return true; }
      if (screen === 'settings' && lookOpen) { setLookOpen(false); return true; }
      if (screen === 'settings') { setScreen('home'); return true; }
      if (screen === 'valuesToCheck' || screen === 'checkValue' || screen === 'unreadableRow' || screen === 'reportChecked') { if (!reviewBack.current?.()) setScreen(reviewOpen.current); return true; }
      if (screen === 'trends') { setScreen('home'); return true; }
      if (screen === 'report') { setReturning(true); setScreen(report?.from === 'activity' ? 'activity' : report?.from === 'home' ? 'home' : 'reports'); return true; }
      if (screen === 'reports') { setScreen('home'); return true; }
      if (screen === 'home' && look.mode === 'calm' && calmTab !== 'home') { setCalmTab('home'); return true; }
      if (screen === 'consent') { if (!joinBusy) consentBack.current?.(); return true; } // no step back while the join runs (design R1)
      // signed in ("already a member"), Back does what the screen's button does: the sign-in screen is never shown over a live session
      if (screen === 'problem' && signedInRef.current) { fromCard(); return true; }
      if (['useInvite', 'inviteOnly', 'invite', 'problem', 'joining'].includes(screen)) { leaveInvite(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [locked, policyOpen, screen, leaveInvite, joinBusy, lookOpen, look.mode, calmTab, exportScope, deleteOpen, reconsent, updateNeeded, report, aside, closeAside]); // eslint-disable-line react-hooks/exhaustive-deps

  // Where a sign-in or a join ends. If another ended first (two that overlapped), the session may now be another account's: nothing already loaded is kept.
  function signedInNow() {
    if (signedInRef.current) {
      const next = newUiMode(); uiRef.current = next; setUi(next);
      choiceStarted.current = false; setChoice(newChoice());
      discRun.current++; setDisc({ k: 'idle' });
    }
    setIn(true); void enterApp();
  }

  async function doSignIn() {
    if (signedInRef.current) { void enterApp(); return; } // a sign-in never starts over a live one: its checks run again
    setStatus('busy');
    const r = await signInWithGoogle({ google, auth: authPort });
    if (r.status === 'signed_in') { setStatus('idle'); setLockOffNotice(false); signedInNow(); }
    else if (signedInRef.current) setStatus('idle'); // a join ended first: a late refusal or cancel moves nobody
    else if (r.status === 'invite_only') { setStatus('idle'); setScreen('inviteOnly'); }
    else setStatus(r.status === 'cancelled' ? 'idle' : r.status);
  }

  async function acknowledgeAfterJoin() {
    try { const me = accountIdFromToken(await accessToken()); if (me) await disclaimerAck.acknowledge(me); } catch { /* the step shows after joining if this did not go through */ }
  }

  async function runJoin(token: string, consent: ConsentResult) {
    setJoinBusy(true); setJoinError(null);
    const r = await joinWithInvite({
      token, consent, google, auth: authPort,
      ...mobileJoinPorts({ backend, accessToken, signOutHere: () => supabase.auth.signOut({ scope: 'local' }) }),
    });
    // The person has just read the same text in CN-4: it is recorded as their acknowledgement, queued like any other (S5-B5), before the gate looks.
    // Still busy while it is saved, so Back cannot leave the consent screens.
    if (r.status === 'joined') await acknowledgeAfterJoin();
    setJoinBusy(false);
    // a slower sign-in ended first: a join that fails moves nobody and opens nothing over the live session
    if (signedInRef.current && r.status !== 'joined' && r.status !== 'member') { setInvite(clearInvite); return; }
    if (r.status === 'joined') { setInvite(clearInvite); signedInNow(); }
    // signed in, and no step before Home has run yet: the same path as any sign-in, and "already a member" waits for it like a tapped link
    else if (r.status === 'member') { setInvite(clearInvite); setHeld({ token, bound: true }); signedInNow(); }
    else if (r.status === 'unknown' || r.status === 'used' || r.status === 'expired') { setProblem(r.status); setScreen('problem'); }
    else if (r.status === 'offline' || r.status === 'failed') { setJoinError(r.status); setScreen('consent'); }
    else if (r.status === 'outdated') setScreen('joining'); // STORY-110 2b: in place of the joining step
  }

  // "Keep my account": the request is cancelled; consent is not restored, so the consent screens follow (afterKeep). The gate is checked again.
  async function keepAccount() {
    if (keeping.current) return;
    keeping.current = true;
    const run = enterRun.current;
    setDeletion((d) => (d ? { ...d, keep: 'busy' } : d));
    try {
      const token = await accessToken();
      const r = token ? await keepDeletedAccount({ cancel: () => familyApi.cancelDeletion(token), status: () => familyApi.deletionStatus(token) }) : 'failed';
      if (run !== enterRun.current) return;
      if (r !== 'ok' || afterKeep() !== 'consent') { setDeletion((d) => (d ? { ...d, keep: r === 'offline' ? 'offline' : 'failed' } : d)); return; }
      const fam = await familyApi.loadFamilyRows(token).catch(() => null);
      if (run !== enterRun.current) return;
      const isOwner = !!(fam && fam.ok && fam.memberships.find((m) => m.account_id === accountIdFromToken(token ?? ''))?.role === 'owner');
      setDeletion(null); setReconsent({ isOwner, familyCanSee: false, withdrewBefore: true, kept: true, busy: false, error: null, seq: 0 });
    } finally { keeping.current = false; }
  }
  // The person agrees again (CN-1 to CN-3); the server records both consents, then the gate runs as for any sign-in. `consent_missing`: the texts changed, so the check is made again.
  async function recordAgain() {
    setReconsent((g) => (g ? { ...g, busy: true, error: null } : g));
    const run = enterRun.current;
    const token = await accessToken().catch(() => '');
    const r = token
      ? await agreeAgain({ record: () => familyApi.recordConsentAgain(token, { privacyTextVersion: TEXT_VERSIONS.privacy_notice, familyTextVersion: TEXT_VERSIONS.family_visibility }), consent: () => backend.myPrivacyConsent(token) }, TEXT_VERSIONS.privacy_notice)
      : { ok: false as const, code: 'failed' as const };
    if (run !== enterRun.current) return;
    if (r.ok) { setReconsent(null); void enterApp(); return; }
    if (r.code === 'consent_missing' || r.code === 'consent_outdated') {
      const c = await agreeCheck.current?.recheckNow();
      if (run !== enterRun.current) return;
      // `consent_outdated`: a newer text replaced this app's, whether or not the check gets an answer.
      if (c?.decision === 'update' || r.code === 'consent_outdated') { const familyCanSee = c ? c.familyCanSee : reconsent?.familyCanSee ?? false; setReconsent(null); setUpdateNeeded({ familyCanSee, isOwner: reconsent?.isOwner ?? false }); return; }
    }
    // No answer: nothing is claimed about what was saved.
    setReconsent((g) => (g ? { ...g, busy: false, error: r.code === 'offline' ? 'unsure' : 'failed', seq: r.code === 'consent_missing' ? g.seq + 1 : g.seq } : g));
  }

  async function signOut() {
    await endOffline('sign_out');
    await supabase.auth.signOut({ scope: 'local' });
    sweepEngineTemps(); // leftover temporary copies of reports (THREAT_MODEL P-M5)
    await sweepSettledWithin(); // the copies of a report in hand are gone before the sign-in screen draws (security L-A7-1)
    purgeHttpCache(); // the network client keeps no disk cache; this removes any http-cache folder an older build left (STORY-080)
    setInvite(clearInvite); setJoinError(null); setProblem('unknown');
    setOfflineOnly(null); setIn(false); setStatus('idle'); setReconsent(null); setUpdateNeeded(null); setAskLater(null); setAside(null); setDataRow(null); setNewOwner(null); setCanDelete(false); agreeCheck.current = null; setScreen('signin'); setUi(newUiMode()); setLookSetup(false); setLookOpen(false); setPick(null);
  }

  async function unlock() {
    if (!lock) return;
    lock.requestUnlock();
    const r = await device.authenticate();
    if (r === 'success') { lock.authSucceeded(); setLockProblem(null); }
    else { lock.authCancelled(); setLockProblem(r === 'unavailable' ? 'no_screen_lock' : r === 'failed' ? 'failed' : null); }
    bump();
  }

  async function signInAgain() {
    // The phone has no screen lock now: the lock cannot be answered. Wipe the saved cards and the session, and sign in afresh.
    await endOffline('sign_out');
    await supabase.auth.signOut({ scope: 'local' });
    lock?.setEnabled(false);
    await lockPreference.save(false);
    setLockProblem(null); setLockOffNotice(true); setOfflineOnly(null); setIn(false); setScreen('signin'); bump();
    void doSignIn();
  }

  async function toggleLock(wantOn: boolean) {
    if (!lock) return;
    const st = await device.screenLockState();
    // An unknown level is not "no screen lock": say we could not check, and change nothing.
    if (wantOn && st === 'unknown') { setExplain('not_confirmed'); return; }
    const r = await decideLockToggleWithReason({ current: lock.snapshot().enabled, wantOn, deviceHasScreenLock: st === 'present', authenticate: () => device.authenticate() });
    lock.setEnabled(r.enabled);
    await lockPreference.save(r.enabled);
    setExplain(r.explain);
    bump();
  }

  // The literal flag lets Metro drop the self-test, and the module code it pulls in, from every build that is not the E2E build.
  if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1' && engineSelfTest) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { EnginesSelfTest } = require('./EnginesSelfTest.tsx') as typeof import('./EnginesSelfTest.tsx');
    return <EnginesSelfTest />;
  }
  if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1' && crash) throw crash;
  if (screen === 'boot' || !lock) return null;
  if (isSecureScreen(effective) && !windowSecure) return null;
  const deletionParts = { family: familyApi, token: accessToken, calm: look.mode === 'calm', signOutHere: async () => { await supabase.auth.signOut({ scope: 'local' }); }, wipeCache: async () => { await groupStore.clear(); await endOffline('deletion_requested'); } };
  const deletedHere = (r: DeleteResult) => { setOfflineOnly(null); setIn(false); setInvite(clearInvite); setStatus('idle'); setReconsent(null); setUpdateNeeded(null); setAskLater(null); setAside(null); setDataRow(null); setNewOwner(null); setCanDelete(false); agreeCheck.current = null; setUi(newUiMode()); setDeleted(r); };

  let body;
  if (deleted) {
    const none = () => {};
    body = <DeleteAccountScreen step="done" result={deleted} onDownloadFirst={none} onStart={none} onKeep={none} onConfirm={none} onConfirmLast={none} onTransfer={none} onRetry={none} onDone={() => { setDeleted(null); setScreen('signin'); }} />;
  } else if (locked) {
    body = <LockScreen onUnlock={() => void unlock()} problem={lockProblem} onOpenSystemSettings={() => void NativeLinking.openSettings()} onSignInAgain={() => void signInAgain()} />;
  } else if (offlineBody({ offlineOnly: offlineOnly !== null, locked, screen }) === 'emergency') {
    body = <EmergencyFlow key="ec-offline" api={familyApi} token={accessToken} store={emergencyStore} online={false} look={offlineOnly?.look ?? 'standard'} offlineOwn={offlineOnly?.own ?? null} canOpen={(url) => NativeLinking.canOpenURL(url)} onCall={(url) => { void NativeLinking.openURL(url).catch(() => {}); }} backRef={emergencyBack} onExit={leaveCard} />;
  } else if (stepNow && disc.k !== 'done') {
    // The step (or the check before it): Home is not drawn. The card is reachable from both, and Back from the card returns here.
    const status = disc.k !== 'needed' || (offlineOnly === null && ui.state().status === 'loading') ? 'checking' : disc.status;
    body = (
      <DisclaimerStep
        status={status} look={offlineOnly ? offlineOnly.look : look.mode} offline={!online}
        onUnderstand={() => void understand()} onSignOut={() => void signOut()} onEmergency={openCard}
      />
    );
  } else if (offlineBody({ offlineOnly: offlineOnly !== null, locked, screen }) === 'home') {
    body = <OfflineStart look={offlineOnly?.look ?? 'standard'} online={online} onOpenEmergency={openCard} onRetry={() => setOfflineTry((n) => n + 1)} />;
  } else if (screen === 'signin') {
    body = <SignInScreen status={status} notice={lockOffNotice} onContinueWithGoogle={() => void doSignIn()} onUseInvite={() => setScreen('useInvite')} onOpenPrivacy={() => setPolicyOpen(true)} />;
  } else if (screen === 'removed') {
    body = <RemovedScreen onOk={() => { removedRef.current = false; setStatus('idle'); setScreen('signin'); }} />;
  } else if (screen === 'inviteOnly') {
    body = <InviteOnlyScreen onBack={() => setScreen('signin')} onUseInvite={() => setScreen('useInvite')} />;
  } else if (screen === 'useInvite') {
    body = <UseInviteScreen allowedOrigins={inviteOrigins} onBack={() => setScreen('signin')} onToken={(tok) => { setInvite((cur) => openInvite(cur, tok)); setScreen('invite'); }} />;
  } else if (screen === 'problem' || unusable) {
    body = <InviteProblemScreen kind={unusable ? 'unknown' : problem} onBack={() => (signedIn ? fromCard() : leaveInvite())} />;
  } else if (screen === 'joining') {
    body = <JoinOutdatedScreen online={online} onBack={leaveInvite} />;
  } else if (screen === 'invite') {
    body = (
      <InviteScreen
        preview={preview?.kind === 'ok' ? preview.preview : null} loading={!preview} failed={preview?.kind === 'failed'} error={joinError}
        onJoin={() => setScreen('consent')} onNotNow={leaveInvite} onRetry={() => setInvite(retryInvite)}
      />
    );
  } else if (screen === 'consent' && inviteToken) {
    body = (
      <ConsentFlowScreen
        textVersions={TEXT_VERSIONS} memberCount={preview?.kind === 'ok' ? preview.preview.memberCount : 0} busy={joinBusy} error={joinError}
        onClosed={leaveInvite} onAcknowledged={(c) => void runJoin(inviteToken, c)} onOpenPolicy={() => setPolicyOpen(true)} backRef={consentBack}
      />
    );
  } else if (showLookSetup(screen, lookSetup, gate.failed)) {
    body = (
      <LookChoiceScreen
        variant="setup" selected={pick} onSelect={setPick}
        onSubmit={() => { if (pick) { void ui.choose(pick); setPick(null); setLookSetup(false); setScreen('home'); } }}
      />
    );
  } else if (screen === 'gate' && (updateNeeded || reconsent)) {
    // The line about the new owner goes when the person leaves the screen (3a).
    const leave = (to: 'download' | 'delete') => () => { setNewOwner(null); setCanDelete(false); setAside(to); };
    const data = { online, newOwner, canDelete, focusRow: dataRow, onFocused: clearDataRow, onDownload: leave('download'), onDelete: leave('delete') };
    const other = aside === 'delete' ? (
      <DeleteFlow {...deletionParts} onDeleted={(r) => { setReconsent(null); setUpdateNeeded(null); setAside(null); deletedHere(r); }} onDownloadFirst={() => setAside('download-first')} onTransfer={() => setAside('transfer')} onOpenPeople={() => setAside('people')} onBack={() => closeAside('delete')} />
    ) : aside === 'transfer' || aside === 'people' ? (
      <OwnerExit key={aside} api={familyApi} token={accessToken} kind={aside} online={online} fromUpdate={updateNeeded !== null} backRef={ownerBack} onBack={() => closeAside('delete')} onDone={() => { setCanDelete(true); closeAside('delete'); }} onTransferred={(name) => { setNewOwner(name); closeAside('delete'); }} />
    ) : aside ? (
      <ExportFlow scope="mine" source={exportSource} family={familyApi} token={accessToken} saf={saf} note={exportLeftover} online={online} backRef={exportBack} onBack={() => { if (aside === 'download-first') setAside('delete'); else closeAside('download'); }} />
    ) : null;
    body = <ScaleProvider scale={look.mode}>{updateNeeded
      ? other ?? <UpdateNeededScreen {...data} familyCanSee={updateNeeded.familyCanSee} isOwner={updateNeeded.isOwner} onSignOut={() => void signOut()} onEmergency={openCard} />
      : reconsent ? <ConsentFlowScreen key={reconsent.seq} textVersions={TEXT_VERSIONS} note={reconsent.kept || reconsent.withdrewBefore ? t('del.keptAgree') : undefined} memberCount={0 /* not known here: only the server can count, and it does so for an invite */} onClosed={() => { setReconsent(null); void signOut(); }} onAcknowledged={() => {}} onOpenPolicy={() => setPolicyOpen(true)} backRef={consentBack} again={{ ...data, aside: other, familyCanSee: reconsent.familyCanSee, withdrewBefore: reconsent.withdrewBefore, saving: reconsent.busy, error: reconsent.error, onAgree: () => void recordAgain(), onEmergency: openCard }} /> : null}</ScaleProvider>;
  } else if (screen === 'gate' && deletion) {
    body = <DeletionPendingScreen {...deletion} keepState={deletion.keep} onKeep={() => void keepAccount()} onSignOut={() => void signOut()} />;
  } else if (screen === 'gate') {
    body = <GateWaiting failed={gate.failed} onRetry={() => void enterApp()} />;
  } else if (screen === 'aboutYou') {
    body = (
      <AboutYouScreen
        online={online} key={about.status === 'under_18' ? 'refused' : 'form'} initialName={about.name} initialDate={about.date} handover={about.handover} status={about.status}
        today={todayInIndia(new Date())} onContinue={(v) => void saveAbout(v)} onOk={() => { refusedRef.current = false; setAbout({ name: '', handover: false, status: 'idle' }); setScreen('signin'); }}
      />
    );
  } else if (screen === 'valuesToCheck' || screen === 'checkValue' || screen === 'unreadableRow' || screen === 'reportChecked') {
    body = (
      <ScaleProvider scale={look.mode === 'calm' ? 'calm' : 'standard'}>
        <ReviewHost choice={choice} token={accessToken} online={online} family={familyApi} footer={<DisclaimerFooter />} backRef={reviewBack} onScreen={setScreen} resume={screen !== 'valuesToCheck'}
          onClose={() => setScreen(reviewOpen.current)} onSeeTrends={() => setScreen('trends')}
          // "See the report": Back from it goes to where the review was opened, or to where that report was
          onOpenReport={(id) => { setReturning(false); setReport((was) => (reviewOpen.current === 'report' && was?.id === id ? was : { id, from: reviewOpen.current === 'reports' ? 'reports' : 'home' })); setScreen('report'); }} />
      </ScaleProvider>
    );
  } else if (screen === 'reports') {
    body = <UploadHost api={familyApi} token={accessToken} online={online} look="standard" onActive={(a, maybeSaved) => { flowActive.current = a; flowMaybeSaved.current = maybeSaved; }}>{(entry) => <WithTabs current="reports" go={goTab} online={online} add={entry}><ReportsTab api={familyApi} token={accessToken} online={online} choice={choice} role={reportsRole} returnTo={returning && report?.from === 'reports' ? report.id : null} onReturned={() => setReturning(false)} onOpenReport={(id) => { setReturning(false); setReport({ id, from: 'reports' }); setScreen('report'); }} /></WithTabs>}</UploadHost>;
  } else if (screen === 'report' && report) {
    body = <ReportHost key={report.id} documentId={report.id} api={familyApi} token={accessToken} online={online} onGone={(gone) => forgetReport(choice, gone)} onBack={() => { setReturning(true); setScreen(report.from === 'activity' ? 'activity' : report.from === 'home' ? 'home' : 'reports'); }} />;
  } else if (screen === 'family' || screen === 'activity') {
    // the list of people is a page of the bottom bar, so "Add" must work there too; the steps behind it have no bar
    body = <UploadHost api={familyApi} token={accessToken} online={online} look={look.mode} onActive={(a, maybeSaved) => { flowActive.current = a; flowMaybeSaved.current = maybeSaved; }}>{(entry) => <FamilyFlow key={`${screen}:${leaveFromSettings}`} returnEntry={returning && report?.from === 'activity' ? report.entry ?? null : null} onOpenReport={(id, entry) => { setReturning(false); setReport({ id, from: 'activity', entry }); setScreen('report'); }} onFamilyRows={dropStaleCards} online={online} api={familyApi} token={accessToken} start={leaveFromSettings ? 'leave' : transferFirst && screen === 'family' ? 'transfer' : screen} onExit={() => { if (leaveFromSettings) { setLeaveFromSettings(false); setScreen('settings'); } else if (look.mode === 'calm') { setScreen('settingsPrivacy'); setDeleteOpen(true); } else setScreen('home'); }} tabs={look.mode === 'calm' || leaveFromSettings ? undefined : (list) => <WithTabs current="family" go={goTab} online={online} add={entry}>{list}</WithTabs>} />}</UploadHost>;
  } else if (screen === 'settings' && lookOpen) {
    const chosen = pick ?? look.mode;
    body = (
      <LookChoiceScreen
        variant="settings" calm={look.mode === 'calm'} selected={chosen} onSelect={setPick} onBack={() => setLookOpen(false)}
        onSubmit={() => { void ui.choose(chosen); setPick(null); setLookOpen(false); setScreen('home'); }}
      />
    );
  } else if (screen === 'settings') {
    body = (
      <SettingsScreen uiMode={look.mode} onSignOut={() => void signOut()} onOpenLook={() => { setPick(null); setLookOpen(true); }} roleLoading={look.mode === 'calm' && settingsRole === 'loading'} onLeave={look.mode === 'calm' && settingsRole !== null && settingsRole !== 'loading' && settingsRole !== 'owner' ? () => { setLeaveFromSettings(true); setScreen('family'); } : undefined}
        enabled={snap?.enabled ?? false} explain={explain} onToggle={(on) => void toggleLock(on)} onOpenSystemSettings={() => void NativeLinking.openSettings()}
        onOpenPrivacy={() => { setConsentRec(null); setExportScope(null); setDeleteOpen(false); setScreen('settingsPrivacy'); }} onOpenAbout={() => { setAgreedAt(null); setScreen('settingsAbout'); }} onBack={() => setScreen('home')}
      />
    );
  } else if (screen === 'settingsAbout') {
    body = <AboutScreen agreedOn={agreedAt} version={shownVersion(Constants.expoConfig?.version)} appName={t('home.title')} licences={LICENCES} look={look.mode} onBack={() => setScreen('settings')} />;
  } else if (screen === 'emergencyWho') {
    body = <EmergencyFlow key="ec" api={familyApi} token={accessToken} store={emergencyStore} online={online} look={look.mode} canOpen={(url) => NativeLinking.canOpenURL(url)} onFamilyRows={dropStaleCards} onCall={(url) => { void NativeLinking.openURL(url).catch(() => {}); }} backRef={emergencyBack} onExit={leaveCard} />;
  } else if (screen === 'settingsPrivacy') {
    body = deleteOpen ? (
      <DeleteFlow
        {...deletionParts}
        page={t('privacy.title')}
        onDeleted={(r) => { setDeleteOpen(false); deletedHere(r); }}
        onDownloadFirst={() => { setDeleteOpen(false); setExportScope('mine'); }} onTransfer={() => { setDeleteOpen(false); setTransferFirst(true); setScreen('family'); }} onOpenPeople={() => { setDeleteOpen(false); setTransferFirst(false); setScreen('family'); }} onBack={() => setDeleteOpen(false)}
      />
    ) : exportScope ? (
      <ExportFlow scope={exportScope} page={t('privacy.title')} source={exportSource} family={familyApi} token={accessToken} saf={saf} note={exportLeftover} online={online} backRef={exportBack} onBack={() => setExportScope(null)} />
    ) : consentRec && consentRec !== 'failed' ? (
      <ConsentSettings
        agreedAt={consentRec.grantedAt} policyVersion={consentRec.textVersion} role={role} onDownloadMine={() => setExportScope('mine')} onExportFamily={() => setExportScope('family')} onBack={() => setScreen('settings')} onOpenPolicy={() => setPolicyOpen(true)}
        onDeleteAccount={() => setDeleteOpen(true)}
      />
    ) : <HomeBlank onBack={() => setScreen('settings')} failed={consentRec === 'failed'} onRetry={() => { setConsentRec(null); setConsentTry((n) => n + 1); }} />;
  } else {
    // "See on report" on a Home card (STORY-028 AC-8): DF-4 over Home, as over a chart
    const summaryPage: SummaryPage = (source, o) => <SeeOnReport documentId={source.documentId} pageNo={source.pageNo ?? 1} valueId={source.valueId} api={familyApi} token={accessToken} online={o.online} returnTo={o.opener} onClose={o.close} />;
    const withSummary = (node: ReactNode) => <SummaryProvider page={summaryPage} choice={choice} read={summaryRead} family={familyApi} getToken={async () => (await accessToken()) || null} online={online} onOpenTrend={(_person, code) => { openTrendFromHome(code); if (look.mode === 'calm') setCalmTab('trends'); else setScreen('trends'); }} onOpenReports={() => { if (look.mode === 'calm') setCalmTab('reports'); else setScreen('reports'); }}>{node}</SummaryProvider>;
    // "Add a report" (S5-A7): the host owns the whole flow (picker, copies, screens) and hands the page its way in; a viewer gets none. The flow replaces the page while it is open.
    body = (
      <UploadHost api={familyApi} token={accessToken} online={online} look={look.mode} onActive={(a, maybeSaved) => { flowActive.current = a; flowMaybeSaved.current = maybeSaved; }}>
        {(entry) => look.mode === 'calm'
          ? withSummary(<CalmHost choice={choice} online={online} api={familyApi} token={accessToken} tab={calmTab} onTab={setCalmTab} onOpenReport={(id) => { setReturning(false); setReport({ id, from: 'home' }); setScreen('report'); }} returnReport={returning && report?.from === 'home' ? report.id : null} onReturned={() => setReturning(false)} onSettings={() => { setExplain(null); setScreen('settings'); }} onOpenEmergency={openCard} addReport={entry} />)
          : screen === 'trends'
            ? <WithTabs current="trends" go={goTab} online={online} add={entry}><TrendsPage look="standard" onLeave={() => setScreen('home')} onOpenReports={() => goTab('reports')} family={familyApi} choice={choice} token={accessToken} online={online} addReport={entry} /></WithTabs>
            : <WithTabs current="home" go={goTab} online={online} add={entry}>{withSummary(<HomeScreen choice={choice} token={accessToken} family={familyApi} online={online} footer={<DisclaimerFooter />} onOpenEmergency={openCard} onOpenSettings={() => { setExplain(null); setScreen('settings'); }} onOpenActivity={() => setScreen('activity')} />)}</WithTabs>}
      </UploadHost>
    );
  }

  return (
    // STORY-129: a person in Calm keeps the sizes they had on the screens without a Calm size
    <LookSizes calm={(offlineOnly ? offlineOnly.look : look.mode) === 'calm'}>
      {policyOpen ? <PolicyScreen onBack={() => setPolicyOpen(false)} onDeleteAccount={() => { if (DELETE_PAGE_URL) void NativeLinking.openURL(DELETE_PAGE_URL); }} /> : null}
      {/* Kept mounted while the policy is open, so the consent steps and what was typed survive. */}
      <View style={policyOpen ? { display: 'none' } : { flex: 1 }}>
        {/* Settings, the look page and Your privacy follow the current look; CM-1 at setup is always Standard (OD-023). */}
        <ScaleProvider scale={look.mode === 'calm' && (screen === 'settings' || screen === 'settingsPrivacy' || screen === 'family') ? 'calm' : 'standard'}><ReadMore active={(signedIn || !!offlineOnly) && !locked} look={(offlineOnly ? offlineOnly.look : look.mode) === 'calm' ? 'calm' : 'standard'}>{body}</ReadMore></ScaleProvider>
      </View>
      {/* after the main view, so it is drawn over Home, the tab bar and the button (lifted above them) */}
      {dropped && !locked && screen === 'home' ? <DroppedNote unsure={droppedUnsure} onDismiss={() => setDropped(false)} /> : null}
      {/* STORY-087: the sheet after a restart is in the person's look (offline: the one saved on the phone). It waits while the waiting screen is still reading the look, so it does not change size under TalkBack; where the look is never read (a pending deletion, a failed check) it is Standard, like the screen behind it. */}
      <ScaleProvider scale={(offlineOnly ? offlineOnly.look : look.mode) === 'calm' ? 'calm' : 'standard'}>
        <ExportLeftoverNotice note={exportLeftover} show={signedIn && !locked && !(screen === 'gate' && look.status === 'loading' && !offlineOnly && !deletion && !gate.failed)} />
      </ScaleProvider>
      {process.env.EXPO_PUBLIC_E2E_STANDIN === '1' && selfCheck ? <View testID={`db-selfcheck-${selfCheck}`} accessible accessibilityLabel={selfCheck} style={{ position: 'absolute', top: 80, left: 0, width: 96, height: 48, backgroundColor: selfCheck === 'pass' ? color.light.statusInRange : color.light.error }} /> : null}
    </LookSizes>
  );
}

function HomeBlank({ onBack, failed, onRetry }: { onBack: () => void; failed: boolean; onRetry: () => void }) {
  const { t } = useTranslation();
  // STORY-109: the contact is part of the app, so it is here also when the agreement cannot be read (no connection).
  return <SettingsLoading onBack={onBack} failed={failed} onRetry={onRetry} title={t('privacy.title')} retry={t('common.tryAgain')} loading={t('common.loading')}><Heading>{t('policy.who.title')}</Heading><PrivacyContact /></SettingsLoading>;
}
