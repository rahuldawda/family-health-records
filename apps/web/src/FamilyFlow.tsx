// The family screens wired to the server (FS-2 to FS-10, SI-7 to SI-9, SC-4), web. The owner-only screens and Add a person have addresses of their own
// (/family/roles, /family/transfer, /family/invite, /family/invites, /family/add), so a stale link shows the notice for a role that may not use them.
// No decisions of its own: roles, age rules, reasons and messages are core's and the screens'.
import { useCallback, useEffect, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CONSENT_VERSIONS, accountIdFromToken, approvalInitial, approvalReducer, buildActivity, buildFamily, buildLeave, consentKindForNewProfile, todayInIndia,
  type ActivityEntryView, type FamilyApi, type FamilyView, type LeaveView, type OpenInviteRow,
} from '@fhr/core';
import { ActivityScreen } from './ActivityScreen.tsx';
import { AddPersonScreen, type Relationship } from './AddPersonScreen.tsx';
import { ChildApprovalDialog } from './ChildApprovalDialog.tsx';
import { ChildConsentScreen } from './ChildConsentScreen.tsx';
import { FamilyScreen } from './FamilyScreen.tsx';
import { InviteCreateScreen, type InviteRole } from './InviteCreateScreen.tsx';
import { InviteReadyScreen } from './InviteReadyScreen.tsx';
import { LeaveRequestsScreen } from './LeaveRequestsScreen.tsx';
import { LeaveScreen } from './LeaveScreen.tsx';
import { NotAllowedNotice } from './NotAllowedNotice.tsx';
import { OpenInvitesScreen } from './OpenInvitesScreen.tsx';
import { OwnerOnlyNotice } from './OwnerOnlyNotice.tsx';
import { PeopleAndRolesScreen } from './PeopleAndRolesScreen.tsx';
import { RemoveMemberDialog } from './RemoveMemberDialog.tsx';
import { RecordAgreementScreen, type AgreeMethod } from './RecordAgreementScreen.tsx';
import { RoleSheet, type ChangeableRole } from './RoleSheet.tsx';
import { roleNameKey } from '@fhr/ui';
import { navigate, pathOf, type RouteName } from './router.ts';
import { QrCode } from './QrCode.tsx';
import { Snackbar } from './Snackbar.tsx';
import { TransferOwnershipScreen } from './TransferOwnershipScreen.tsx';

type Draft = { full_name: string; date_of_birth: string; relationship: Relationship };
type Sub = { k: 'form' } | { k: 'agree'; draft: Draft } | { k: 'child'; draft: Draft } | { k: 'ready'; link: string; expiresOn: string } | { k: 'sheet'; id: string };
const PAGE = 50;

export interface FamilyFlowProps {
  api: FamilyApi;
  token: () => Promise<string | null>;
  route: RouteName;
  online?: boolean;
  /** Draws a QR for exactly this value. Defaults to our own QrCode. */
  renderQr?: (value: string) => React.ReactNode;
}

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
  const [loadOffline, setLoadOffline] = useState(false);
  const [rolesFailed, setRolesFailed] = useState(false);
  const [leave, setLeave] = useState<LeaveView | 'failed' | null>(null);
  const [asking, setAsking] = useState<'idle' | 'working' | 'failed'>('idle');
  const [removing, setRemoving] = useState<{ id: string; status: 'idle' | 'working' | 'failed' } | null>(null);
  const [deciding, setDeciding] = useState<{ confirmId: string | null; busy: 'idle' | 'working' | 'failed'; declined: boolean; id?: string; action?: 'approve' | 'decline' }>({ confirmId: null, busy: 'idle', declined: false });
  const [appr, dispatch] = useReducer(approvalReducer, approvalInitial);
  const [invites, setInvites] = useState<OpenInviteRow[] | null>(null);
  const [activity, setActivity] = useState<{ entries: ActivityEntryView[]; hasMore: boolean; status: 'idle' | 'loading' | 'error' | 'offline'; last?: string }>({ entries: [], hasMore: false, status: 'loading' });

  const load = useCallback(async () => {
    const token = await getToken();
    const me = token ? accountIdFromToken(token) : null;
    const r = token && me ? await api.loadFamilyRows(token) : null;
    if (!r || !r.ok || !me) { setLoadOffline(r !== null && !r.ok && r.code === 'offline'); setFam('failed'); return; }
    const view = buildFamily(r, me, todayInIndia(new Date()));
    setFam(view);
    // The leave requests and the report counts behind them. A failure here never hides the family: the leave screens say so themselves.
    const lr = view && token ? await api.loadLeaveRows(token) : null;
    setLeave(view && lr && lr.ok ? buildLeave(lr, view) : view ? 'failed' : null);
  }, [api, getToken]);
  // Loads once on mount (the data comes from the server; the first state is 'loading').
  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect

  // The caller gives this component `key={route}`, so a new address starts from a clean state.

  const loadActivity = useCallback(async (f: FamilyView, more: boolean) => {
    if (!online) { setActivity((a) => ({ ...a, status: 'offline' })); return; }
    const token = await getToken();
    if (!token) { setActivity((a) => ({ ...a, status: 'error' })); return; }
    setActivity((a) => ({ ...a, status: more ? a.status : 'loading' }));
    const r = await api.loadActivityRows(token, { limit: PAGE, before: more ? activity.last : undefined });
    if (!r.ok) { setActivity((a) => ({ ...a, status: r.code === 'offline' ? 'offline' : 'error' })); return; }
    setActivity((a) => ({ entries: [...(more ? a.entries : []), ...buildActivity(r.rows, f.nameOfAccount)], hasMore: r.hasMore, status: 'idle', last: r.rows[r.rows.length - 1]?.at ?? a.last }));
  }, [api, getToken, online, activity.last]);
  useEffect(() => { if (route === 'activity' && fam && fam !== 'loading' && fam !== 'failed') void loadActivity(fam, false); }, [route, fam, online]); // eslint-disable-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  useEffect(() => {
    if (route !== 'familyInvites' || !fam || fam === 'loading' || fam === 'failed') return;
    let live = true;
    void (async () => {
      const token = await getToken();
      const r = token ? await api.listInvites(token, { groupId: fam.groupId }) : null;
      if (live) setInvites(r && r.ok ? r.invites : []);
    })();
    return () => { live = false; };
  }, [route, fam, api, getToken]);

  if (fam === 'loading') return <main className="page"><p role="status">{t('family.loading')}</p></main>;
  if (fam === 'failed' || fam === null) {
    return <main className="page"><p className="banner banner-error" role="alert">{!online || loadOffline ? t('family.needsConnection') : t('family.loadFailed')}</p><button type="button" className="btn btn-primary" onClick={() => { setFam('loading'); void load(); }}>{t('common.tryAgain')}</button></main>;
  }
  const f = fam;
  const isOwner = f.role === 'owner';
  const canAdd = isOwner || f.role === 'caregiver';
  const toList = () => { void load(); navigate('/family'); };
  const toMore = () => navigate('/more');
  const ownerRoute = route === 'familyRoles' || route === 'familyTransfer' || route === 'familyInvite' || route === 'familyInvites' || route === 'familyRequests';
  if (ownerRoute && !isOwner && !doneName) return <OwnerOnlyNotice onBack={toList} />;
  if (route === 'familyAdd' && !canAdd) return <NotAllowedNotice onBack={toList} />;

  const create = async (d: Draft, consent: { textVersion: string; method: 'oral' | 'signed_form' | 'button' }) => {
    setBusy('working');
    const token = await getToken();
    const r = token ? await api.createProfile(token, { groupId: f.groupId, fullName: d.full_name, dateOfBirth: d.date_of_birth, relationship: d.relationship, consent: { ...consent, attested: true } }) : null;
    if (r && r.ok) toList(); else setBusy('failed');
  };
  const run = async (fn: (token: string) => Promise<{ ok: boolean }>): Promise<boolean> => {
    const token = await getToken();
    return token ? (await fn(token)).ok : false;
  };

  if (route === 'familyAdd') {
    if (sub.k === 'agree') {
      const d = sub.draft;
      return (
        <RecordAgreementScreen
          name={d.full_name} online={online} status={busy === 'working' ? 'saving' : busy} capacityTicked={ticks.capacity} agreedTicked={ticks.agreed} method={method} notSaved={leftWithout}
          showText={reading} onRead={() => setReading(true)} onCloseText={() => setReading(false)}
          onCapacity={(on) => setTicks({ ...ticks, capacity: on })} onAgreed={(on) => setTicks({ ...ticks, agreed: on })} onMethod={setMethod}
          onSave={() => { if (method) void create(d, { textVersion: CONSENT_VERSIONS.managed_adult, method }); }}
          onBack={() => setLeftWithout(ticks.capacity ? 'other' : 'capacity')} onOk={toList}
        />
      );
    }
    if (sub.k === 'child') {
      const d = sub.draft;
      return (
        <ChildConsentScreen
          childName={d.full_name} online={online} status={busy === 'working' ? 'saving' : busy} parentTicked={ticks.parent} agreeTicked={ticks.agree} notParent={notParent}
          onTickParent={(on) => setTicks({ ...ticks, parent: on })} onTickAgree={(on) => setTicks({ ...ticks, agree: on })}
          onAgree={() => void create(d, { textVersion: CONSENT_VERSIONS.parental, method: 'button' })} onCancel={() => { if (ticks.parent) toList(); else setNotParent(true); }} onOk={toList}
        />
      );
    }
    return (
      <AddPersonScreen
        today={todayInIndia(new Date())} online={online} onBack={toList}
        onContinue={(d) => { setSub(consentKindForNewProfile(d.date_of_birth, todayInIndia(new Date())) === 'parental' ? { k: 'child', draft: d } : { k: 'agree', draft: d }); }}
      />
    );
  }
  const leaveGate = (): React.ReactNode => (
    <main className="page">
      {leave === 'failed' ? (
        <>
          <p className="banner banner-error" role="alert">{!online ? t('family.needsConnection') : t('family.loadFailed')}</p>
          <button type="button" className="btn btn-primary" data-testid="leave-retry" onClick={() => { setLeave(null); void load(); }}>{t('common.tryAgain')}</button>
        </>
      ) : <p role="status">{t('family.loading')}</p>}
    </main>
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
            if (r && (r.ok || r.code === 'not_pending')) { setAsking('idle'); await load(); } else setAsking('failed');
          })();
        }}
        onConfirm={() => {
          setAsking('working');
          void (async () => {
            const token = await getToken();
            const r = token ? await api.requestLeave(token) : null;
            if (r && (r.ok || r.code === 'owner_must_transfer')) { setAsking('idle'); await load(); } else setAsking('failed');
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
        if (r && (r.ok || r.code === 'not_pending' || r.code === 'not_found')) { setDeciding({ confirmId: null, busy: 'idle', declined: r.ok && !approve }); await load(); document.querySelector<HTMLElement>('h1')?.focus(); } else setDeciding((d) => ({ ...d, busy: 'failed' }));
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
            onPick={(role) => { setRolesFailed(false); setSub({ k: 'form' }); if (role === target.role) return; const prev = target.role as ChangeableRole; void run((tk) => api.changeRole(tk, { targetAccountId: target.id, role })).then((ok) => { if (ok) setSnack({ id: target.id, name: target.name, role, prev }); else setRolesFailed(true); return load(); }); }}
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
                if (r && (r.ok || r.code === 'not_found')) { setRemoving(null); await load(); document.querySelector<HTMLElement>('h1')?.focus(); } else setRemoving({ id: removeTarget.id, status: 'failed' });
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
          void run((tk) => api.transferOwnership(tk, { targetAccountId: target.id })).then((ok) => {
            if (ok) { setDoneName(target.name); setConfirming(false); setBusy('idle'); void load(); } else setBusy('failed');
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
            if (r && r.ok) { setInvite({ role: null, handover: false, forId: null, adult: false, email: '', rejected: false }); setBusy('idle'); setSub({ k: 'ready', link: r.invite.link, expiresOn: r.invite.expiresOn }); } else if (r && !r.ok && r.code === 'invalid_email') { setInvite((x) => ({ ...x, rejected: true })); setBusy('idle'); } else setBusy('failed');
          })();
        }}
      />
    );
  }
  if (route === 'familyInvites') {
    return <OpenInvitesScreen invites={(invites ?? []).map((i) => ({ id: i.id, role: i.role, forName: i.forName, expiresOn: i.expiresOn, status: i.status }))} onAddPerson={() => navigate(pathOf('familyAdd'))} onBack={toList} />;
  }
  if (route === 'activity') {
    return <ActivityScreen entries={activity.entries} status={activity.status} hasMore={activity.hasMore} onLoadMore={() => void loadActivity(f, true)} onRetry={() => void loadActivity(f, false)} onBack={toMore} />;
  }
  const waitingChild = appr.id ? f.people.find((x) => x.id === appr.id) : undefined;
  return (
    <>
      <FamilyScreen
        role={f.role} people={f.people} online={online} onBack={toMore}
        leaveRequests={isOwner && leave && leave !== 'failed' && leave.forOwner.length > 0 ? leave.forOwner.length : undefined} leaveDeclined={!isOwner && leave !== null && leave !== 'failed' && leave.mine.status === 'declined'}
        onOpenPerson={() => {}} onApprove={(id) => dispatch({ t: 'open', id })} onAdd={() => navigate(pathOf('familyAdd'))} onInvite={() => navigate(pathOf('familyInvite'))}
        onRoles={() => navigate(pathOf('familyRoles'))} onRequests={() => navigate(pathOf('familyRequests'))} onLeave={() => navigate(pathOf('familyLeave'))}
      />
      {isOwner && (waitingChild || appr.declined) ? (
        <ChildApprovalDialog
          name={waitingChild?.name ?? ''} age={waitingChild?.age ?? 0} addedBy={waitingChild ? f.addedByName(waitingChild.id) : ''} online={online} confirming={appr.confirming}
          result={appr.declined ? 'declined' : null}
          status={appr.busy === 'working' ? (appr.confirming ? 'declining' : 'approving') : appr.busy === 'failed' ? 'failed' : 'idle'}
          onApprove={() => { if (!waitingChild) return; dispatch({ t: 'start' }); void run((tk) => api.approveChild(tk, waitingChild.id)).then((ok) => { if (ok) { dispatch({ t: 'approved' }); void load(); } else dispatch({ t: 'fail' }); }); }}
          onDecline={() => dispatch({ t: 'askDecline' })}
          onCancel={() => dispatch({ t: 'cancel' })}
          onConfirmDecline={() => { if (!waitingChild) return; dispatch({ t: 'start' }); void run((tk) => api.declineChild(tk, waitingChild.id)).then((ok) => { if (ok) { dispatch({ t: 'declined' }); void load(); } else dispatch({ t: 'fail' }); }); }}
        />
      ) : null}
    </>
  );
}
