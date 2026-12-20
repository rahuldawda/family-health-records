// The family screens wired to the server (FS-2 to FS-10, SI-7 to SI-9, SC-4). No decisions of its own: what a role may do, who is under 18, the
// reasons and the messages are core's and the screens'. This holds which screen is open and calls the functions through core's family client.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { BackHandler, Share } from 'react-native';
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
import { inviteShareText } from './invite-share.ts';
import { InviteReadyScreen } from './InviteReadyScreen.tsx';
import { LeaveRequestsScreen } from './LeaveRequestsScreen.tsx';
import { LeaveScreen } from './LeaveScreen.tsx';
import { Body, Button, Screen, Snackbar } from './kit.tsx';
import { NotAllowedNotice } from './NotAllowedNotice.tsx';
import { OpenInvitesScreen } from './OpenInvitesScreen.tsx';
import { OwnerOnlyNotice } from './OwnerOnlyNotice.tsx';
import { PeopleAndRolesScreen } from './PeopleAndRolesScreen.tsx';
import { RemoveMemberDialog } from './RemoveMemberDialog.tsx';
import { RecordAgreementScreen, type AgreeMethod } from './RecordAgreementScreen.tsx';
import { RoleSheet, type ChangeableRole } from './RoleSheet.tsx';
import { QrCode } from './QrCode.tsx';
import { roleNameKey } from '@fhr/ui';
import { TransferOwnershipScreen } from './TransferOwnershipScreen.tsx';

type Draft = { full_name: string; date_of_birth: string; relationship: Relationship };
type Step =
  | { k: 'list' } | { k: 'roles'; sheet?: string } | { k: 'transfer' } | { k: 'invite' } | { k: 'inviteReady'; link: string; expiresOn: string } | { k: 'invites' } | { k: 'leave' } | { k: 'requests' }
  | { k: 'add'; draft?: Draft } | { k: 'agree'; draft: Draft } | { k: 'child'; draft: Draft } | { k: 'activity' };

export interface FamilyFlowProps {
  api: FamilyApi;
  token: () => Promise<string>;
  online?: boolean;
  /** Which screen to open first: the Family list or Activity. */
  start: 'family' | 'activity';
  /** Leaving the flow (Back from its first screen). */
  onExit: () => void;
  /** Draws a QR for exactly this value. Defaults to our own QrCode. */
  renderQr?: (value: string) => React.ReactNode;
}

const PAGE = 50;

export function FamilyFlow(p: FamilyFlowProps) {
  const { t } = useTranslation();
  const { api, token: getToken } = p;
  const today = todayInIndia(new Date());
  const [fam, setFam] = useState<FamilyView | null | 'loading' | 'failed'>('loading');
  const [step, setStep] = useState<Step>(p.start === 'activity' ? { k: 'activity' } : { k: 'list' });
  const [busy, setBusy] = useState<'idle' | 'working' | 'failed'>('idle');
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
  const [loadOffline, setLoadOffline] = useState(false);
  const [rolesFailed, setRolesFailed] = useState(false);
  const [appr, dispatch] = useReducer(approvalReducer, approvalInitial);
  const [invites, setInvites] = useState<OpenInviteRow[] | null>(null);
  const [activity, setActivity] = useState<{ entries: ActivityEntryView[]; hasMore: boolean; status: 'idle' | 'loading' | 'error' | 'offline'; last?: string }>({ entries: [], hasMore: false, status: 'loading' });
  const online = p.online ?? true;

  const load = useCallback(async () => {
    const token = await getToken();
    const me = accountIdFromToken(token);
    const r = await api.loadFamilyRows(token);
    if (!r.ok || !me) { setLoadOffline(!r.ok && r.code === 'offline'); setFam('failed'); return; }
    const view = buildFamily(r, me, todayInIndia(new Date()));
    setFam(view);
    // The leave requests and the report counts behind them. A failure here never hides the family: the leave screens say so themselves.
    const lr = view ? await api.loadLeaveRows(token) : null;
    setLeave(view && lr && lr.ok ? buildLeave(lr, view) : view ? 'failed' : null);
  }, [api, getToken]);
  // Loads once on mount (the data comes from the server; the first state is 'loading').
  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect

  const loadActivity = useCallback(async (f: FamilyView, more: boolean) => {
    if (!online) { setActivity((a) => ({ ...a, status: 'offline' })); return; }
    const token = await getToken();
    setActivity((a) => ({ ...a, status: more ? a.status : 'loading' }));
    const r = await api.loadActivityRows(token, { limit: PAGE, before: more ? activity.last : undefined });
    if (!r.ok) { setActivity((a) => ({ ...a, status: r.code === 'offline' ? 'offline' : 'error' })); return; }
    setActivity((a) => ({ entries: [...(more ? a.entries : []), ...buildActivity(r.rows, f.nameOfAccount)], hasMore: r.hasMore, status: 'idle', last: r.rows[r.rows.length - 1]?.at ?? a.last }));
  }, [api, getToken, online, activity.last]);
  useEffect(() => { if (step.k === 'activity' && fam && fam !== 'loading' && fam !== 'failed') void loadActivity(fam, false); }, [step.k, fam, online]); // eslint-disable-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  useEffect(() => {
    if (step.k !== 'invites') return;
    let live = true;
    void (async () => {
      if (fam === 'loading' || fam === 'failed' || fam === null) return;
      const r = await api.listInvites(await getToken(), { groupId: fam.groupId });
      if (live) setInvites(r.ok ? r.invites : []);
    })();
    return () => { live = false; };
  }, [step.k, fam, api, getToken]);

  const reset = () => { setRemoving(null); setAsking('idle'); setDeciding({ confirmId: null, busy: 'idle', declined: false }); dispatch({ t: 'dismiss' }); setDoneName(null); setRolesFailed(false); setBusy('idle'); setLeftWithout(null); setNotParent(false); setTicks({ capacity: false, agreed: false, parent: false, agree: false }); setMethod(null); setReading(false); setConfirming(false); setPicked(null); };
  const go = (s: Step) => { reset(); setStep(s); };
  const toList = () => { go({ k: 'list' }); void load(); };
  const back = useCallback(() => {
    if (appr.id || appr.declined) { dispatch({ t: 'cancel' }); return; }
    if (step.k === 'list' || step.k === 'activity') { p.onExit(); return; }
    if (step.k === 'agree' && reading) { setReading(false); return; }
    if (step.k === 'agree') { setLeftWithout(ticks.capacity ? 'other' : 'capacity'); return; }
    if (step.k === 'child') { if (ticks.parent) toList(); else setNotParent(true); return; }
    if (removing) { setRemoving(null); return; }
    if (step.k === 'roles') { if (step.sheet) setStep({ k: 'roles' }); else go({ k: 'list' }); return; }
    if (step.k === 'inviteReady' || step.k === 'invites') { go({ k: 'list' }); return; }
    go({ k: 'list' });
  }, [step, ticks.capacity, ticks.parent, reading, appr.id, appr.declined, removing, p]); // eslint-disable-line react-hooks/exhaustive-deps
  const backRef = useRef(back);
  useEffect(() => { backRef.current = back; });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { backRef.current(); return true; });
    return () => sub.remove();
  }, []);

  if (fam === 'loading') return <Screen><Body muted live>{t('family.loading')}</Body></Screen>;
  if (fam === 'failed' || fam === null) return <Screen footer={<Button kind="primary" label={t('common.tryAgain')} onPress={() => { setFam('loading'); void load(); }} />}><Body>{!online || loadOffline ? t('family.needsConnection') : t('family.loadFailed')}</Body></Screen>;
  const f = fam;
  const isOwner = f.role === 'owner';
  const canAdd = isOwner || f.role === 'caregiver';
  const ownerStep = step.k === 'roles' || step.k === 'transfer' || step.k === 'invite' || step.k === 'inviteReady' || step.k === 'invites' || step.k === 'requests';
  const addStep = step.k === 'add' || step.k === 'agree' || step.k === 'child';
  if (ownerStep && !isOwner && !doneName) return <OwnerOnlyNotice onBack={toList} />;
  if (addStep && !canAdd) return <NotAllowedNotice onBack={toList} />;

  const withToken = async <T,>(fn: (token: string) => Promise<T>): Promise<T> => fn(await getToken());
  const create = async (d: Draft, consent: { textVersion: string; method: 'oral' | 'signed_form' | 'button' }) => {
    setBusy('working');
    const r = await withToken((tk) => api.createProfile(tk, { groupId: f.groupId, fullName: d.full_name, dateOfBirth: d.date_of_birth, relationship: d.relationship, consent: { ...consent, attested: true } }));
    if (r.ok) toList(); else setBusy('failed');
  };

  if (step.k === 'add') {
    return (
      <AddPersonScreen
        key="add" today={today} online={online} initialName={step.draft?.full_name}
        onBack={toList}
        onContinue={(d) => go(consentKindForNewProfile(d.date_of_birth, todayInIndia(new Date())) === 'parental' ? { k: 'child', draft: d } : { k: 'agree', draft: d })}
      />
    );
  }
  if (step.k === 'agree') {
    return (
      <RecordAgreementScreen
        name={step.draft.full_name} online={online} status={busy === 'working' ? 'saving' : busy} capacityTicked={ticks.capacity} agreedTicked={ticks.agreed} method={method} notSaved={leftWithout}
        showText={reading} onRead={() => setReading(true)} onCloseText={() => setReading(false)} onCapacity={(on) => setTicks({ ...ticks, capacity: on })} onAgreed={(on) => setTicks({ ...ticks, agreed: on })}
        onMethod={setMethod} onSave={() => method && void create(step.draft, { textVersion: CONSENT_VERSIONS.managed_adult, method })} onBack={back} onOk={toList}
      />
    );
  }
  if (step.k === 'child') {
    return (
      <ChildConsentScreen
        childName={step.draft.full_name} online={online} status={busy === 'working' ? 'saving' : busy} parentTicked={ticks.parent} agreeTicked={ticks.agree} notParent={notParent}
        onTickParent={(on) => setTicks({ ...ticks, parent: on })} onTickAgree={(on) => setTicks({ ...ticks, agree: on })}
        onAgree={() => void create(step.draft, { textVersion: CONSENT_VERSIONS.parental, method: 'button' })} onCancel={() => { if (ticks.parent) toList(); else setNotParent(true); }} onOk={toList}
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
          setAsking('working');
          // not_pending: it was decided or is gone; the reload shows what is true now.
          void withToken((tk) => api.cancelLeave(tk)).then(async (r) => {
            if (r.ok || r.code === 'not_pending') { setAsking('idle'); await load(); } else setAsking('failed');
          }, () => setAsking('failed'));
        }}
        onConfirm={() => {
          setAsking('working');
          void withToken((tk) => api.requestLeave(tk)).then(async (r) => {
            if (r.ok || r.code === 'owner_must_transfer') { setAsking('idle'); await load(); } else setAsking('failed');
          }, () => setAsking('failed'));
        }}
      />
    );
  }
  if (step.k === 'requests') {
    if (leave === null || leave === 'failed') return leaveGate;
    const decide = (id: string, approve: boolean) => {
      setDeciding((d) => ({ ...d, busy: 'working', declined: false, id, action: approve ? 'approve' : 'decline' }));
      void withToken((tk) => api.decideLeave(tk, { requestId: id, approve })).then(async (r) => {
        // A request that is no longer waiting (decided elsewhere, or the person left) is simply gone from the list after the reload.
        if (r.ok || r.code === 'not_pending' || r.code === 'not_found') { setDeciding({ confirmId: null, busy: 'idle', declined: r.ok && !approve }); await load(); } else setDeciding((d) => ({ ...d, busy: 'failed' }));
      }, () => setDeciding((d) => ({ ...d, busy: 'failed' })));
    };
    return (
      <LeaveRequestsScreen
        requests={leave.forOwner} confirmId={deciding.confirmId} busy={deciding.busy} workingId={deciding.id} action={deciding.action} online={online} declined={deciding.declined} onBack={toList}
        onApprove={(id) => setDeciding({ confirmId: id, busy: 'idle', declined: false })} onCancelApprove={() => setDeciding((d) => ({ ...d, confirmId: null, busy: 'idle' }))}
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
            onRemove={() => { setStep({ k: 'roles' }); setRemoving({ id: target.id, status: 'idle' }); }}
            onPick={(role) => { setRolesFailed(false); setStep({ k: 'roles' }); if (role === target.role) return; const prev = target.role as ChangeableRole; void withToken((tk) => api.changeRole(tk, { targetAccountId: target.id, role })).then((r) => { if (r.ok) setSnack({ id: target.id, name: target.name, role, prev }); else setRolesFailed(true); return load(); }); }}
          />
        ) : null}
        {removeTarget && removing ? (
          <RemoveMemberDialog
            name={removeTarget.name} online={online} status={removing.status} onCancel={() => setRemoving(null)}
            onConfirm={() => {
              setRemoving({ id: removeTarget.id, status: 'working' });
              // Already gone (not_found) is the answer the owner wanted: the reload shows the list as it is.
              void withToken((tk) => api.removeMember(tk, { accountId: removeTarget.id })).then(async (r) => {
                if (r.ok || r.code === 'not_found') { setRemoving(null); await load(); } else setRemoving({ id: removeTarget.id, status: 'failed' });
              }, () => setRemoving({ id: removeTarget.id, status: 'failed' }));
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
          setBusy('working');
          void withToken((tk) => api.transferOwnership(tk, { targetAccountId: target.id })).then((r) => {
            if (r.ok) { setDoneName(target.name); setConfirming(false); setBusy('idle'); void load(); } else setBusy('failed');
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
          setBusy('working');
          void withToken((tk) => api.createInvite(tk, { groupId: f.groupId, role: invite.role as InviteRole, claimProfileId: invite.handover && invite.forId ? invite.forId : undefined, handoverEmail: invite.handover && invite.forId ? invite.email : undefined })).then((r) => {
            if (r.ok) { setInvite({ role: null, handover: false, forId: null, adult: false, email: '', rejected: false }); go({ k: 'inviteReady', link: r.invite.link, expiresOn: r.invite.expiresOn }); } else if (r.code === 'invalid_email') { setInvite((x) => ({ ...x, rejected: true })); setBusy('idle'); } else setBusy('failed');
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
    const rows = (invites ?? []).map((i) => ({ id: i.id, role: i.role, forName: i.forName, expiresOn: i.expiresOn, status: i.status }));
    return <OpenInvitesScreen invites={rows} onAddPerson={() => go({ k: 'add' })} onBack={() => go({ k: 'list' })} />;
  }
  if (step.k === 'activity') {
    return <ActivityScreen entries={activity.entries} status={activity.status} hasMore={activity.hasMore} onLoadMore={() => void loadActivity(f, true)} onRetry={() => void loadActivity(f, false)} onBack={p.onExit} />;
  }
  const waitingChild = appr.id ? f.people.find((x) => x.id === appr.id) : undefined;
  return (
    <>
    <FamilyScreen
      role={f.role} people={f.people} online={online} onBack={p.onExit}
      leaveRequests={isOwner && leave && leave !== 'failed' && leave.forOwner.length > 0 ? leave.forOwner.length : undefined} leaveDeclined={!isOwner && leave !== null && leave !== 'failed' && leave.mine.status === 'declined'}
      onOpenPerson={() => {}} onApprove={(id) => dispatch({ t: 'open', id })} onAdd={() => go({ k: 'add' })} onInvite={() => go({ k: 'invite' })}
      onRoles={() => go({ k: 'roles' })} onRequests={() => go({ k: 'requests' })} onLeave={() => go({ k: 'leave' })}
    />
    {isOwner && (waitingChild || appr.declined) ? (
      <ChildApprovalDialog
        name={waitingChild?.name ?? ''} age={waitingChild?.age ?? 0} addedBy={waitingChild ? f.addedByName(waitingChild.id) : ''} online={online} confirming={appr.confirming}
        result={appr.declined ? 'declined' : null}
        status={appr.busy === 'working' ? (appr.confirming ? 'declining' : 'approving') : appr.busy === 'failed' ? 'failed' : 'idle'}
        onApprove={() => { if (!waitingChild) return; dispatch({ t: 'start' }); void withToken((tk) => api.approveChild(tk, waitingChild.id)).then((r) => { if (r.ok) { dispatch({ t: 'approved' }); void load(); } else dispatch({ t: 'fail' }); }); }}
        onDecline={() => dispatch({ t: 'askDecline' })}
        onCancel={() => dispatch({ t: 'cancel' })}
        onConfirmDecline={() => { if (!waitingChild) return; dispatch({ t: 'start' }); void withToken((tk) => api.declineChild(tk, waitingChild.id)).then((r) => { if (r.ok) { dispatch({ t: 'declined' }); void load(); } else dispatch({ t: 'fail' }); }); }}
      />
    ) : null}
    </>
  );
}

