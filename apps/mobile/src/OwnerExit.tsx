import { useCallback, useEffect, useReducer, useRef, useState, type ComponentRef, type MutableRefObject, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, Share, View, findNodeHandle } from 'react-native';
import { Text } from './text.tsx';
import { useTranslation } from 'react-i18next';
import { CONSENT_VERSIONS, accountIdFromToken, buildFamily, heldPeople, isDenied, noteUndone, noteWithdrawn, todayInIndia, undoFailureReason, writeOutcome, type FamilyApi, type FamilyView, type HeldPerson, type WithdrawnProfile, type WriteOutcome, type WithdrawalDates } from '@fhr/core';
import { space } from '@fhr/ui';
import { useRadius } from './regular-sizes.tsx';
import { ChildApprovalDialog } from './ChildApprovalDialog.tsx';
import { ChildConsentScreen } from './ChildConsentScreen.tsx';
import { indiaDateTime } from './indiaDate.ts';
import { InviteCreateScreen, type InviteRole } from './InviteCreateScreen.tsx';
import { inviteShareText } from './invite-share.ts';
import { InviteReadyScreen } from './InviteReadyScreen.tsx';
import { BackButton, Banner, Body, Button, Chip, Screen, Title, useColors, useScale } from './kit.tsx';
import { OwnerOnlyNotice } from './OwnerOnlyNotice.tsx';
import { QrCode } from './QrCode.tsx';
import { RecordAgreementScreen, type AgreeMethod } from './RecordAgreementScreen.tsx';
import { TransferOwnershipScreen } from './TransferOwnershipScreen.tsx';
import { NewVersionButton, NoticeBack } from './update/GetNewVersion.tsx';
import { focusNode } from './upload/focus.ts';
import { WithdrawConsentScreen } from './WithdrawConsentScreen.tsx';

export interface OwnerExitProps {
  api: FamilyApi;
  token: () => Promise<string>;
  /** "Transfer ownership" (FS-10 alone, AC15) or "Go to Family" (the people who hold up the deletion, AC16). */
  kind: 'transfer' | 'people';
  online: boolean;
  /** Opened from "This app needs an update": no Undo here (AC16). */
  fromUpdate: boolean;
  /** Filled in with what system Back does here. */
  backRef?: MutableRefObject<(() => void) | null>;
  onBack: () => void;
  onDone: () => void;
  onTransferred: (name: string) => void;
}

type View_ =
  | { k: 'main' }
  | { k: 'person'; id: string }
  | { k: 'undo'; id: string; name: string; child: boolean }
  | { k: 'invite'; id: string }
  | { k: 'ready'; link: string; expiresOn: string };
interface Data { fam: FamilyView; people: HeldPerson[]; withdrawn: WithdrawnProfile[] }
/** A change that got no answer is read back (STORY-051). 'unread': it could not be, so the screen is already saying only that the change may not be saved (LOST-ANSWERS section 5). */
type Settle = (answer: { ok: boolean; code?: string } | null, isDone: (now: Data) => boolean) => Promise<{ outcome: WriteOutcome; now: Data | null }>;

/** Everything these screens draw, read from the server; null when any of it could not be read. */
async function readAll(api: FamilyApi, getToken: () => Promise<string>, kind: OwnerExitProps['kind']): Promise<Data | null> {
  const token = await getToken();
  const me = accountIdFromToken(token);
  const rows = me ? await api.loadFamilyRows(token) : null;
  const fam = rows && rows.ok && me ? buildFamily(rows, me, todayInIndia(new Date())) : null;
  if (!fam) return null;
  if (kind !== 'people' || fam.role !== 'owner') return { fam, people: [], withdrawn: [] };
  const [gone, invites] = await Promise.all([api.listWithdrawn(token), api.listInvites(token, { groupId: fam.groupId })]);
  return gone.ok && invites.ok ? { fam, people: heldPeople(fam, gone.withdrawn, invites.invites, new Date()), withdrawn: gone.withdrawn } : null;
}

/** The only screens an owner who has not agreed can reach on the way to deleting the account: no tabs, nobody's reports (design contract STORY-110, 3a and 3b). */
export function OwnerExit(p: OwnerExitProps) {
  const { t } = useTranslation();
  const { api, online } = p;
  const getToken = p.token;
  const [data, setData] = useState<Data | 'loading' | 'failed'>('loading');
  const [view, setView] = useState<View_>({ k: 'main' });
  const [again, reload] = useReducer((n: number) => n + 1, 0);
  const [focusName, setFocusName] = useState<string | null>(null);
  const [unsure, setUnsure] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      const next = await readAll(api, getToken, p.kind).catch(() => null);
      if (!live) return;
      setData(next ?? 'failed');
      if (next) setUnsure(false);
    })();
    return () => { live = false; };
  }, [api, getToken, p.kind, again]);

  // A failed read keeps the sentence; a family that loads shows what is true now, and the sentence goes.
  const settle: Settle = async (answer, isDone) => {
    let now: Data | null = null;
    const outcome = await writeOutcome(answer, async () => (now = await readAll(api, getToken, p.kind)), isDone);
    // the undo and invite forms are out of date after this: the list comes back with "Try again"
    if (outcome === 'unread') { setUnsure(true); setView((v) => (v.k === 'undo' || v.k === 'invite' ? { k: 'main' } : v)); setData('failed'); }
    return { outcome, now: now as Data | null };
  };

  const toList = useCallback((focus?: string) => { setData('loading'); setView({ k: 'main' }); setFocusName(focus ?? null); reload(); }, []);
  // A step inside (person, undo, invite) goes back to the list; the first screen goes back to where the person came from.
  const { backRef, onBack } = p;
  const inside = view.k !== 'main';
  const innerBackRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!backRef) return;
    backRef.current = () => { if (innerBackRef.current) innerBackRef.current(); else if (inside) toList(); else onBack(); };
    return () => { backRef.current = null; };
  }, [backRef, inside, toList, onBack]);

  const header = <BackButton testID="held-back" onPress={p.onBack} />;
  const title = p.kind === 'transfer' ? t('family.transfer.title') : t('family.list.title');
  if (data === 'loading' || data === 'failed') {
    return (
      <Screen header={header} footer={data === 'failed' ? <Button kind="primary" testID="held-retry" label={t('common.tryAgain')} onPress={() => { setData('loading'); reload(); }} /> : undefined}>
        <Title testID={p.kind === 'people' ? 'held-title' : undefined}>{title}</Title>
        {unsure && data === 'failed' ? <Banner testID="family-change-unsure">{t('family.changeUnsure')}</Banner> : null}
        {data === 'loading' ? <Body muted live>{t('family.loading')}</Body> : <Banner error>{online ? t('family.loadFailed') : t('family.needsConnection')}</Banner>}
      </Screen>
    );
  }
  const { fam, people } = data;
  if (fam.role !== 'owner') return <OwnerOnlyNotice onBack={p.onBack} />;
  if (p.kind === 'transfer') return <Transfer {...p} fam={fam} settle={settle} />;
  const list = <HeldList {...p} people={people} focusName={focusName} onOpen={(id) => setView({ k: 'person', id })} onUndo={(x) => setView({ k: 'undo', id: x.id, name: x.name, child: x.age < 18 })} />;
  if (view.k === 'main') return list;
  if (view.k === 'undo') return <Undo {...p} settle={settle} person={view} innerBackRef={innerBackRef} onList={() => toList(view.id)} />;
  if (view.k === 'invite') return <Invite {...p} settle={settle} fam={fam} personId={view.id} onList={() => toList()} onReady={(link, expiresOn) => setView({ k: 'ready', link, expiresOn })} />;
  if (view.k === 'ready') {
    const link = view.link;
    return <InviteReadyScreen link={link} expiresOn={view.expiresOn} renderQr={(v) => <QrCode value={v} />} onBack={() => toList()} onShare={() => { void Share.share({ message: inviteShareText(link, t) }); }} />;
  }
  const person = people.find((x) => x.id === view.id);
  if (!person) return list;
  return <Person {...p} settle={settle} person={person} innerBackRef={innerBackRef} onList={toList} onInvite={() => setView({ k: 'invite', id: person.id })} />;
}

function Transfer(p: OwnerExitProps & { fam: FamilyView; settle: Settle }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState<'idle' | 'working' | 'failed'>('idle');
  const candidates = p.fam.members.filter((m) => m.role !== 'owner');
  return (
    <TransferOwnershipScreen
      alone candidates={candidates} selectedId={picked} confirming={confirming} online={p.online} status={busy} onBack={p.onBack}
      onSelect={setPicked} onTransfer={() => setConfirming(true)} onCancel={() => setConfirming(false)}
      onConfirm={() => {
        const target = candidates.find((c) => c.id === picked);
        if (!target) return;
        setBusy('working');
        void (async () => {
          const token = await p.token().catch(() => null); // a session that cannot be read ends in the failure state, never in "working"
          const r = token ? await p.api.transferOwnership(token, { targetAccountId: target.id }) : null;
          const { outcome } = await p.settle(r, (now) => now.fam.members.some((m) => m.id === target.id && m.role === 'owner'));
          if (outcome === 'done') p.onTransferred(target.name); else if (outcome === 'failed') { setConfirming(false); setBusy('failed'); }
        })();
      }}
    />
  );
}

function Name({ children, focus, testID, color }: { children: ReactNode; focus?: boolean; testID?: string; color?: string }) {
  const c = useColors();
  const sc = useScale();
  const ref = useRef<ComponentRef<typeof Text>>(null);
  useEffect(() => { if (focus) focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current); }, [focus]);
  return <Text ref={ref} testID={testID} accessible style={[sc.heading, { color: color ?? c.onSurface }]}>{children}</Text>;
}

function HeldList(p: OwnerExitProps & { people: HeldPerson[]; focusName: string | null; onOpen: (id: string) => void; onUndo: (x: HeldPerson) => void }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const holding = p.people.filter((x) => x.withdrawal === null);
  const canUndoSome = !p.fromUpdate && p.people.some((x) => x.withdrawal?.canUndo);
  const [nameY, setNameY] = useState<number | null>(null); // where the name the person comes back to stands
  const line = [sc.body, { color: c.onSurfaceVariant }];
  const ink = p.online ? c.onSurface : c.onSurfaceVariant; // offline the row does nothing, and looks it
  return (
    <Screen header={<BackButton testID="held-back" onPress={p.onBack} />} showY={nameY}>
      <Title testID="held-title" focus={p.focusName === null}>{t('family.list.title')}</Title>
      {holding.length > 0 ? <Body testID="held-body">{t('consent.held.body')}</Body> : null}
      {p.online ? null : <Body muted>{t('family.needsConnection')}</Body>}
      {p.people.map((x) => (x.withdrawal === null ? (
        <Pressable
          key={x.id} testID={`held-row-${x.id}`} accessibilityRole="button" accessibilityState={{ disabled: !p.online }} onPress={p.online ? () => p.onOpen(x.id) : undefined}
          style={{ flexDirection: 'row', alignItems: 'center', minHeight: sc.rowMin, padding: space[3], marginBottom: space[3], borderWidth: 2, borderRadius: radius.md, borderColor: c.outlineVariant }}
        >
          <View style={{ flex: 1 }}>
            <Name color={ink}>{x.name}</Name>
            <Text style={line}>{t('family.list.age', { age: x.age })}</Text>
            {x.invited ? <Text testID={`held-invited-${x.id}`} style={line}>{t('consent.held.invited', { name: x.name })}</Text> : null}
            {x.waiting ? <Text testID={`held-waiting-${x.id}`} style={line}>{t('family.list.waiting')}</Text> : null}
          </View>
          <Text importantForAccessibility="no" style={[sc.heading, { color: ink }]}>{t('common.iconLeave')}</Text>
        </Pressable>
      ) : (
        <View key={x.id} onLayout={p.focusName === x.id ? (e) => setNameY(e.nativeEvent.layout.y) : undefined} style={{ paddingVertical: space[3], marginBottom: space[3] }}>
          <Name focus={p.focusName === x.id}>{x.name}</Name>
          <Body muted>{t('family.list.age', { age: x.age })}</Body>
          <Chip testID={`held-withdrawn-${x.id}`}>{t('family.withdraw.chip')}</Chip>
          <Body testID={`held-undo-until-${x.id}`}>{t('family.withdraw.banner', { date: indiaDateTime(x.withdrawal.undoUntil, t) })}</Body>
          {p.fromUpdate ? <Body testID={`held-undo-update-${x.id}`}>{t('consent.held.undoUpdate')}</Body>
            : x.withdrawal.canUndo ? <Button kind="outlined" testID={`held-undo-${x.id}`} label={t('family.withdraw.undo')} hint={x.name} disabled={!p.online} onPress={() => p.onUndo(x)} /> : null}
        </View>
      )))}
      {holding.length === 0 ? (
        <>
          <Body testID="held-can-delete" live>{t('consent.again.canDelete')}</Body>
          {canUndoSome ? <Body testID="held-undo-first">{t('consent.held.undoFirst')}</Body> : null}
          <Button kind="primary" testID="held-done" label={t('export.doneButton')} onPress={p.onDone} />
        </>
      ) : null}
    </Screen>
  );
}

/** FS-5 with less on it: invite, and withdraw or decline. */
function Person(p: OwnerExitProps & { settle: Settle; person: HeldPerson; innerBackRef: MutableRefObject<(() => void) | null>; onList: (focus?: string) => void; onInvite: () => void }) {
  const { t } = useTranslation();
  const x = p.person;
  const [dialog, setDialog] = useState<null | { of: string; dates: WithdrawalDates | null; hasOpenInvite: boolean; state: 'ready' | 'saving' | 'error' | 'done' | 'not_allowed' }>(null);
  const [decline, setDecline] = useState<'closed' | 'open' | 'working' | 'failed'>('closed');
  const child = x.age < 18;
  const { innerBackRef } = p;
  useEffect(() => {
    innerBackRef.current = dialog ? () => { if (dialog.state === 'ready' || dialog.state === 'error') setDialog(null); else if (dialog.state !== 'saving') p.onList(dialog.state === 'done' ? x.id : undefined); } : null;
    return () => { innerBackRef.current = null; };
  });
  const preview = async () => {
    setDialog({ of: x.id, dates: null, hasOpenInvite: false, state: 'ready' });
    const token = await p.token().catch(() => null);
    const r = token ? await p.api.previewWithdrawal(token, x.id) : null;
    const next = r?.ok ? { of: x.id, dates: r.preview, hasOpenInvite: r.preview.hasOpenInvite, state: 'ready' as const } : { of: x.id, dates: null, hasOpenInvite: false, state: r && isDenied(r) ? 'not_allowed' as const : 'error' as const };
    // A late answer fills only the dialog that asked for it: same person, still open and still waiting for the dates.
    setDialog((open) => (open && open.of === x.id && open.dates === null ? next : open));
  };
  if (dialog) {
    return (
      <WithdrawConsentScreen
        name={x.name} kind={child ? 'child' : 'adult'} dates={dialog.dates} hasOpenInvite={dialog.hasOpenInvite} state={dialog.state} online={p.online} note={p.fromUpdate ? t('consent.held.undoUpdate') : undefined}
        onRetry={() => void preview()} onCancel={() => setDialog(null)} onDone={() => p.onList(dialog.state === 'done' ? x.id : undefined)}
        onConfirm={() => {
          setDialog({ ...dialog, state: 'saving' });
          void (async () => {
            const token = await p.token().catch(() => null);
            const r = token ? await p.api.withdrawConsent(token, x.id) : null;
            // The result reaches only the dialog that is saving for this person, never one opened since.
            const show = (next: typeof dialog) => setDialog((open) => (open?.of === x.id && open.state === 'saving' ? next : open));
            const done = (dates: Parameters<typeof noteWithdrawn>[3]) => { if (token) noteWithdrawn(p.api, accountIdFromToken(token) ?? '', x.id, dates); show({ of: x.id, dates, hasOpenInvite: dialog.hasOpenInvite, state: 'done' }); };
            if (r?.ok) { done(r.dates); return; }
            const { outcome, now } = await p.settle(r, (read) => read.withdrawn.some((w) => w.profileId === x.id));
            const listed = now?.withdrawn.find((w) => w.profileId === x.id);
            if (outcome === 'done' && listed) done(listed); else if (outcome === 'failed') show({ ...dialog, state: r && isDenied(r) ? 'not_allowed' : 'error' });
          })();
        }}
      />
    );
  }
  return (
    <Screen header={<BackButton testID="held-back" onPress={() => p.onList()} />}>
      <Title testID="person-title" focus>{x.name}</Title>
      <Body>{t('family.list.age', { age: x.age })}</Body>
      {p.online ? null : <Body muted>{t('family.needsConnection')}</Body>}
      {child ? null : x.invited ? <Body testID="held-invited">{t('consent.held.invited', { name: x.name })}</Body> : (
        <>
          <Button kind="outlined" testID="held-invite" label={t('consent.held.invite', { name: x.name })} disabled={!p.online} onPress={p.onInvite} />
          <Body testID="held-invite-help" muted>{t('consent.held.inviteHelp', { name: x.name })}</Body>
        </>
      )}
      {decline === 'failed' ? <Banner error>{t('family.nothingChanged')}</Banner> : null}
      <View style={{ marginTop: space[6] }}>
        {x.waiting
          ? <Button kind="outlined" danger testID="held-decline" label={t('family.child.decline')} disabled={!p.online} onPress={() => setDecline('open')} />
          : <Button kind="outlined" danger testID="held-withdraw" label={t('family.withdraw.row')} disabled={!p.online} onPress={() => void preview()} />}
      </View>
      {decline === 'open' || decline === 'working' ? (
        <ChildApprovalDialog
          confirmOnly name={x.name} age={x.age} addedBy={x.addedBy} online={p.online} confirming status={decline === 'working' ? 'declining' : 'idle'}
          onApprove={() => {}} onDecline={() => {}} onCancel={() => setDecline('closed')}
          onConfirmDecline={() => {
            setDecline('working');
            void (async () => {
              const token = await p.token().catch(() => null);
              const r = token ? await p.api.declineChild(token, x.id) : null;
              const { outcome } = await p.settle(r, (now) => !now.people.some((y) => y.id === x.id));
              if (outcome === 'done') p.onList(); else if (outcome === 'failed') setDecline('failed');
            })();
          }}
        />
      ) : null}
    </Screen>
  );
}

/** STORY-101 AC10 from the list: the FS-6 (adult) or FS-4 (child) steps. The person who undoes has agreed to nothing themselves, and nothing is recorded for them. */
function Undo(p: OwnerExitProps & { settle: Settle; person: { id: string; name: string; child: boolean }; innerBackRef: MutableRefObject<(() => void) | null>; onList: () => void }) {
  const { t } = useTranslation();
  const [ticks, setTicks] = useState({ capacity: false, agreed: false, parent: false, agree: false });
  const [method, setMethod] = useState<AgreeMethod | null>(null);
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle');
  const [left, setLeft] = useState<'capacity' | 'other' | null>(null);
  const [reading, setReading] = useState(false);
  const [notParent, setNotParent] = useState(false);
  const [refused, setRefused] = useState<'expired' | 'not_allowed' | 'already' | 'old_text' | null>(null);
  const { id, name } = p.person;
  const { innerBackRef } = p;
  // Back from the form says that the withdrawal stands, as on the person's page.
  useEffect(() => {
    innerBackRef.current = refused ? null : reading ? () => setReading(false) : p.person.child ? () => setNotParent(true) : () => setLeft(ticks.capacity ? 'other' : 'capacity');
    return () => { innerBackRef.current = null; };
  });
  const save = async (m: AgreeMethod | 'button') => {
    setStatus('saving');
    const token = await p.token().catch(() => null);
    const u = token ? await p.api.undoWithdrawal(token, { profileId: id, method: m, attested: true, textVersion: p.person.child ? CONSENT_VERSIONS.parental : CONSENT_VERSIONS.managed_adult }) : null;
    if (u?.ok) { if (token) noteUndone(p.api, accountIdFromToken(token) ?? '', id); p.onList(); return; }
    if (u && u.code === 'offline') {
      const { outcome } = await p.settle(u, (now) => !now.withdrawn.some((w) => w.profileId === id));
      if (outcome === 'done') p.onList(); else if (outcome === 'failed') setStatus('failed');
      return;
    }
    const why = u && !u.ok ? undoFailureReason(u) : null;
    if (why) setRefused(why); else setStatus('failed');
  };
  if (refused) {
    return (
      <Screen footer={<NoticeBack testID="undo-notice-back" label={t('common.back')} onPress={p.onList} />}>
        <Title testID={refused === 'old_text' ? 'update-needed-title' : 'undo-notice-title'}>{refused === 'old_text' ? t('consent.update.title') : name}</Title>
        <Body live testID="undo-notice">{refused === 'old_text' ? t('family.withdraw.undoLeft') : refused === 'expired' ? t('family.withdraw.undoExpired', { name }) : refused === 'already' ? t('family.withdraw.undoAlready') : t('family.withdraw.cannot', { name })}</Body>
        {refused === 'old_text' ? <NewVersionButton online={p.online} /> : null}
      </Screen>
    );
  }
  if (p.person.child) {
    return (
      <ChildConsentScreen
        undo childName={name} online={p.online} status={status} parentTicked={ticks.parent} agreeTicked={ticks.agree} notParent={notParent}
        onTickParent={(on) => setTicks({ ...ticks, parent: on })} onTickAgree={(on) => setTicks({ ...ticks, agree: on })}
        onAgree={() => void save('button')} onCancel={() => setNotParent(true)} onOk={p.onList}
      />
    );
  }
  return (
    <RecordAgreementScreen
      undo name={name} online={p.online} status={status} capacityTicked={ticks.capacity} agreedTicked={ticks.agreed} method={method} notSaved={left}
      showText={reading} onRead={() => setReading(true)} onCloseText={() => setReading(false)}
      onCapacity={(on) => setTicks({ ...ticks, capacity: on })} onAgreed={(on) => setTicks({ ...ticks, agreed: on })} onMethod={setMethod}
      onSave={() => { if (method) void save(method); }} onBack={() => setLeft(ticks.capacity ? 'other' : 'capacity')} onOk={p.onList}
    />
  );
}

/** SI-7 with the person already chosen: the "for a person" tick and the list are not drawn. */
function Invite(p: OwnerExitProps & { settle: Settle; fam: FamilyView; personId: string; onList: () => void; onReady: (link: string, expiresOn: string) => void }) {
  const [f, setF] = useState<{ role: InviteRole | null; adult: boolean; email: string; rejected: boolean; status: 'idle' | 'creating' | 'failed' }>({ role: null, adult: false, email: '', rejected: false, status: 'idle' });
  return (
    <InviteCreateScreen
      fixedPerson handover people={p.fam.managed} forPersonId={p.personId} role={f.role} adultTicked={f.adult} email={f.email} emailRejected={f.rejected} status={f.status} online={p.online} onBack={p.onList}
      onRole={(role) => setF({ ...f, role })} onForPerson={() => {}} onTick={(adult) => setF({ ...f, adult })} onEmail={(email) => setF({ ...f, email, rejected: false })}
      onCreate={() => {
        const role = f.role;
        if (!role) return;
        setF({ ...f, status: 'creating' });
        void (async () => {
          const token = await p.token().catch(() => null);
          const r = token ? await p.api.createInvite(token, { groupId: p.fam.groupId, role, claimProfileId: p.personId, handoverEmail: f.email }) : null;
          if (r?.ok) p.onReady(r.invite.link, r.invite.expiresOn);
          else if (r && r.code === 'offline') {
            // The link is given only once: if the invite was made, the list says whom it waits for.
            const { outcome } = await p.settle(r, (now) => now.people.some((y) => y.id === p.personId && y.invited));
            if (outcome === 'done') p.onList(); else if (outcome === 'failed') setF((x) => ({ ...x, status: 'failed' }));
          }
          else if (r && r.code === 'invalid_email') setF((x) => ({ ...x, rejected: true, status: 'idle' }));
          else setF((x) => ({ ...x, status: 'failed' }));
        })();
      }}
    />
  );
}
