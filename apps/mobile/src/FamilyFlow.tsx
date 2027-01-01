// The family screens wired to the server (FS-2 to FS-10, SI-7 to SI-9, SC-4). No decisions of its own: what a role may do, who is under 18, the
// reasons and the messages are core's and the screens'. This holds which screen is open and calls the functions through core's family client.
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Share } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  CONSENT_VERSIONS, accountIdFromToken, approvalInitial, approvalReducer, createPlace, buildFamily, loadActivityPage, buildLeave, consentKindForNewProfile, todayInIndia,
  personPage, isDenied, undoFailureReason, noteUndone, noteWithdrawn, withdrawnAfterRead, writeOutcome, type ActivityEntryView, type FamilyApi, type FamilyView, type LeaveView, type OpenInviteRow, type WithdrawalPreview, type WithdrawnProfile,
} from '@fhr/core';
import { ActivityScreen } from './ActivityScreen.tsx';
import { AddPersonScreen, type Relationship } from './AddPersonScreen.tsx';
import { ChildApprovalDialog } from './ChildApprovalDialog.tsx';
import { ChildConsentScreen } from './ChildConsentScreen.tsx';
import { FamilyScreen } from './FamilyScreen.tsx';
import { InviteCreateScreen, type InviteRole } from './InviteCreateScreen.tsx';
import { inviteShareText } from './invite-share.ts';
import { InviteReadyScreen } from './InviteReadyScreen.tsx';
import { LeaveRequestsScreen } from './LeaveRequestsScreen.tsx';
import { LeaveScreen } from './LeaveScreen.tsx';
import { Banner, Body, Button, Screen, Snackbar, Title } from './kit.tsx';
import { NotAllowedNotice } from './NotAllowedNotice.tsx';
import { OpenInvitesScreen } from './OpenInvitesScreen.tsx';
import { OwnerOnlyNotice } from './OwnerOnlyNotice.tsx';
import { PeopleAndRolesScreen } from './PeopleAndRolesScreen.tsx';
import { RemoveMemberDialog } from './RemoveMemberDialog.tsx';
import { RecordAgreementScreen, type AgreeMethod } from './RecordAgreementScreen.tsx';
import { PersonScreen } from './PersonScreen.tsx';
import { WithdrawConsentScreen } from './WithdrawConsentScreen.tsx';
import { RoleSheet, type ChangeableRole } from './RoleSheet.tsx';
import { QrCode } from './QrCode.tsx';
import { roleNameKey } from '@fhr/ui';
import { TransferOwnershipScreen } from './TransferOwnershipScreen.tsx';
import { PersonNotAddedScreen } from './PersonNotAddedScreen.tsx';
import { useUnsavedWork } from './unsaved-work.ts';
import { NewVersionButton, NoticeBack } from './update/GetNewVersion.tsx';

type Draft = { full_name: string; date_of_birth: string; relationship: Relationship };
type Step =
  | { k: 'list' } | { k: 'roles'; sheet?: string } | { k: 'transfer' } | { k: 'invite' } | { k: 'inviteReady'; link: string; expiresOn: string } | { k: 'invites' } | { k: 'leave' } | { k: 'requests' }
  | { k: 'add'; draft?: Draft } | { k: 'agree'; draft: Draft } | { k: 'child'; draft: Draft } | { k: 'undo'; kind: 'adult' | 'child'; id: string; name: string } | { k: 'activity' } | { k: 'person'; id: string } | { k: 'outdated'; name: string };

export interface FamilyFlowProps {
  api: FamilyApi;
  token: () => Promise<string>;
  online?: boolean;
  /** Which screen to open first: the Family list, Activity, "Leave the family" (from Calm Settings) or "Transfer ownership" (from the delete screen, STORY-088 AC13). */
  start: 'family' | 'activity' | 'leave' | 'transfer';
  /** Leaving the flow (Back from its first screen). */
  onExit: () => void;
  /** Standard: the list of people is a page of the bottom bar, drawn inside it, and then has no Back (STORY-132 AC10). */
  tabs?: (list: ReactNode) => ReactNode;
  /** Activity: opens the report an entry names (S5-B9). */
  onOpenReport?: (documentId: string, entryId: string) => void;
  /** The Activity entry whose report was open (focus returns to it). */
  returnEntry?: string | null;
  /** Draws a QR for exactly this value. Defaults to our own QrCode. */
  renderQr?: (value: string) => React.ReactNode;
  /** Every time the family is read from the server: lets the saved emergency cards drop a person who is no longer managed (handover, consent withdrawn, profile deleted). */
  onFamilyRows?: (rows: { profiles: { id: string; managed_by: string | null }[]; memberships: { account_id: string; own_profile_id: string | null }[] }, me: string, withdrawn: string[]) => void;
}

const PAGE = 50;
/** What one read of the family gave. `fresh`: the withdrawn list is the server's answer now, not the last one kept. */
interface Read { view: FamilyView; leave: LeaveView | null; withdrawn: WithdrawnProfile[]; fresh: boolean }

export function FamilyFlow(p: FamilyFlowProps) {
  const { t } = useTranslation();
  const { onFamilyRows } = p;
  const { api, token: getToken } = p;
  const today = todayInIndia(new Date());
  const [fam, setFam] = useState<FamilyView | null | 'loading' | 'failed'>('loading');
  const [step, setStep] = useState<Step>(p.start === 'activity' ? { k: 'activity' } : p.start === 'leave' ? { k: 'leave' } : p.start === 'transfer' ? { k: 'transfer' } : { k: 'list' });
  const [busy, setBusy] = useState<'idle' | 'working' | 'failed'>('idle');
  // "Add person" with its agreement steps, "Invite someone", and the new link (it is shown only here)
  useUnsavedWork(step.k === 'add' || step.k === 'agree' || step.k === 'child' || step.k === 'invite' || step.k === 'inviteReady');
  const [leftWithout, setLeftWithout] = useState<'capacity' | 'other' | null>(null);
  const [notParent, setNotParent] = useState(false);
  const [ticks, setTicks] = useState({ capacity: false, agreed: false, parent: false, agree: false });
  const [method, setMethod] = useState<AgreeMethod | null>(null);
  const [invite, setInvite] = useState<{ role: InviteRole | null; handover: boolean; forId: string | null; adult: boolean; email: string; rejected: boolean }>({ role: null, handover: false, forId: null, adult: false, email: '', rejected: false });
  const [picked, setPicked] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [doneName, setDoneName] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [snack, setSnack] = useState<{ id: string; name: string; role: ChangeableRole; prev: ChangeableRole } | null>(null);
  const [leave, setLeave] = useState<LeaveView | 'failed' | null>(null);
  const [asking, setAsking] = useState<'idle' | 'working' | 'failed'>('idle');
  const [removing, setRemoving] = useState<{ id: string; status: 'idle' | 'working' | 'failed' } | null>(null);
  const [deciding, setDeciding] = useState<{ confirmId: string | null; busy: 'idle' | 'working' | 'failed'; declined: boolean; id?: string; action?: 'approve' | 'decline' }>({ confirmId: null, busy: 'idle', declined: false });
  const [recorded, setRecorded] = useState<ReadonlySet<string>>(new Set());
  const [withdrawn, setWithdrawn] = useState<WithdrawnProfile[]>([]);
  const [wd, setWd] = useState<{ of: string; preview: WithdrawalPreview | null; status: 'ready' | 'saving' | 'error' | 'done' | 'not_allowed' } | null>(null);
  const [undoNotice, setUndoNotice] = useState<{ reason: 'expired' | 'not_allowed' | 'already' | 'old_text'; id: string } | null>(null);
  const [loadOffline, setLoadOffline] = useState(false);
  const [changeUnsure, setChangeUnsure] = useState(false); // a change got no answer and could not be read back: it may not be saved
  const [linkLost, setLinkLost] = useState(false); // the invite was asked for and the answer, with its link, never came
  const [rolesFailed, setRolesFailed] = useState(false);
  const [appr, dispatch] = useReducer(approvalReducer, approvalInitial);
  const [invites, setInvites] = useState<OpenInviteRow[] | null>(null);
  const [invitesFailed, setInvitesFailed] = useState<'offline' | 'failed' | null>(null);
  const [invitesTry, setInvitesTry] = useState(0);
  const [activity, setActivity] = useState<{ entries: ActivityEntryView[]; hasMore: boolean; status: 'idle' | 'loading' | 'error' | 'offline'; last?: string }>({ entries: [], hasMore: false, status: 'loading' });
  const online = p.online ?? true;
  // Every write remembers the screen (or the sheet) it was sent from; an answer says and moves something only while that is still open.
  const [page] = useState(createPlace);
  const [sheet] = useState(createPlace); // the sheet on top of a page: remove a member, approve a leave request
  useEffect(() => () => { page.leave(); sheet.leave(); }, [page, sheet]);

  const load = useCallback(async (onRead?: (now: Read) => void): Promise<Read | null> => {
    const token = await getToken();
    const me = accountIdFromToken(token);
    const r = await api.loadFamilyRows(token);
    if (!r.ok || !me) { setLoadOffline(!r.ok && r.code === 'offline'); setFam('failed'); return null; }
    const built = buildFamily(r, me, todayInIndia(new Date()));
    // The withdrawn list is a POST to the server. Ask only when a managed person (no sign-in, not waiting) is in the family: no one else can have been withdrawn, so a plain load stays read-only.
    const mayHaveWithdrawn = (built?.people ?? []).some((x) => !x.hasSignIn && !x.waiting);
    const [mine, gone] = await Promise.all([api.recordedProfiles(token), mayHaveWithdrawn ? api.listWithdrawn(token) : Promise.resolve(null)]);
    // A list that cannot be read is never "nobody": the last one read stands in, and with none the screen says it could not load.
    const list = gone ? withdrawnAfterRead(api, me, gone) : [];
    if (!list) { setLoadOffline(!!gone && !gone.ok && gone.code === 'offline'); setFam('failed'); return null; }
    setRecorded(new Set(mine)); setWithdrawn(list);
    onFamilyRows?.(r, me, list.map((w) => w.profileId));
    const fresh = !gone || gone.ok;
    // in the same render as the new family, so what follows from it is never drawn without it
    if (built) onRead?.({ view: built, leave: null, withdrawn: list, fresh });
    setChangeUnsure(false);
    setFam(built ? { ...built, people: built.people.map((x) => (list.some((w) => w.profileId === x.id) ? { ...x, withdrawn: true } : x)) } : built);
    // The leave requests and the report counts behind them. A failure here never hides the family: the leave screens say so themselves.
    const lr = built ? await api.loadLeaveRows(token) : null;
    const left = built && lr && lr.ok ? buildLeave(lr, built) : null;
    setLeave(left ?? (built ? 'failed' : null));
    if (!built) return null;
    return { view: built, leave: left, withdrawn: list, fresh };
  }, [api, getToken, onFamilyRows]);
  // Loads once on mount (the data comes from the server; the first state is 'loading').
  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect

  const loadActivity = useCallback(async (f: FamilyView, more: boolean) => {
    if (!online) { setActivity((a) => ({ ...a, status: 'offline' })); return; }
    const token = await getToken();
    setActivity((a) => ({ ...a, status: more ? a.status : 'loading' }));
    const r = await loadActivityPage(api, token, f, { limit: PAGE, before: more ? activity.last : undefined });
    if (!r.ok) { setActivity((a) => ({ ...a, status: r.code === 'offline' ? 'offline' : 'error' })); return; }
    setActivity((a) => ({ entries: [...(more ? a.entries : []), ...r.entries], hasMore: r.hasMore, status: 'idle', last: r.last ?? a.last }));
  }, [api, getToken, online, activity.last]);
  useEffect(() => { if (step.k === 'activity' && fam && fam !== 'loading' && fam !== 'failed') void loadActivity(fam, false); }, [step.k, fam, online]); // eslint-disable-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  useEffect(() => {
    if (step.k !== 'invites') return;
    let live = true;
    void (async () => {
      if (fam === 'loading' || fam === 'failed' || fam === null) return;
      const r = await api.listInvites(await getToken(), { groupId: fam.groupId });
      if (!live) return;
      // a failed read keeps the last list and is never an empty one
      if (r.ok) setInvites(r.invites);
      setInvitesFailed(r.ok ? null : r.code === 'offline' ? 'offline' : 'failed');
    })();
    return () => { live = false; };
  }, [step.k, fam, api, getToken, invitesTry]);

  // A step change keeps a list of invites that had some, and forgets an empty answer: "No open invites" is never said while the list is read again.
  const reset = () => { page.leave(); sheet.leave(); setInvites((x) => (x?.length ? x : null)); setWd(null); setRemoving(null); setAsking('idle'); setDeciding({ confirmId: null, busy: 'idle', declined: false }); setUndoNotice(null); dispatch({ t: 'dismiss' }); setDoneName(null); setRolesFailed(false); setBusy('idle'); setLeftWithout(null); setNotParent(false); setTicks({ capacity: false, agreed: false, parent: false, agree: false }); setMethod(null); setReading(false); setConfirming(false); setPicked(null); setLinkLost(false); };
  const go = (s: Step) => { reset(); setStep(s); };
  // Opened from Calm Settings (start 'leave'): Back and Cancel return there, not to the Family list.
  const toList = () => { if (p.start === 'leave') { p.onExit(); return; } go({ k: 'list' }); void load(); };
  const back = useCallback(() => {
    if (appr.id || appr.declined) { dispatch({ t: 'cancel' }); return; }
    if (undoNotice) { void load(); go({ k: 'person', id: undoNotice.id }); return; }
    if (step.k === 'outdated') { toList(); return; }
    if (step.k === 'list' || step.k === 'activity' || (step.k === 'leave' && p.start === 'leave')) { p.onExit(); return; }
    if ((step.k === 'agree' || (step.k === 'undo' && step.kind === 'adult')) && reading) { setReading(false); return; }
    if (step.k === 'agree' || (step.k === 'undo' && step.kind === 'adult')) { setLeftWithout(ticks.capacity ? 'other' : 'capacity'); return; }
    if (step.k === 'undo') { setNotParent(true); return; }
    if (step.k === 'child') { if (ticks.parent) toList(); else setNotParent(true); return; }
    if (removing) { sheet.leave(); setRemoving(null); return; }
    if (step.k === 'person') { if (wd) { if (wd.status !== 'saving') setWd(null); } else toList(); return; }
    if (step.k === 'roles') { if (step.sheet) setStep({ k: 'roles' }); else go({ k: 'list' }); return; }
    if (step.k === 'inviteReady' || step.k === 'invites') { go({ k: 'list' }); return; }
    go({ k: 'list' });
  }, [step, undoNotice, removing, ticks.capacity, ticks.parent, reading, appr.id, appr.declined, p]); // eslint-disable-line react-hooks/exhaustive-deps
  const backRef = useRef(back);
  useEffect(() => { backRef.current = back; });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { backRef.current(); return true; });
    return () => sub.remove();
  }, []);

  const framed = (node: ReactNode) => (p.tabs && step.k === 'list' ? p.tabs(node) : node);
  if (fam === 'loading') return framed(<Screen><Body muted live>{t('family.loading')}</Body></Screen>);
  if (fam === 'failed' || fam === null) {
    // After an agreement that may have been saved, "Try again" opens the list: the filled form would add the same person twice.
    const again = () => { if (changeUnsure && (step.k === 'add' || step.k === 'agree' || step.k === 'child')) go({ k: 'list' }); setFam('loading'); void load(); };
    return (
      <Screen footer={<Button kind="primary" label={t('common.tryAgain')} onPress={again} />}>
        {changeUnsure ? <Banner testID="family-change-unsure">{t('family.changeUnsure')}</Banner> : null}
        <Body>{!online || loadOffline ? t('family.needsConnection') : t('family.loadFailed')}</Body>
      </Screen>
    );
  }
  const f = fam;
  const isOwner = f.role === 'owner';
  const canAdd = isOwner || f.role === 'caregiver';
  const ownerStep = step.k === 'roles' || step.k === 'transfer' || step.k === 'invite' || step.k === 'inviteReady' || step.k === 'invites' || step.k === 'requests';
  const addStep = step.k === 'add' || step.k === 'agree' || step.k === 'child';
  if (ownerStep && !isOwner && !doneName) return <OwnerOnlyNotice onBack={toList} />;
  if (addStep && !canAdd) return <NotAllowedNotice onBack={toList} />;

  const withToken = async <T,>(fn: (token: string) => Promise<T>): Promise<T> => fn(await getToken());
  // A write with no answer may have been saved: the family is read again and the screen shows what is there. When it cannot be read, nothing is said about the write: the failed state with "Try again".
  const outcome = async (r: { ok: boolean; code?: string } | null, isDone: (now: Read) => boolean | null, onRead?: (now: Read) => void) => {
    const o = await writeOutcome(r, () => load(onRead), isDone);
    if (o === 'unread') { setFam('failed'); setChangeUnsure(true); }
    return o;
  };
  const hasRole = (accountId: string, role: string) => (now: Read) => now.view.members.some((m) => m.id === accountId && m.role === role);
  const isWithdrawn = (id: string) => (now: Read) => (now.fresh ? now.withdrawn.some((w) => w.profileId === id) : null);
  const isWaiting = (id: string) => (now: Read) => now.view.people.some((x) => x.id === id && x.waiting);
  const added = (before: FamilyView, name: string) => (now: Read) => now.view.people.some((x) => x.name === name.trim() && !before.people.some((y) => y.id === x.id));
  const toPerson = (id: string) => { void load(); go({ k: 'person', id }); };
  const create = async (d: Draft, consent: { textVersion: string; method: 'oral' | 'signed_form' | 'button' }) => {
    const stillHere = page.ask();
    setBusy('working');
    const r = await withToken((tk) => api.createProfile(tk, { groupId: f.groupId, fullName: d.full_name, dateOfBirth: d.date_of_birth, relationship: d.relationship, consent: { ...consent, attested: true } }));
    if (!r.ok && r.code === 'consent_outdated') { if (stillHere()) go({ k: 'outdated', name: d.full_name }); return; }
    const o = await outcome(r, added(f, d.full_name));
    if (!stillHere()) { if (r.ok) void load(); return; }
    if (o === 'done') toList(); else setBusy(o === 'failed' ? 'failed' : 'idle');
  };
  // Undoing a withdrawal records the agreement again for the same profile (STORY-101 AC10). It carries only the person's id and name, and sends the profile id, the method and the attestation: no other field is read or written.
  // Shows the screen at once ("Loading...") and fills in the server's dates; a failure shows "Try again" on the screen, a refusal the not-allowed notice.
  const loadPreview = (id: string) => {
    setWd({ of: id, preview: null, status: 'ready' });
    // A late answer fills only the screen that asked for it: same person, still open and still waiting for the dates.
    void withToken((tk) => api.previewWithdrawal(tk, id)).then((r) => setWd((s) => (s?.of !== id || s.preview !== null ? s : r.ok ? { of: id, preview: r.preview, status: 'ready' } : { of: id, preview: null, status: isDenied(r) ? 'not_allowed' : 'error' })));
  };
  const undo = async (id: string, kind: 'adult' | 'child', undoMethod: 'oral' | 'signed_form' | 'button') => {
    const stillHere = page.ask();
    setBusy('working');
    const u = await withToken((tk) => api.undoWithdrawal(tk, { profileId: id, method: undoMethod, attested: true, textVersion: kind === 'child' ? CONSENT_VERSIONS.parental : CONSENT_VERSIONS.managed_adult }));
    if (u.ok) { noteUndone(api, f.accountId, id); if (stillHere()) toPerson(id); else void load(); return; }
    if (u.code === 'offline') {
      const o = await outcome(u, (now) => (now.fresh ? !now.withdrawn.some((w) => w.profileId === id) : null));
      if (!stillHere()) return;
      if (o === 'done') toPerson(id); else setBusy(o === 'failed' ? 'failed' : 'idle');
      return;
    }
    if (!stillHere()) return;
    // The server's reason, in plain words: too late, not allowed, or already undone. Anything else is "Nothing was saved. Try again."
    const why = undoFailureReason(u);
    if (why) setUndoNotice({ reason: why, id }); else setBusy('failed');
  };

  if (step.k === 'outdated') return <PersonNotAddedScreen name={step.name} isOwner={isOwner} online={online} onBack={toList} />;
  if (step.k === 'add') {
    return (
      <AddPersonScreen
        key="add" today={today} online={online} initialName={step.draft?.full_name}
        onBack={toList}
        onContinue={(d) => go(consentKindForNewProfile(d.date_of_birth, todayInIndia(new Date())) === 'parental' ? { k: 'child', draft: d } : { k: 'agree', draft: d })}
      />
    );
  }
  // The server takes only the current text: this app is older, so it says so (design contract STORY-110, 4). "Download the new version" needs STORY-089, so it is not drawn yet.
  if (undoNotice?.reason === 'old_text' && step.k === 'undo') {
    return (
      <Screen footer={<NoticeBack testID="undo-notice-back" label={t('common.back')} onPress={() => toPerson(undoNotice.id)} />}>
        <Title testID="update-needed-title">{t('consent.update.title')}</Title>
        <Body live testID="undo-notice">{t('family.withdraw.undoLeft')}</Body>
        <NewVersionButton online={online} />
      </Screen>
    );
  }
  if (undoNotice && step.k === 'undo') {
    return (
      <Screen footer={<Button kind="primary" testID="undo-notice-back" label={t('common.back')} onPress={() => toPerson(undoNotice.id)} />}>
        <Title testID="undo-notice-title">{step.name}</Title>
        <Body live testID="undo-notice">{undoNotice.reason === 'expired' ? t('family.withdraw.undoExpired', { name: step.name }) : undoNotice.reason === 'already' ? t('family.withdraw.undoAlready') : t('family.withdraw.cannot', { name: step.name })}</Body>
      </Screen>
    );
  }
  if (step.k === 'agree' || (step.k === 'undo' && step.kind === 'adult')) {
    const undoId = step.k === 'undo' ? step.id : null;
    return (
      <RecordAgreementScreen
        name={step.k === 'undo' ? step.name : step.draft.full_name} online={online} status={busy === 'working' ? 'saving' : busy} capacityTicked={ticks.capacity} agreedTicked={ticks.agreed} method={method} notSaved={leftWithout}
        showText={reading} onRead={() => setReading(true)} onCloseText={() => setReading(false)} onCapacity={(on) => setTicks({ ...ticks, capacity: on })} onAgreed={(on) => setTicks({ ...ticks, agreed: on })}
        onMethod={setMethod} undo={undoId !== null}
        onSave={() => { if (!method) return; if (step.k === 'undo') void undo(step.id, 'adult', method); else void create(step.draft, { textVersion: CONSENT_VERSIONS.managed_adult, method }); }}
        onBack={back} onOk={undoId !== null ? () => toPerson(undoId) : toList}
      />
    );
  }
  if (step.k === 'child' || step.k === 'undo') {
    const undoId = step.k === 'undo' ? step.id : null;
    return (
      <ChildConsentScreen
        childName={step.k === 'undo' ? step.name : step.draft.full_name} online={online} status={busy === 'working' ? 'saving' : busy} parentTicked={ticks.parent} agreeTicked={ticks.agree} notParent={notParent}
        onTickParent={(on) => setTicks({ ...ticks, parent: on })} onTickAgree={(on) => setTicks({ ...ticks, agree: on })}
        undo={undoId !== null}
        onAgree={() => { if (step.k === 'undo') void undo(step.id, 'child', 'button'); else void create(step.draft, { textVersion: CONSENT_VERSIONS.parental, method: 'button' }); }}
        onCancel={() => { if (undoId !== null) setNotParent(true); else if (ticks.parent) toList(); else setNotParent(true); }} onOk={undoId !== null ? () => toPerson(undoId) : toList}
      />
    );
  }
  if (step.k === 'person') {
    const person = f.people.find((x) => x.id === step.id);
    if (!person) return <PersonScreen person={{ id: '', name: '', age: 0, hasLogin: false }} status="no_permission" canWithdraw={false} canUndo={false} withdrawal={null} now={new Date().toISOString()} onWithdraw={() => {}} onUndo={() => {}} onBack={toList} onRetry={() => {}} />;
    const page = personPage(f, person, recorded, withdrawn.find((x) => x.profileId === person.id));
    const w = withdrawn.find((x) => x.profileId === person.id);
    const kind = person.age >= 18 ? 'adult' : 'child';
    if (wd) {
      return (
        <WithdrawConsentScreen
          name={person.name} kind={kind} dates={wd.preview} hasOpenInvite={wd.preview?.hasOpenInvite ?? false} state={wd.status} online={online}
          mayUndo={page.mayUndo} onRetry={() => loadPreview(person.id)}
          onCancel={() => setWd(null)} onDone={wd.status === 'done' ? () => toPerson(person.id) : toList}
          onConfirm={() => {
            setWd({ ...wd, status: 'saving' });
            void withToken((tk) => api.withdrawConsent(tk, person.id)).then(async (r) => {
              const hasOpenInvite = wd.preview?.hasOpenInvite ?? false;
              // The result reaches only the screen that is saving for this person, never one opened since.
              const show = (next: typeof wd | null) => setWd((s) => (s?.of === person.id && s.status === 'saving' ? next : s));
              if (r.ok) { noteWithdrawn(api, f.accountId, person.id, r.dates); show({ of: person.id, preview: { ...r.dates, hasOpenInvite }, status: 'done' }); void load(); return; }
              if (r.code !== 'offline') { show({ of: person.id, preview: wd.preview, status: isDenied(r) ? 'not_allowed' : 'error' }); return; }
              let listed: WithdrawnProfile | undefined;
              const o = await outcome(r, isWithdrawn(person.id), (now) => { listed = now.withdrawn.find((w) => w.profileId === person.id); });
              show(o === 'done' && listed ? { of: person.id, preview: { ...listed, hasOpenInvite }, status: 'done' } : o === 'failed' ? { of: person.id, preview: wd.preview, status: 'error' } : null);
            });
          }}
        />
      );
    }
    return (
      <PersonScreen
        person={{ id: person.id, name: person.name, age: person.age, relationship: person.relationship, hasLogin: person.hasSignIn, waiting: person.waiting }} online={online} now={new Date().toISOString()}
        canWithdraw={page.canWithdraw} withdrawal={w ? { undoUntil: w.undoUntil, deleteBy: w.deleteBy } : null} canUndo={page.canUndo}
        onWithdraw={() => loadPreview(person.id)}
        onUndo={() => go({ k: 'undo', kind, id: person.id, name: person.name })}
        onBack={toList} onRetry={() => void load()}
      />
    );
  }
  const leaveGate = (
    <Screen footer={leave === 'failed' ? <Button kind="primary" testID="leave-retry" label={t('common.tryAgain')} onPress={() => { setLeave(null); void load(); }} /> : undefined}>
      <Body muted live={leave !== 'failed'}>{leave === 'failed' ? (!online ? t('family.needsConnection') : t('family.loadFailed')) : t('family.loading')}</Body>
    </Screen>
  );
  if (step.k === 'leave') {
    if (leave === null || leave === 'failed') return leaveGate;
    return (
      <LeaveScreen
        isOwner={isOwner} counts={leave.mine.counts} status={leave.mine.status === 'pending' ? 'pending' : 'form'} declined={leave.mine.status === 'declined'} busy={asking} online={online}
        onCancel={toList} onTransfer={() => go({ k: 'transfer' })}
        onCancelRequest={() => {
          const stillHere = page.ask();
          const say = (next: typeof asking) => { if (stillHere()) setAsking(next); };
          setAsking('working');
          // not_pending: it was decided or is gone; the reload shows what is true now.
          void withToken((tk) => api.cancelLeave(tk)).then(async (r) => {
            if (r.ok || r.code === 'not_pending') { say('idle'); await load(); return; }
            const o = await outcome(r, (now) => (now.leave ? now.leave.mine.status !== 'pending' : null));
            say(o === 'failed' ? 'failed' : 'idle');
          }, () => say('failed'));
        }}
        onConfirm={() => {
          const stillHere = page.ask();
          const say = (next: typeof asking) => { if (stillHere()) setAsking(next); };
          setAsking('working');
          void withToken((tk) => api.requestLeave(tk)).then(async (r) => {
            if (r.ok || r.code === 'owner_must_transfer') { say('idle'); await load(); return; }
            const o = await outcome(r, (now) => (now.leave ? now.leave.mine.status === 'pending' : null));
            say(o === 'failed' ? 'failed' : 'idle');
          }, () => say('failed'));
        }}
      />
    );
  }
  if (step.k === 'requests') {
    if (leave === null || leave === 'failed') return leaveGate;
    const decide = (id: string, approve: boolean) => {
      const onPage = page.ask(); const onSheet = sheet.ask();
      const say = (next: Parameters<typeof setDeciding>[0]) => { if (onPage() && onSheet()) setDeciding(next); };
      setDeciding((d) => ({ ...d, busy: 'working', declined: false, id, action: approve ? 'approve' : 'decline' }));
      void withToken((tk) => api.decideLeave(tk, { requestId: id, approve })).then(async (r) => {
        // A request that is no longer waiting (decided elsewhere, or the person left) is simply gone from the list after the reload.
        if (r.ok || r.code === 'not_pending' || r.code === 'not_found') { say({ confirmId: null, busy: 'idle', declined: r.ok && !approve }); await load(); return; }
        const asker = leave.forOwner.find((x) => x.id === id)?.accountId;
        let stayed = false;
        const o = await outcome(r, (now) => (now.leave ? !now.leave.forOwner.some((x) => x.id === id) : null), (now) => { stayed = now.view.members.some((m) => m.id === asker); });
        // gone from the list: "declined" only when the person is still in the family
        say((d) => (o === 'failed' ? { ...d, busy: 'failed' } : { confirmId: null, busy: 'idle', declined: o === 'done' && !approve && stayed }));
      }, () => say((d) => ({ ...d, busy: 'failed' })));
    };
    return (
      <LeaveRequestsScreen
        requests={leave.forOwner} confirmId={deciding.confirmId} busy={deciding.busy} workingId={deciding.id} action={deciding.action} online={online} declined={deciding.declined} onBack={toList}
        onApprove={(id) => { sheet.leave(); setDeciding({ confirmId: id, busy: 'idle', declined: false }); }} onCancelApprove={() => { sheet.leave(); setDeciding((d) => ({ ...d, confirmId: null, busy: 'idle' })); }}
        onConfirmApprove={() => { if (deciding.confirmId) decide(deciding.confirmId, true); }} onDecline={(id) => decide(id, false)}
      />
    );
  }
  if (step.k === 'roles') {
    const target = step.sheet ? f.members.find((m) => m.id === step.sheet) : undefined;
    const removeTarget = removing ? f.members.find((m) => m.id === removing.id) : undefined;
    return (
      <>
        <PeopleAndRolesScreen members={f.members} failed={rolesFailed} onOpen={(id) => { setRolesFailed(false); setStep({ k: 'roles', sheet: id }); }} onTransfer={() => go({ k: 'transfer' })} onBack={toList} />
        {target && target.role !== 'owner' ? (
          <RoleSheet
            name={target.name} current={target.role as ChangeableRole} online={online} onClose={() => setStep({ k: 'roles' })}
            onRemove={() => { sheet.leave(); setStep({ k: 'roles' }); setRemoving({ id: target.id, status: 'idle' }); }}
            onPick={(role) => { setRolesFailed(false); setStep({ k: 'roles' }); if (role === target.role) return; const prev = target.role as ChangeableRole; void withToken((tk) => api.changeRole(tk, { targetAccountId: target.id, role })).then(async (r) => {
              const o = await outcome(r, hasRole(target.id, role));
              if (o === 'done') setSnack({ id: target.id, name: target.name, role, prev }); else if (o === 'failed') setRolesFailed(true);
              if (r.ok || r.code !== 'offline') await load();
            }); }}
          />
        ) : null}
        {removeTarget && removing ? (
          <RemoveMemberDialog
            name={removeTarget.name} online={online} status={removing.status} onCancel={() => { sheet.leave(); setRemoving(null); }}
            onConfirm={() => {
              const onPage = page.ask(); const onSheet = sheet.ask();
              const say = (next: Parameters<typeof setRemoving>[0]) => { if (onPage() && onSheet()) setRemoving(next); };
              setRemoving({ id: removeTarget.id, status: 'working' });
              // Already gone (not_found) is the answer the owner wanted: the reload shows the list as it is.
              void withToken((tk) => api.removeMember(tk, { accountId: removeTarget.id })).then(async (r) => {
                if (r.ok || r.code === 'not_found') { say(null); await load(); return; }
                const o = await outcome(r, (now) => !now.view.members.some((m) => m.id === removeTarget.id));
                say(o === 'failed' ? { id: removeTarget.id, status: 'failed' } : null);
              }, () => say({ id: removeTarget.id, status: 'failed' }));
            }}
          />
        ) : null}
        {snack ? (
          <Snackbar
            testID="role-snackbar" undoLabel={t('common.undo')} message={t('family.roles.changed', { name: snack.name, role: t(roleNameKey[snack.role]) })} onDismiss={() => setSnack(null)}
            onUndo={() => { const x = snack; setSnack(null); void withToken((tk) => api.changeRole(tk, { targetAccountId: x.id, role: x.prev })).then(() => load()); }}
          />
        ) : null}
      </>
    );
  }
  if (step.k === 'transfer') {
    const candidates = f.members.filter((m) => m.role !== 'owner');
    return (
      <TransferOwnershipScreen
        candidates={candidates} selectedId={picked} confirming={confirming} online={online} doneName={doneName} onBack={toList}
        status={busy === 'working' ? 'working' : busy === 'failed' ? 'failed' : 'idle'}
        onSelect={setPicked} onTransfer={() => setConfirming(true)} onCancel={() => setConfirming(false)} onInvite={() => go({ k: 'invite' })}
        onConfirm={() => {
          const target = candidates.find((c) => c.id === picked);
          if (!target) return;
          const stillHere = page.ask();
          setBusy('working');
          void withToken((tk) => api.transferOwnership(tk, { targetAccountId: target.id })).then(async (r) => {
            const finish = () => { if (!stillHere()) return; setDoneName(target.name); setConfirming(false); setBusy('idle'); };
            if (r.ok) { finish(); void load(); return; }
            // `finish` runs with the new family, so the owner-only notice is never drawn in between
            const o = await outcome(r, hasRole(target.id, 'owner'), (now) => { if (hasRole(target.id, 'owner')(now)) finish(); });
            if (o !== 'done' && stillHere()) setBusy(o === 'failed' ? 'failed' : 'idle');
          });
        }}
      />
    );
  }
  if (step.k === 'invite') {
    return (
      <InviteCreateScreen
        people={f.managed} role={invite.role} handover={invite.handover} forPersonId={invite.forId} adultTicked={invite.adult} online={online}
        status={busy === 'working' ? 'creating' : busy === 'failed' ? 'failed' : 'idle'} onBack={toList}
        onRole={(role) => setInvite({ ...invite, role })} onForPerson={(forId) => setInvite({ ...invite, forId, email: '', rejected: false })} email={invite.email} emailRejected={invite.rejected} onEmail={(email) => setInvite({ ...invite, email, rejected: false })} onTick={(adult) => setInvite({ ...invite, adult })}
        onHandover={(handover) => setInvite({ ...invite, handover, forId: handover ? invite.forId : null, email: '', rejected: false })}
        onCreate={() => {
          if (!invite.role) return;
          const stillHere = page.ask();
          setBusy('working');
          void withToken((tk) => api.createInvite(tk, { groupId: f.groupId, role: invite.role as InviteRole, claimProfileId: invite.handover && invite.forId ? invite.forId : undefined, handoverEmail: invite.handover && invite.forId ? invite.email : undefined })).then((r) => {
            // Left the form: its link is not shown under another one. An invite that was (or may have been) made is in Open invites, which is read again.
            if (!stillHere()) { if (r.ok || r.code === 'offline') setInvitesTry((n) => n + 1); return; }
            if (r.ok) { setInvite({ role: null, handover: false, forId: null, adult: false, email: '', rejected: false }); go({ k: 'inviteReady', link: r.invite.link, expiresOn: r.invite.expiresOn }); } else if (r.code === 'invalid_email') { setInvite((x) => ({ ...x, rejected: true })); setBusy('idle'); } else if (r.code === 'offline') {
              // the link is given once and is lost: the open invites say whether one was made
              setBusy('idle'); setInvites(null); setInvitesFailed(null); setInvitesTry((n) => n + 1); go({ k: 'invites' }); setLinkLost(true);
            } else setBusy('failed');
          });
        }}
      />
    );
  }
  if (step.k === 'inviteReady') {
    const link = step.link;
    return (
      <InviteReadyScreen
        link={link} expiresOn={step.expiresOn} renderQr={p.renderQr ?? ((v) => <QrCode value={v} />)} onBack={toList}
        onShare={() => { void Share.share({ message: inviteShareText(link, t) }); }} onSeeOpen={() => go({ k: 'invites' })}
      />
    );
  }
  if (step.k === 'invites') {
    if (!invites?.length && (invitesFailed || invites === null)) {
      return (
        <Screen footer={invitesFailed ? <Button kind="primary" testID="invites-retry" label={t('common.tryAgain')} onPress={() => { setInvitesFailed(null); setInvites(null); setInvitesTry((n) => n + 1); }} /> : undefined}>
          {linkLost ? <Banner testID="invites-link-lost">{t('signin.open.linkLost')}</Banner> : null}
          <Body muted live={!invitesFailed}>{invitesFailed ? (!online || invitesFailed === 'offline' ? t('family.needsConnection') : t('family.loadFailed')) : t('family.loading')}</Body>
        </Screen>
      );
    }
    const rows = (invites ?? []).map((i) => ({ id: i.id, role: i.role, forName: i.forName, expiresOn: i.expiresOn, status: i.status }));
    return (
      <OpenInvitesScreen
        invites={rows} onAddPerson={() => go({ k: 'add' })} onBack={() => go({ k: 'list' })} linkLost={linkLost} online={online}
        onInvite={() => { setInvite({ role: null, handover: false, forId: null, adult: false, email: '', rejected: false }); go({ k: 'invite' }); }}
      />
    );
  }
  if (step.k === 'activity') {
    return <ActivityScreen entries={activity.entries} status={activity.status} hasMore={activity.hasMore} onLoadMore={() => void loadActivity(f, true)} onRetry={() => void loadActivity(f, false)} onBack={p.onExit} onOpenReport={p.onOpenReport} returnEntry={p.returnEntry} />;
  }
  const waitingChild = appr.id ? f.people.find((x) => x.id === appr.id) : undefined;
  const list = (
    <>
    <FamilyScreen
      role={f.role} people={f.people} online={online} onBack={p.tabs ? undefined : p.onExit}
      leaveRequests={isOwner && leave && leave !== 'failed' && leave.forOwner.length > 0 ? leave.forOwner.length : undefined} leaveDeclined={!isOwner && leave !== null && leave !== 'failed' && leave.mine.status === 'declined'}
      onOpenPerson={(id) => go({ k: 'person', id })} onApprove={(id) => dispatch({ t: 'open', id })} onAdd={() => go({ k: 'add' })} onInvite={() => go({ k: 'invite' })}
      onRoles={() => go({ k: 'roles' })} onRequests={() => go({ k: 'requests' })} onLeave={() => go({ k: 'leave' })}
    />
    {isOwner && (waitingChild || appr.declined) ? (
      <ChildApprovalDialog
        name={waitingChild?.name ?? ''} age={waitingChild?.age ?? 0} addedBy={waitingChild ? f.addedByName(waitingChild.id) : ''} online={online} confirming={appr.confirming}
        result={appr.declined ? 'declined' : null}
        status={appr.busy === 'working' ? (appr.confirming ? 'declining' : 'approving') : appr.busy === 'failed' ? 'failed' : 'idle'}
        onApprove={() => { if (!waitingChild) return; dispatch({ t: 'start' }); void withToken((tk) => api.approveChild(tk, waitingChild.id)).then(async (r) => { const o = await outcome(r, (now) => !isWaiting(waitingChild.id)(now)); dispatch({ t: o === 'done' ? 'approved' : o === 'failed' ? 'fail' : 'dismiss', id: waitingChild.id }); if (r.ok) await load(); }); }}
        onDecline={() => dispatch({ t: 'askDecline' })}
        onCancel={() => dispatch({ t: 'cancel' })}
        onConfirmDecline={() => { if (!waitingChild) return; dispatch({ t: 'start' }); void withToken((tk) => api.declineChild(tk, waitingChild.id)).then(async (r) => { const o = await outcome(r, (now) => !now.view.people.some((x) => x.id === waitingChild.id)); dispatch({ t: o === 'done' ? 'declined' : o === 'failed' ? 'fail' : 'dismiss', id: waitingChild.id }); if (r.ok) await load(); }); }}
      />
    ) : null}
    </>
  );
  return p.tabs ? p.tabs(list) : list;
}

