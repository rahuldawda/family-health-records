// The family screens wired to the server (FS-2 to FS-10, SI-7 to SI-9, SC-4), web. The owner-only screens and Add a person have addresses of their own
// (/family/roles, /family/transfer, /family/invite, /family/invites, /family/add), so a stale link shows the notice for a role that may not use them.
// No decisions of its own: roles, age rules, reasons and messages are core's and the screens'.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadFailed, Notice } from './look/Notice.tsx';
import {
  CONSENT_VERSIONS, accountIdFromToken, approvalInitial, approvalReducer, buildFamily, loadActivityPage, buildLeave, consentKindForNewProfile, todayInIndia,
  type ActivityEntryView, personPage, isDenied, undoFailureReason, noteUndone, noteWithdrawn, withdrawnAfterRead, writeOutcome, type FamilyApi, type FamilyView, type LeaveView, type OpenInviteRow, type WithdrawalPreview, type WithdrawnProfile,
} from '@fhr/core';
import { ActivityScreen } from './ActivityScreen.tsx';
import { ADD_PERSON_DRAFT, AddPersonScreen, type Relationship } from './AddPersonScreen.tsx';
import { ChildApprovalDialog } from './ChildApprovalDialog.tsx';
import { ChildConsentScreen } from './ChildConsentScreen.tsx';
import { clearEmergencyDrafts } from './emergency/drafts.ts';
import { clearFormDrafts, dropFormDraft } from './form-drafts.ts';
import { FamilyScreen } from './FamilyScreen.tsx';
import { LaptopFamily } from './LaptopFamily.tsx';
import { InviteCreateScreen, type InviteRole } from './InviteCreateScreen.tsx';
import { InviteReadyScreen } from './InviteReadyScreen.tsx';
import { LeaveRequestsScreen } from './LeaveRequestsScreen.tsx';
import { LeaveScreen } from './LeaveScreen.tsx';
import { NotAllowedNotice } from './NotAllowedNotice.tsx';
import { PageTitle } from './Heading.tsx';
import { PageHead, PageTop } from './look/PageTop.tsx';
import { PersonScreen } from './PersonScreen.tsx';
import { WithdrawConsentDialog } from './WithdrawConsentDialog.tsx';
import { OpenInvitesScreen } from './OpenInvitesScreen.tsx';
import { OwnerOnlyNotice } from './OwnerOnlyNotice.tsx';
import { PeopleAndRolesScreen } from './PeopleAndRolesScreen.tsx';
import { RemoveMemberDialog } from './RemoveMemberDialog.tsx';
import { RecordAgreementScreen, type AgreeMethod } from './RecordAgreementScreen.tsx';
import { RoleSheet, type ChangeableRole } from './RoleSheet.tsx';
import { roleNameKey } from '@fhr/ui';
import { hasInAppHistory, navigate, pathOf, type RouteName } from './router.ts';
import { QrCode } from './QrCode.tsx';
import { Snackbar } from './Snackbar.tsx';
import { TransferOwnershipScreen } from './TransferOwnershipScreen.tsx';
import { PersonNotAddedScreen } from './PersonNotAddedScreen.tsx';

/** Names seen on this device in this visit, so a person's page can show the name at once while the rest loads. */
const knownNames = new Map<string, string>();
/** Forgets the names when the person signs out, so the next person on this device never sees them. */
export const clearKnownNames = (): void => { knownNames.clear(); lostLink = false; clearEmergencyDrafts(); clearFormDrafts(); }; // every way out of the account calls this
/** An invite was asked for and the answer, with its link, never came: the next page, Open invites, says so (a new address is a new mount, so it cannot be state). */
let lostLink = false;
type Draft = { full_name: string; date_of_birth: string; relationship: Relationship };
type Sub = { k: 'form' } | { k: 'agree'; draft: Draft } | { k: 'child'; draft: Draft } | { k: 'undo'; kind: 'adult' | 'child'; id: string; name: string } | { k: 'withdraw'; of: string; preview: WithdrawalPreview | null; status: 'idle' | 'working' | 'failed' | 'done' | 'not_allowed' } | { k: 'ready'; link: string; expiresOn: string } | { k: 'sheet'; id: string };
const PAGE = 50;
/** What one read of the family gave. `fresh`: the withdrawn list is the server's answer now, not the last one kept. */
interface Read { view: FamilyView; leave: LeaveView | null; withdrawn: WithdrawnProfile[]; fresh: boolean }

export interface FamilyFlowProps {
  api: FamilyApi;
  token: () => Promise<string | null>;
  route: RouteName;
  /** The profile id of /family/person/<id>. */
  personId?: string | null;
  online?: boolean;
  /** Calm look: the leave page is reached from Settings, so Back and Cancel return there. */
  calm?: boolean;
  /** The laptop sidebar lists Family and Activity themselves (STORY-128), so neither has a Back to More. */
  sidebar?: boolean;
  /** On a laptop (STORY-133): the page of one person beside the list, and the ways from there to their results, reports and card. */
  onShow?: ((id: string, what: 'home' | 'reports' | 'emergency') => void) | undefined;
  /** On a phone each person has a page of their own instead of a place beside the list. */
  phone?: boolean;
  /** Calm has no Family entry: these pages are reached from "Delete my account", and "Back" on the list returns there (design contract STORY-110 3c). */
  fromDelete?: boolean;
  /** Draws a QR for exactly this value. Defaults to our own QrCode. */
  renderQr?: (value: string) => React.ReactNode;
}

/** On a phone Activity is opened from Home or Settings. */
const fromActivity = () => { if (hasInAppHistory()) history.back(); else navigate('/'); };

/** Sends the person Home (replacing this address) and draws nothing. */
function GoHome() {
  useEffect(() => { navigate('/', true); }, []);
  return null;
}

export function FamilyFlow(p: FamilyFlowProps) {
  const { t } = useTranslation();
  const { api, token: getToken } = p;
  const route = p.route;
  const online = p.online ?? true;
  const [fam, setFam] = useState<FamilyView | null | 'loading' | 'failed'>('loading');
  const [sub, setSub] = useState<Sub>({ k: 'form' });
  // The number of the preview request the open dialog waits for. Cancel moves it on, so a late answer cannot open the dialog again.
  const previewRun = useRef(0);
  const [busy, setBusy] = useState<'idle' | 'working' | 'failed'>('idle');
  const [leftWithout, setLeftWithout] = useState<'capacity' | 'other' | null>(null);
  const [notParent, setNotParent] = useState(false);
  const [reading, setReading] = useState(false);
  const [ticks, setTicks] = useState({ capacity: false, agreed: false, parent: false, agree: false });
  const [method, setMethod] = useState<AgreeMethod | null>(null);
  const [invite, setInvite] = useState<{ role: InviteRole | null; handover: boolean; forId: string | null; adult: boolean; email: string; rejected: boolean }>({ role: null, handover: false, forId: null, adult: false, email: '', rejected: false });
  const [picked, setPicked] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [doneName, setDoneName] = useState<string | null>(null);
  const [snack, setSnack] = useState<{ id: string; name: string; role: ChangeableRole; prev: ChangeableRole } | null>(null);
  const [recorded, setRecorded] = useState<ReadonlySet<string>>(new Set());
  const [withdrawn, setWithdrawn] = useState<WithdrawnProfile[]>([]);
  const [undoNotice, setUndoNotice] = useState<{ reason: 'expired' | 'not_allowed' | 'already' | 'old_text'; id: string } | null>(null);
  const [loadOffline, setLoadOffline] = useState(false);
  // The name of the person who was not added because this page shows an older consent text (design contract STORY-110, 2a).
  const [notAdded, setNotAdded] = useState<string | null>(null);
  const [changeUnsure, setChangeUnsure] = useState(false); // a change got no answer and could not be read back: it may not be saved
  const [leaveAdd, setLeaveAdd] = useState(false); // "Try again" after such an agreement: the list, never the filled form
  const [linkLost] = useState(() => route === 'familyInvites' && lostLink);
  useEffect(() => { if (route === 'familyInvites') lostLink = false; }, [route]);
  const [rolesFailed, setRolesFailed] = useState(false);
  const [leave, setLeave] = useState<LeaveView | 'failed' | null>(null);
  const [asking, setAsking] = useState<'idle' | 'working' | 'failed'>('idle');
  const [removing, setRemoving] = useState<{ id: string; status: 'idle' | 'working' | 'failed' } | null>(null);
  const [deciding, setDeciding] = useState<{ confirmId: string | null; busy: 'idle' | 'working' | 'failed'; declined: boolean; id?: string; action?: 'approve' | 'decline' }>({ confirmId: null, busy: 'idle', declined: false });
  const [appr, dispatch] = useReducer(approvalReducer, approvalInitial);
  const [invites, setInvites] = useState<OpenInviteRow[] | null>(null);
  const [invitesFailed, setInvitesFailed] = useState<'offline' | 'failed' | null>(null);
  const [invitesTry, setInvitesTry] = useState(0);
  const [activity, setActivity] = useState<{ entries: ActivityEntryView[]; hasMore: boolean; status: 'idle' | 'loading' | 'error' | 'offline'; last?: string }>({ entries: [], hasMore: false, status: 'loading' });

  const load = useCallback(async (onRead?: (now: Read) => void): Promise<Read | null> => {
    const token = await getToken();
    const me = token ? accountIdFromToken(token) : null;
    // A person's page asks for everything at once: one round trip, so the page is whole before the connection can drop. Elsewhere the withdrawn list (a POST) is asked for only when a managed person could be in it.
    const onPerson = route === 'familyPerson';
    const [r, mineAll, goneAll] = token && me
      ? await Promise.all([api.loadFamilyRows(token), onPerson ? api.recordedProfiles(token) : Promise.resolve(null), onPerson ? api.listWithdrawn(token) : Promise.resolve(null)])
      : [null, null, null] as const;
    if (!token || !r || !r.ok || !me) { setLoadOffline(r !== null && !r.ok && r.code === 'offline'); setFam('failed'); return null; }
    const built = buildFamily(r, me, todayInIndia(new Date()));
    const mayHaveWithdrawn = (built?.people ?? []).some((x) => !x.hasSignIn && !x.waiting);
    const mine = mineAll ?? await api.recordedProfiles(token);
    const gone = onPerson ? goneAll : mayHaveWithdrawn ? await api.listWithdrawn(token) : null;
    // A list that cannot be read is never "nobody": the last one read stands in, and with none the screen says it could not load.
    const list = gone ? withdrawnAfterRead(api, me, gone) : [];
    if (!list) { setLoadOffline(!!gone && !gone.ok && gone.code === 'offline'); setFam('failed'); return null; }
    setRecorded(new Set(mine)); setWithdrawn(list);
    for (const x of built?.people ?? []) knownNames.set(x.id, x.name);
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
  }, [api, getToken, route]);
  // Loads once on mount (the data comes from the server; the first state is 'loading').
  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect

  useEffect(() => { if (leaveAdd && route === 'familyAdd' && fam && fam !== 'loading' && fam !== 'failed') navigate('/family', true); }, [leaveAdd, route, fam]);

  // The caller gives this component `key={route}`, so a new address starts from a clean state.

  const loadActivity = useCallback(async (f: FamilyView, more: boolean) => {
    if (!online) { setActivity((a) => ({ ...a, status: 'offline' })); return; }
    const token = await getToken();
    if (!token) { setActivity((a) => ({ ...a, status: 'error' })); return; }
    setActivity((a) => ({ ...a, status: more ? a.status : 'loading' }));
    const r = await loadActivityPage(api, token, f, { limit: PAGE, before: more ? activity.last : undefined });
    if (!r.ok) { setActivity((a) => ({ ...a, status: r.code === 'offline' ? 'offline' : 'error' })); return; }
    setActivity((a) => ({ entries: [...(more ? a.entries : []), ...r.entries], hasMore: r.hasMore, status: 'idle', last: r.last ?? a.last }));
  }, [api, getToken, online, activity.last]);
  useEffect(() => { if (route === 'activity' && fam && fam !== 'loading' && fam !== 'failed') void loadActivity(fam, false); }, [route, fam, online]); // eslint-disable-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  useEffect(() => {
    if (route !== 'familyInvites' || !fam || fam === 'loading' || fam === 'failed') return;
    let live = true;
    void (async () => {
      const token = await getToken();
      const r = token ? await api.listInvites(token, { groupId: fam.groupId }) : null;
      if (!live) return;
      // a failed read keeps the last list and is never an empty one
      if (r && r.ok) setInvites(r.invites);
      setInvitesFailed(r && r.ok ? null : r && r.code === 'offline' ? 'offline' : 'failed');
    })();
    return () => { live = false; };
  }, [route, fam, api, getToken, invitesTry]);

  if (route === 'familyPerson' && !changeUnsure && p.personId && (fam === 'loading' || fam === 'failed' || fam === null)) {
    // The person's name at once, with "Loading..." or the load failure, through the page's own states.
    return <PersonScreen person={{ id: p.personId, name: knownNames.get(p.personId) ?? t('nav.family'), age: 0, hasLogin: false }} status={fam === 'loading' ? 'loading' : 'error'} canWithdraw={false} canUndo={false} withdrawal={null} online={online} now={new Date().toISOString()} onWithdraw={() => {}} onUndo={() => {}} onBack={() => navigate('/family')} onRetry={() => { setFam('loading'); void load(); }} />;
  }
  // While a page reads, and when it could not, it has its title and its way back at once (Standard). Calm draws the words alone, as before.
  const plainly = (body: React.ReactNode) => {
    if (!p.sidebar) return <main className="page">{body}</main>;
    if (route === 'family') return <><PageTop heading={<PageTitle className={p.phone ? 'look-top__title look-top__title--large' : 'look-top__title'}>{t('family.list.title')}</PageTitle>} /><main className="look-page">{body}</main></>;
    const back = route === 'activity' ? (p.phone ? fromActivity : undefined) : route === 'familyAdd' ? undefined : () => navigate('/family');
    return <main className="page"><PageHead onBack={back}><PageTitle>{route === 'familyAdd' ? t('family.add.title') : route === 'familyRoles' ? t('family.roles.title') : route === 'familyTransfer' ? t('family.transfer.title') : route === 'familyInvite' ? t('signin.new.title') : route === 'familyInvites' ? t('signin.open.title') : route === 'familyRequests' ? t('family.requests.title') : route === 'familyLeave' ? t('family.leave.title') : route === 'activity' ? t('activity.title') : t('family.list.title')}</PageTitle></PageHead>{body}</main>;
  };
  if (fam === 'loading') return plainly(<p role="status">{t('family.loading')}</p>);
  if (fam === 'failed' || fam === null) {
    return plainly(
      <>
        {changeUnsure ? Notice({ live: 'status', testId: 'family-change-unsure', children: t('family.changeUnsure') }) : null}
        {loadFailed(t, { calm: 'box', live: 'alert', offline: !online || loadOffline, words: !online || loadOffline ? t('family.needsConnection') : t('family.loadFailed'), onRetry: () => { if (changeUnsure && route === 'familyAdd') setLeaveAdd(true); setFam('loading'); void load(); } })}
      </>,
    );
  }
  if (leaveAdd && route === 'familyAdd') return plainly(<p role="status">{t('family.loading')}</p>);
  const f = fam;
  const isOwner = f.role === 'owner';
  const canAdd = isOwner || f.role === 'caregiver';
  const toList = () => { void load(); navigate(p.calm ? '/settings' : '/family'); };
  // in the sidebar Family and Activity are destinations of their own, so they have no Back
  const toMore = p.sidebar ? undefined : () => navigate('/more');
  const toPerson = (id: string) => { void load(); setSub({ k: 'form' }); setBusy('idle'); setTicks({ capacity: false, agreed: false, parent: false, agree: false }); setMethod(null); setNotParent(false); setLeftWithout(null); navigate(`/family/person/${id}`); };
  const ownerRoute = route === 'familyRoles' || route === 'familyTransfer' || route === 'familyInvite' || route === 'familyInvites' || route === 'familyRequests';
  if (ownerRoute && !isOwner && !doneName) return <OwnerOnlyNotice onBack={toList} />;
  if (route === 'familyAdd' && !canAdd) return <NotAllowedNotice onBack={toList} />;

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
  if (notAdded !== null) return <PersonNotAddedScreen name={notAdded} isOwner={isOwner} online={online} onReload={() => location.reload()} onBack={toList} />;

  const create = async (d: Draft, consent: { textVersion: string; method: 'oral' | 'signed_form' | 'button' }) => {
    setBusy('working');
    const token = await getToken();
    const r = token ? await api.createProfile(token, { groupId: f.groupId, fullName: d.full_name, dateOfBirth: d.date_of_birth, relationship: d.relationship, consent: { ...consent, attested: true } }) : null;
    if (r && !r.ok && r.code === 'consent_outdated') { setBusy('idle'); setNotAdded(d.full_name); return; }
    const o = await outcome(r, added(f, d.full_name));
    if (o === 'done') { dropFormDraft(ADD_PERSON_DRAFT); toList(); } else setBusy(o === 'failed' ? 'failed' : 'idle');
  };
  // Undoing a withdrawal records the agreement again for the same profile (STORY-101 AC10). It carries only the person's id and name, and sends the profile id, the method and the attestation: no other field is read or written.
  const undo = async (id: string, kind: 'adult' | 'child', method: 'oral' | 'signed_form' | 'button') => {
    setBusy('working');
    const token = await getToken();
    const u = token ? await api.undoWithdrawal(token, { profileId: id, method, attested: true, textVersion: kind === 'child' ? CONSENT_VERSIONS.parental : CONSENT_VERSIONS.managed_adult }) : null;
    if (u && u.ok) { noteUndone(api, f.accountId, id); toPerson(id); return; }
    if (u && !u.ok && u.code === 'offline') {
      const o = await outcome(u, (now) => (now.fresh ? !now.withdrawn.some((w) => w.profileId === id) : null));
      if (o === 'done') toPerson(id); else setBusy(o === 'failed' ? 'failed' : 'idle');
      return;
    }
    // The server's reason, in plain words: too late, not allowed, or already undone. Anything else is "Nothing was saved. Try again."
    const why = u && !u.ok ? undoFailureReason(u) : null;
    if (why) setUndoNotice({ reason: why, id }); else setBusy('failed');
  };
  // Shows the dialog at once ("Loading...") and fills in the server's dates; a failure shows "Try again" in the dialog, a refusal the not-allowed notice.
  const loadPreview = (id: string) => {
    const asked = ++previewRun.current;
    setSub({ k: 'withdraw', of: id, preview: null, status: 'idle' });
    void (async () => {
      const token = await getToken();
      const r = token ? await api.previewWithdrawal(token, id) : null;
      if (asked !== previewRun.current) return;
      const next: Sub = r && r.ok ? { k: 'withdraw', of: id, preview: r.preview, status: 'idle' } : { k: 'withdraw', of: id, preview: null, status: r && isDenied(r) ? 'not_allowed' : 'failed' };
      // A late answer fills only the dialog that asked for it: same person, still open and still waiting for the dates.
      setSub((s) => (s.k === 'withdraw' && s.of === id && s.preview === null ? next : s));
    })();
  };
  const run = async <T extends { ok: boolean }>(fn: (token: string) => Promise<T>): Promise<T | null> => {
    const token = await getToken();
    return token ? fn(token) : null;
  };

  const agreeScreen = (name: string, onSave: (method: 'oral' | 'signed_form' | 'button') => void, undoFor?: string) => (
    <RecordAgreementScreen
      name={name} online={online} status={busy === 'working' ? 'saving' : busy} capacityTicked={ticks.capacity} agreedTicked={ticks.agreed} method={method} notSaved={leftWithout} undo={!!undoFor}
      showText={reading} onRead={() => setReading(true)} onCloseText={() => setReading(false)}
      onCapacity={(on) => setTicks({ ...ticks, capacity: on })} onAgreed={(on) => setTicks({ ...ticks, agreed: on })} onMethod={setMethod}
      onSave={() => { if (method) onSave(method); }}
      onBack={() => setLeftWithout(ticks.capacity ? 'other' : 'capacity')} onOk={undoFor ? () => toPerson(undoFor) : toList}
    />
  );
  const childScreen = (name: string, onAgree: () => void, undoFor?: string) => (
    <ChildConsentScreen
      childName={name} online={online} status={busy === 'working' ? 'saving' : busy} parentTicked={ticks.parent} agreeTicked={ticks.agree} notParent={notParent} undo={!!undoFor}
      onTickParent={(on) => setTicks({ ...ticks, parent: on })} onTickAgree={(on) => setTicks({ ...ticks, agree: on })}
      onAgree={onAgree}
      // Cancel never saves. When the person is the parent (ticked) it goes straight back; when not, the page says who to ask (add), or that the withdrawal stands (undo).
      onCancel={() => { if (undoFor) setNotParent(true); else if (ticks.parent) toList(); else setNotParent(true); }} onOk={undoFor ? () => toPerson(undoFor) : toList}
    />
  );
  if (route === 'familyPerson') {
    const person = p.personId ? f.people.find((x) => x.id === p.personId) : undefined;
    if (!person) return <PersonScreen person={{ id: '', name: '', age: 0, hasLogin: false }} status="no_permission" canWithdraw={false} canUndo={false} withdrawal={null} now={new Date().toISOString()} onWithdraw={() => {}} onUndo={() => {}} onBack={toList} onRetry={() => {}} />;
    if (undoNotice) {
      // The server takes only the current text: this page is older, so it says so and offers the newer page (design contract STORY-110, 4).
      if (undoNotice.reason === 'old_text') return (
        <main className="page">
          <PageHead><PageTitle testId="update-needed-title">{t('consent.update.titleWeb')}</PageTitle></PageHead>
          <p role="alert" data-testid="undo-notice">{t('family.withdraw.undoLeft')}</p>
          <button type="button" className="btn btn-primary" data-testid="update-needed-get" onClick={() => location.reload()}>{t('consent.update.reload')}</button>
          <button type="button" className="btn btn-text" data-testid="undo-notice-back" onClick={() => { const id = undoNotice.id; setUndoNotice(null); toPerson(id); }}>{t('common.back')}</button>
        </main>
      );
      return (
        <main className="page">
          <PageHead><PageTitle testId="undo-notice-title" docTitle={t('family.list.title')}>{person.name}</PageTitle></PageHead>
          <p role="alert" data-testid="undo-notice">{undoNotice.reason === 'expired' ? t('family.withdraw.undoExpired', { name: person.name }) : undoNotice.reason === 'already' ? t('family.withdraw.undoAlready') : t('family.withdraw.cannot', { name: person.name })}</p>
          <button type="button" className="btn btn-primary" data-testid="undo-notice-back" autoFocus onClick={() => { const id = undoNotice.id; setUndoNotice(null); toPerson(id); }}>{t('common.back')}</button>
        </main>
      );
    }
    if (sub.k === 'undo') return sub.kind === 'child' ? childScreen(sub.name, () => void undo(sub.id, 'child', 'button'), sub.id) : agreeScreen(sub.name, (m) => void undo(sub.id, 'adult', m), sub.id);
    const page = personPage(f, person, recorded, withdrawn.find((w) => w.profileId === person.id));
    const w = withdrawn.find((x) => x.profileId === person.id);
    const kind = person.age >= 18 ? 'adult' : 'child';
    const withdraw = sub.k === 'withdraw' ? sub : null;
    return (
      <>
        <PersonScreen
          person={{ id: person.id, name: person.name, age: person.age, relationship: person.relationship, hasLogin: person.hasSignIn, waiting: person.waiting }} online={online} now={new Date().toISOString()}
          canWithdraw={page.canWithdraw} withdrawal={w ? { undoUntil: w.undoUntil, deleteBy: w.deleteBy } : null} canUndo={page.canUndo}
          onWithdraw={() => loadPreview(person.id)}
          onUndo={() => setSub({ k: 'undo', kind: kind === 'child' ? 'child' : 'adult', id: person.id, name: person.name })}
          onBack={toList} onRetry={() => void load()} onShow={p.phone && p.onShow ? (what) => p.onShow!(person.id, what) : undefined}
        />
        {withdraw ? (
          <WithdrawConsentDialog
            name={person.name} kind={kind} dates={withdraw.preview} hasOpenInvite={withdraw.preview?.hasOpenInvite ?? false} online={online}
            state={withdraw.status === 'working' ? 'saving' : withdraw.status === 'failed' ? 'error' : withdraw.status === 'done' ? 'done' : withdraw.status === 'not_allowed' ? 'not_allowed' : 'ready'}
            mayUndo={page.mayUndo} onRetry={() => loadPreview(person.id)}
            onCancel={() => { previewRun.current += 1; setSub({ k: 'form' }); }}
            // OK after a withdrawal returns to this person's page (banner, deadline, Undo) and puts focus on its h1 (team lead, 20 Dec 2026); the not-allowed notice goes back to Family.
            onDone={withdraw.status === 'done' ? () => { toPerson(person.id); requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-testid="person-title"]')?.focus()); } : toList}
            onConfirm={() => {
              setSub({ ...withdraw, status: 'working' });
              void (async () => {
                const token = await getToken();
                const r = token ? await api.withdrawConsent(token, person.id) : null;
                const hasOpenInvite = withdraw.preview?.hasOpenInvite ?? false;
                // The result reaches only the dialog that is saving for this person, never one opened since.
                const show = (next: Sub) => setSub((s) => (s.k === 'withdraw' && s.of === person.id && s.status === 'working' ? next : s));
                const back = (status: 'failed' | 'not_allowed'): Sub => ({ k: 'withdraw', of: person.id, preview: withdraw.preview, status });
                if (r && r.ok) { noteWithdrawn(api, f.accountId, person.id, r.dates); show({ k: 'withdraw', of: person.id, preview: { ...r.dates, hasOpenInvite }, status: 'done' }); void load(); return; }
                if (!r || r.code !== 'offline') { show(back(r && isDenied(r) ? 'not_allowed' : 'failed')); return; }
                let listed: WithdrawnProfile | undefined;
                const o = await outcome(r, isWithdrawn(person.id), (now) => { listed = now.withdrawn.find((w) => w.profileId === person.id); });
                show(o === 'done' && listed ? { k: 'withdraw', of: person.id, preview: { ...listed, hasOpenInvite }, status: 'done' } : o === 'failed' ? back('failed') : { k: 'form' });
              })();
            }}
          />
        ) : null}
      </>
    );
  }
  if (route === 'familyAdd') {
    if (sub.k === 'agree') { const d = sub.draft; return agreeScreen(d.full_name, (m) => void create(d, { textVersion: CONSENT_VERSIONS.managed_adult, method: m })); }
    if (sub.k === 'child') { const d = sub.draft; return childScreen(d.full_name, () => void create(d, { textVersion: CONSENT_VERSIONS.parental, method: 'button' })); }
    return (
      <AddPersonScreen
        today={todayInIndia(new Date())} online={online} onBack={toList}
        onContinue={(d) => { setSub(consentKindForNewProfile(d.date_of_birth, todayInIndia(new Date())) === 'parental' ? { k: 'child', draft: d } : { k: 'agree', draft: d }); }}
      />
    );
  }
  const leaveGate = (): React.ReactNode => (
    plainly(leave === 'failed'
      ? loadFailed(t, { calm: 'box', live: 'alert', offline: !online, words: online ? t('family.loadFailed') : t('family.needsConnection'), retryTestId: 'leave-retry', onRetry: () => { setLeave(null); void load(); } })
      : <p role="status">{t('family.loading')}</p>)
  );
  if (route === 'familyLeave') {
    if (leave === null || leave === 'failed') return leaveGate();
    // Their request was approved: they have left and own a new family. This page has nothing for them any more; Home is where a person who left lands (STORY-068 AC3).
    if (isOwner && leave.mine.status === 'approved') return <GoHome />;
    return (
      <LeaveScreen
        isOwner={isOwner} counts={leave.mine.counts} status={leave.mine.status === 'pending' ? 'pending' : 'form'} declined={leave.mine.status === 'declined'} busy={asking} online={online}
        onCancel={toList} onTransfer={() => navigate(pathOf('familyTransfer'))}
        onCancelRequest={() => {
          setAsking('working');
          void (async () => {
            const token = await getToken();
            const r = token ? await api.cancelLeave(token) : null;
            // not_pending: it was decided or is gone; the reload shows what is true now.
            if (r && (r.ok || r.code === 'not_pending')) { setAsking('idle'); await load(); return; }
            const o = await outcome(r, (now) => (now.leave ? now.leave.mine.status !== 'pending' : null));
            setAsking(o === 'failed' ? 'failed' : 'idle');
          })();
        }}
        onConfirm={() => {
          setAsking('working');
          void (async () => {
            const token = await getToken();
            const r = token ? await api.requestLeave(token) : null;
            if (r && (r.ok || r.code === 'owner_must_transfer')) { setAsking('idle'); await load(); return; }
            const o = await outcome(r, (now) => (now.leave ? now.leave.mine.status === 'pending' : null));
            setAsking(o === 'failed' ? 'failed' : 'idle');
          })();
        }}
      />
    );
  }
  if (route === 'familyRequests') {
    if (leave === null || leave === 'failed') return leaveGate();
    const decide = (id: string, approve: boolean) => {
      setDeciding((d) => ({ ...d, busy: 'working', declined: false, id, action: approve ? 'approve' : 'decline' }));
      void (async () => {
        const token = await getToken();
        const r = token ? await api.decideLeave(token, { requestId: id, approve }) : null;
        // A request that is no longer waiting (decided elsewhere, or the person left) is simply gone from the list after the reload.
        if (r && (r.ok || r.code === 'not_pending' || r.code === 'not_found')) { setDeciding({ confirmId: null, busy: 'idle', declined: r.ok && !approve }); await load(); document.querySelector<HTMLElement>('h1')?.focus(); return; }
        const asker = leave.forOwner.find((x) => x.id === id)?.accountId;
        let stayed = false;
        const o = await outcome(r, (now) => (now.leave ? !now.leave.forOwner.some((x) => x.id === id) : null), (now) => { stayed = now.view.members.some((m) => m.id === asker); });
        // gone from the list: "declined" only when the person is still in the family
        setDeciding((d) => (o === 'failed' ? { ...d, busy: 'failed' } : { confirmId: null, busy: 'idle', declined: o === 'done' && !approve && stayed }));
      })();
    };
    return (
      <LeaveRequestsScreen
        requests={leave.forOwner} confirmId={deciding.confirmId} busy={deciding.busy} workingId={deciding.id} action={deciding.action} online={online} declined={deciding.declined} onBack={toList}
        onApprove={(id) => setDeciding({ confirmId: id, busy: 'idle', declined: false })} onCancelApprove={() => setDeciding((d) => ({ ...d, confirmId: null, busy: 'idle' }))}
        onConfirmApprove={() => { if (deciding.confirmId) decide(deciding.confirmId, true); }} onDecline={(id) => decide(id, false)}
      />
    );
  }
  if (route === 'familyRoles') {
    const target = sub.k === 'sheet' ? f.members.find((m) => m.id === sub.id) : undefined;
    const removeTarget = removing ? f.members.find((m) => m.id === removing.id) : undefined;
    return (
      <>
        <PeopleAndRolesScreen members={f.members} failed={rolesFailed} onOpen={(id) => { setRolesFailed(false); setSub({ k: 'sheet', id }); }} onTransfer={() => navigate(pathOf('familyTransfer'))} onBack={toList} />
        {target && target.role !== 'owner' ? (
          <RoleSheet
            name={target.name} current={target.role as ChangeableRole} online={online} onClose={() => setSub({ k: 'form' })}
            onRemove={() => { setSub({ k: 'form' }); setRemoving({ id: target.id, status: 'idle' }); }}
            onPick={(role) => { setRolesFailed(false); setSub({ k: 'form' }); if (role === target.role) return; const prev = target.role as ChangeableRole; void run((tk) => api.changeRole(tk, { targetAccountId: target.id, role })).then(async (r) => {
              const o = await outcome(r, hasRole(target.id, role));
              if (o === 'done') setSnack({ id: target.id, name: target.name, role, prev }); else if (o === 'failed') setRolesFailed(true);
              if (!r || r.ok || r.code !== 'offline') await load();
            }); }}
          />
        ) : null}
        {removeTarget && removing ? (
          <RemoveMemberDialog
            name={removeTarget.name} returnFocusTo={`roles-member-${removeTarget.id}`} online={online} status={removing.status} onCancel={() => setRemoving(null)}
            onConfirm={() => {
              setRemoving({ id: removeTarget.id, status: 'working' });
              void (async () => {
                const token = await getToken();
                const r = token ? await api.removeMember(token, { accountId: removeTarget.id }) : null;
                // Already gone (not_found) is the answer the owner wanted: the reload shows the list as it is.
                if (r && (r.ok || r.code === 'not_found')) { setRemoving(null); await load(); document.querySelector<HTMLElement>('h1')?.focus(); return; }
                const o = await outcome(r, (now) => !now.view.members.some((m) => m.id === removeTarget.id));
                setRemoving(o === 'failed' ? { id: removeTarget.id, status: 'failed' } : null);
              })();
            }}
          />
        ) : null}
        {snack ? (
          <Snackbar
            testId="role-snackbar" message={t('family.roles.changed', { name: snack.name, role: t(roleNameKey[snack.role]) })} onDismiss={() => setSnack(null)}
            onUndo={() => { const x = snack; setSnack(null); void run((tk) => api.changeRole(tk, { targetAccountId: x.id, role: x.prev })).then(() => load()); }}
          />
        ) : null}
      </>
    );
  }
  if (route === 'familyTransfer') {
    const candidates = f.members.filter((m) => m.role !== 'owner');
    return (
      <TransferOwnershipScreen
        candidates={candidates} selectedId={picked} confirming={confirming} online={online} doneName={doneName} onBack={toList}
        status={busy === 'working' ? 'working' : busy === 'failed' ? 'failed' : 'idle'}
        onSelect={setPicked} onTransfer={() => setConfirming(true)} onCancel={() => setConfirming(false)} onInvite={() => navigate(pathOf('familyInvite'))}
        onConfirm={() => {
          const target = candidates.find((c) => c.id === picked);
          if (!target) return;
          setBusy('working');
          void run((tk) => api.transferOwnership(tk, { targetAccountId: target.id })).then(async (r) => {
            const finish = () => { setDoneName(target.name); setConfirming(false); setBusy('idle'); };
            if (r && r.ok) { finish(); void load(); return; }
            // `finish` runs with the new family, so the owner-only notice is never drawn in between
            const o = await outcome(r, hasRole(target.id, 'owner'), (now) => { if (hasRole(target.id, 'owner')(now)) finish(); });
            if (o !== 'done') setBusy(o === 'failed' ? 'failed' : 'idle');
          });
        }}
      />
    );
  }
  if (route === 'familyInvite') {
    if (sub.k === 'ready') {
      const link = sub.link;
      return (
        <InviteReadyScreen
          link={link} expiresOn={sub.expiresOn} renderQr={p.renderQr ?? ((v) => <QrCode value={v} />)} onBack={toList}
          onShare={() => navigator.clipboard.writeText(link).then(() => true, () => false)} onSeeOpen={() => navigate(pathOf('familyInvites'))}
        />
      );
    }
    return (
      <InviteCreateScreen
        people={f.managed} role={invite.role} handover={invite.handover} forPersonId={invite.forId} adultTicked={invite.adult} online={online}
        status={busy === 'working' ? 'creating' : busy === 'failed' ? 'failed' : 'idle'} onBack={toList}
        onRole={(role) => setInvite({ ...invite, role })} onForPerson={(forId) => setInvite({ ...invite, forId, email: '', rejected: false })} email={invite.email} emailRejected={invite.rejected} onEmail={(email) => setInvite({ ...invite, email, rejected: false })} onTick={(adult) => setInvite({ ...invite, adult })}
        onHandover={(handover) => setInvite({ ...invite, handover, forId: handover ? invite.forId : null, email: '', rejected: false })}
        onCreate={() => {
          if (!invite.role) return;
          const role = invite.role;
          setBusy('working');
          void (async () => {
            const token = await getToken();
            const r = token ? await api.createInvite(token, { groupId: f.groupId, role, claimProfileId: invite.handover && invite.forId ? invite.forId : undefined, handoverEmail: invite.handover && invite.forId ? invite.email : undefined }) : null;
            if (r && r.ok) { setInvite({ role: null, handover: false, forId: null, adult: false, email: '', rejected: false }); setBusy('idle'); setSub({ k: 'ready', link: r.invite.link, expiresOn: r.invite.expiresOn }); } else if (r && !r.ok && r.code === 'invalid_email') { setInvite((x) => ({ ...x, rejected: true })); setBusy('idle'); } else if (r && !r.ok && r.code === 'offline') {
              // the link is given once and is lost: the open invites say whether one was made
              setBusy('idle'); lostLink = true; navigate(pathOf('familyInvites'));
            } else setBusy('failed');
          })();
        }}
      />
    );
  }
  if (route === 'familyInvites') {
    const lost = linkLost ? Notice({ live: 'status', testId: 'invites-link-lost', children: t('signin.open.linkLost') }) : null;
    if (!invites?.length && (invitesFailed || invites === null)) {
      return invitesFailed
        ? plainly(<>{lost}{loadFailed(t, { calm: 'box', live: 'alert', offline: !online || invitesFailed === 'offline', words: !online || invitesFailed === 'offline' ? t('family.needsConnection') : t('family.loadFailed'), retryTestId: 'invites-retry', onRetry: () => { setInvitesFailed(null); setInvites(null); setInvitesTry((n) => n + 1); } })}</>)
        : plainly(<>{lost}<p className="note" role="status">{t('family.loading')}</p></>);
    }
    return <OpenInvitesScreen invites={(invites ?? []).map((i) => ({ id: i.id, role: i.role, forName: i.forName, expiresOn: i.expiresOn, status: i.status }))} onAddPerson={() => navigate(pathOf('familyAdd'))} onBack={toList} linkLost={linkLost} online={online} onInvite={() => navigate(pathOf('familyInvite'))} />;
  }
  if (route === 'activity') {
    return <ActivityScreen entries={activity.entries} status={activity.status} hasMore={activity.hasMore} onLoadMore={() => void loadActivity(f, true)} onRetry={() => void loadActivity(f, false)} onBack={p.phone ? fromActivity : toMore} />;
  }
  const waitingChild = appr.id ? f.people.find((x) => x.id === appr.id) : undefined;
  const list = {
    role: f.role, people: f.people, online,
    leaveRequests: !isOwner || !leave ? undefined : leave === 'failed' ? 'unknown' as const : leave.forOwner.length,
    leaveDeclined: !isOwner && leave !== null && leave !== 'failed' && leave.mine.status === 'declined',
    onOpenPerson: (id: string) => navigate(`/family/person/${id}`),
    onApprove: (id: string) => dispatch({ t: 'open', id }),
    onAdd: () => navigate(pathOf('familyAdd')),
    onInvite: () => navigate(pathOf('familyInvite')),
    onRoles: () => navigate(pathOf('familyRoles')),
    onRequests: () => navigate(pathOf('familyRequests')),
    onLeave: () => navigate(pathOf('familyLeave')),
  };
  return (
    <>
      {p.onShow ? <LaptopFamily {...list} phone={p.phone} onShow={p.onShow} /> : <FamilyScreen {...list} onBack={p.fromDelete ? () => navigate(pathOf('settingsDelete')) : toMore} />}
      {isOwner && (waitingChild || appr.declined) ? (
        <ChildApprovalDialog
          name={waitingChild?.name ?? ''} age={waitingChild?.age ?? 0} addedBy={waitingChild ? f.addedByName(waitingChild.id) : ''} online={online} confirming={appr.confirming}
          result={appr.declined ? 'declined' : null}
          status={appr.busy === 'working' ? (appr.confirming ? 'declining' : 'approving') : appr.busy === 'failed' ? 'failed' : 'idle'}
          onApprove={() => { if (!waitingChild) return; dispatch({ t: 'start' }); void run((tk) => api.approveChild(tk, waitingChild.id)).then(async (r) => { const o = await outcome(r, (now) => !isWaiting(waitingChild.id)(now)); dispatch({ t: o === 'done' ? 'approved' : o === 'failed' ? 'fail' : 'dismiss', id: waitingChild.id }); if (r?.ok) await load(); }); }}
          onDecline={() => dispatch({ t: 'askDecline' })}
          onCancel={() => dispatch({ t: 'cancel' })}
          onConfirmDecline={() => { if (!waitingChild) return; dispatch({ t: 'start' }); void run((tk) => api.declineChild(tk, waitingChild.id)).then(async (r) => { const o = await outcome(r, (now) => !now.view.people.some((x) => x.id === waitingChild.id)); dispatch({ t: o === 'done' ? 'declined' : o === 'failed' ? 'fail' : 'dismiss', id: waitingChild.id }); if (r?.ok) await load(); }); }}
        />
      ) : null}
    </>
  );
}
