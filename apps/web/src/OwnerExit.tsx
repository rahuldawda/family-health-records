import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CONSENT_VERSIONS, accountIdFromToken, buildFamily, heldPeople, isDenied, noteUndone, noteWithdrawn, todayInIndia, undoFailureReason, writeOutcome, type FamilyApi, type FamilyView, type HeldPerson, type WithdrawnProfile, type WriteOutcome } from '@fhr/core';
import { ChildApprovalDialog } from './ChildApprovalDialog.tsx';
import { ChildConsentScreen } from './ChildConsentScreen.tsx';
import { PageTitle, useTopOfPage } from './Heading.tsx';
import { InviteCreateScreen, type InviteRole } from './InviteCreateScreen.tsx';
import { InviteReadyScreen } from './InviteReadyScreen.tsx';
import { indiaDateTime } from './indiaDate.ts';
import { OwnerOnlyNotice } from './OwnerOnlyNotice.tsx';
import { QrCode } from './QrCode.tsx';
import { RecordAgreementScreen } from './RecordAgreementScreen.tsx';
import { TransferOwnershipScreen } from './TransferOwnershipScreen.tsx';
import { WithdrawConsentDialog } from './WithdrawConsentDialog.tsx';

export interface OwnerExitProps {
  api: FamilyApi;
  token: () => Promise<string | null>;
  /** "Transfer ownership" (FS-10 alone, AC15) or "Go to Family" (the people who hold up the deletion, AC16). */
  kind: 'transfer' | 'people';
  online: boolean;
  /** Opened from "This page needs an update": no Undo here (AC16). */
  fromUpdate: boolean;
  onBack: () => void;
  onDone: () => void;
  onTransferred: (name: string) => void;
}

type Withdrawal = Parameters<typeof WithdrawConsentDialog>[0]['dates'];
type View =
  | { k: 'main' }
  | { k: 'person'; id: string }
  | { k: 'undo'; id: string; name: string; child: boolean }
  | { k: 'invite'; id: string }
  | { k: 'ready'; link: string; expiresOn: string };
interface Data { fam: FamilyView; people: HeldPerson[]; withdrawn: WithdrawnProfile[] }
/** A change that got no answer is read back (STORY-051). 'unread': it could not be, so the screen is already saying only that the change may not be saved (LOST-ANSWERS section 5). */
type Settle = (answer: { ok: boolean; code?: string } | null, isDone: (now: Data) => boolean) => Promise<{ outcome: WriteOutcome; now: Data | null }>;

/** Everything these screens draw, read from the server; null when any of it could not be read. */
async function readAll(api: FamilyApi, getToken: () => Promise<string | null>, kind: OwnerExitProps['kind']): Promise<Data | null> {
  const token = await getToken();
  const me = token ? accountIdFromToken(token) : null;
  const rows = token && me ? await api.loadFamilyRows(token).catch(() => null) : null;
  const fam = rows && rows.ok && me ? buildFamily(rows, me, todayInIndia(new Date())) : null;
  if (!fam || !token) return null;
  if (kind !== 'people' || fam.role !== 'owner') return { fam, people: [], withdrawn: [] };
  const [gone, invites] = await Promise.all([api.listWithdrawn(token), api.listInvites(token, { groupId: fam.groupId })]);
  return gone.ok && invites.ok ? { fam, people: heldPeople(fam, gone.withdrawn, invites.invites, new Date()), withdrawn: gone.withdrawn } : null;
}

/** The only screens an owner who has not agreed can reach on the way to deleting the account: no tabs, no menu, nobody's reports (design contract STORY-110, 3a and 3b). */
export function OwnerExit(p: OwnerExitProps) {
  const { t } = useTranslation();
  const { api, online } = p;
  const getToken = p.token;
  const [data, setData] = useState<Data | 'loading' | 'failed'>('loading');
  const [view, setView] = useState<View>({ k: 'main' });
  const [again, reload] = useReducer((n: number) => n + 1, 0);
  const [focusName, setFocusName] = useState<string | null>(null);
  const [unsure, setUnsure] = useState(false);
  useTopOfPage(view.k, view.k === 'main' && focusName !== null);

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
  const back = <button type="button" className="btn btn-text btn-back" data-testid="held-back" onClick={p.onBack}>{t('common.back')}</button>;
  const title = p.kind === 'transfer' ? t('family.transfer.title') : t('family.list.title');

  if (data === 'loading' || data === 'failed') {
    return (
      <main className="page">
        {back}
        <PageTitle testId={p.kind === 'people' ? 'held-title' : undefined}>{title}</PageTitle>
        {data === 'loading' ? <p role="status">{t('family.loading')}</p> : (
          <>
            {unsure ? <p className="banner" role="status" data-testid="family-change-unsure">{t('family.changeUnsure')}</p> : null}
            <p className="banner banner-error" role="alert">{online ? t('family.loadFailed') : t('family.needsConnection')}</p>
            <button type="button" className="btn btn-primary" data-testid="held-retry" onClick={() => { setData('loading'); reload(); }}>{t('common.tryAgain')}</button>
          </>
        )}
      </main>
    );
  }
  const { fam, people } = data;
  if (fam.role !== 'owner') return <OwnerOnlyNotice onBack={p.onBack} />;
  if (p.kind === 'transfer') return <Transfer {...p} fam={fam} settle={settle} />;
  if (view.k === 'main') return <HeldList {...p} people={people} focusName={focusName} onFocused={() => setFocusName(null)} onOpen={(id) => setView({ k: 'person', id })} onUndo={(x) => setView({ k: 'undo', id: x.id, name: x.name, child: x.age < 18 })} />;
  if (view.k === 'undo') return <Undo {...p} settle={settle} person={view} onList={() => toList(view.id)} />;
  if (view.k === 'invite') return <Invite {...p} settle={settle} fam={fam} personId={view.id} onList={() => toList()} onReady={(link, expiresOn) => setView({ k: 'ready', link, expiresOn })} />;
  if (view.k === 'ready') return <InviteReadyScreen link={view.link} expiresOn={view.expiresOn} renderQr={(v) => <QrCode value={v} />} onBack={() => toList()} onShare={() => navigator.clipboard.writeText(view.link).then(() => true, () => false)} />;
  const person = people.find((x) => x.id === view.id);
  if (!person) return <HeldList {...p} people={people} onOpen={(id) => setView({ k: 'person', id })} onUndo={() => {}} />;
  return <Person {...p} settle={settle} person={person} onList={toList} onInvite={() => setView({ k: 'invite', id: person.id })} />;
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
          const token = await p.token().catch(() => null);
          const r = token ? await p.api.transferOwnership(token, { targetAccountId: target.id }) : null;
          const { outcome } = await p.settle(r, (now) => now.fam.members.some((m) => m.id === target.id && m.role === 'owner'));
          if (outcome === 'done') p.onTransferred(target.name); else if (outcome === 'failed') { setConfirming(false); setBusy('failed'); }
        })();
      }}
    />
  );
}

function HeldList(p: OwnerExitProps & { people: HeldPerson[]; focusName?: string | null; onFocused?: () => void; onOpen: (id: string) => void; onUndo: (x: HeldPerson) => void }) {
  const { t } = useTranslation();
  const holding = p.people.filter((x) => x.withdrawal === null);
  const canUndoSome = !p.fromUpdate && p.people.some((x) => x.withdrawal?.canUndo);
  const { focusName, onFocused } = p;
  const gone = useRef<HTMLElement>(null);
  // An effect, so that it runs after the title has taken the focus: the name the person comes back to keeps it, and focus() brings it into view.
  useEffect(() => { if (gone.current) { gone.current.focus(); onFocused?.(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className="page">
      <button type="button" className="btn btn-text btn-back" data-testid="held-back" onClick={p.onBack}>{t('common.back')}</button>
      <PageTitle testId="held-title">{t('family.list.title')}</PageTitle>
      {holding.length > 0 ? <p data-testid="held-body">{t('consent.held.body')}</p> : null}
      {p.online ? null : <p id="held-offline" className="note">{t('family.needsConnection')}</p>}
      <ul className="rows">
        {p.people.map((x) => (
          <li key={x.id}>
            {x.withdrawal === null ? (
              <button type="button" className="row row-button person-row" data-testid={`held-row-${x.id}`} aria-disabled={!p.online} onClick={() => { if (p.online) p.onOpen(x.id); }}>
                <span className="held-text">
                  <strong>{x.name}</strong>
                  <span className="note">{t('family.list.age', { age: x.age })}</span>
                  {x.invited ? <span className="note" data-testid={`held-invited-${x.id}`}>{t('consent.held.invited', { name: x.name })}</span> : null}
                  {x.waiting ? <span className="note" data-testid={`held-waiting-${x.id}`}>{t('family.list.waiting')}</span> : null}
                </span>
                <span className="held-chevron" aria-hidden="true" />
              </button>
            ) : (
              <div className="held-gone" role="group" aria-labelledby={`held-name-${x.id}`}>
                <strong id={`held-name-${x.id}`} className="held-name" tabIndex={-1} ref={focusName === x.id ? gone : undefined}>{x.name}</strong>
                <span className="note">{t('family.list.age', { age: x.age })}</span>
                <span className="chip" data-testid={`held-withdrawn-${x.id}`}>{t('family.withdraw.chip')}</span>
                <p data-testid={`held-undo-until-${x.id}`}>{t('family.withdraw.banner', { date: indiaDateTime(x.withdrawal.undoUntil, t) })}</p>
                {p.fromUpdate ? <p data-testid={`held-undo-update-${x.id}`}>{t('consent.held.undoUpdateWeb')}</p>
                  : x.withdrawal.canUndo ? <button type="button" className="btn btn-outlined" data-testid={`held-undo-${x.id}`} aria-label={t('consent.held.undoFor', { name: x.name })} aria-disabled={!p.online} onClick={() => { if (p.online) p.onUndo(x); }}>{t('family.withdraw.undo')}</button> : null}
              </div>
            )}
          </li>
        ))}
      </ul>
      {holding.length === 0 ? (
        <>
          <p role="status" data-testid="held-can-delete">{t('consent.again.canDelete')}</p>
          {canUndoSome ? <p data-testid="held-undo-first">{t('consent.held.undoFirst')}</p> : null}
          <button type="button" className="btn btn-primary" data-testid="held-done" onClick={p.onDone}>{t('export.doneButton')}</button>
        </>
      ) : null}
    </main>
  );
}

/** FS-5 with less on it: invite, and withdraw or decline. */
function Person(p: OwnerExitProps & { settle: Settle; person: HeldPerson; onList: (focus?: string) => void; onInvite: () => void }) {
  const { t } = useTranslation();
  const x = p.person;
  const [dialog, setDialog] = useState<null | { of: string; dates: Withdrawal; hasOpenInvite: boolean; state: 'ready' | 'saving' | 'error' | 'done' | 'not_allowed' }>(null);
  const [decline, setDecline] = useState<'closed' | 'open' | 'working' | 'failed'>('closed');
  const child = x.age < 18;
  const preview = async () => {
    setDialog({ of: x.id, dates: null, hasOpenInvite: false, state: 'ready' });
    const token = await p.token().catch(() => null);
    const r = token ? await p.api.previewWithdrawal(token, x.id) : null;
    const next = r?.ok ? { of: x.id, dates: r.preview, hasOpenInvite: r.preview.hasOpenInvite, state: 'ready' as const } : { of: x.id, dates: null, hasOpenInvite: false, state: r && isDenied(r) ? 'not_allowed' as const : 'error' as const };
    // A late answer fills only the dialog that asked for it: same person, still open and still waiting for the dates.
    setDialog((open) => (open && open.of === x.id && open.dates === null ? next : open));
  };
  const button = (testId: string, words: string, onClick: () => void, danger?: boolean) => (
    <button type="button" className={`btn btn-outlined${danger ? ' btn-danger held-gap' : ''}`} data-testid={testId} aria-disabled={!p.online} onClick={() => { if (p.online) onClick(); }}>{words}</button>
  );
  return (
    <main className="page">
      <button type="button" className="btn btn-text btn-back" data-testid="held-back" onClick={() => p.onList()}>{t('common.back')}</button>
      <PageTitle testId="person-title" docTitle={t('family.list.title')}>{x.name}</PageTitle>
      <p>{t('family.list.age', { age: x.age })}</p>
      {p.online ? null : <p className="note">{t('family.needsConnection')}</p>}
      {child ? null : x.invited ? <p data-testid="held-invited">{t('consent.held.invited', { name: x.name })}</p> : (
        <>
          {button('held-invite', t('consent.held.invite', { name: x.name }), p.onInvite)}
          <p className="note" data-testid="held-invite-help">{t('consent.held.inviteHelp', { name: x.name })}</p>
        </>
      )}
      {decline === 'failed' ? <p className="banner banner-error" role="alert">{t('family.nothingChanged')}</p> : null}
      {x.waiting ? button('held-decline', t('family.child.decline'), () => setDecline('open'), true) : button('held-withdraw', t('family.withdraw.row'), () => void preview(), true)}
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
      {dialog ? (
        <WithdrawConsentDialog
          name={x.name} kind={child ? 'child' : 'adult'} dates={dialog.dates} hasOpenInvite={dialog.hasOpenInvite} state={dialog.state} online={p.online} note={p.fromUpdate ? t('consent.held.undoUpdateWeb') : undefined}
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
      ) : null}
    </main>
  );
}

/** STORY-101 AC10 from the list: the FS-6 (adult) or FS-4 (child) steps. The person who undoes has agreed to nothing themselves, and nothing is recorded for them. */
function Undo(p: OwnerExitProps & { settle: Settle; person: { id: string; name: string; child: boolean }; onList: () => void }) {
  const { t } = useTranslation();
  const [ticks, setTicks] = useState({ capacity: false, agreed: false, parent: false, agree: false });
  const [method, setMethod] = useState<'oral' | 'signed_form' | null>(null);
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle');
  const [left, setLeft] = useState<'capacity' | 'other' | null>(null);
  const [reading, setReading] = useState(false);
  const [notParent, setNotParent] = useState(false);
  const [refused, setRefused] = useState<'expired' | 'not_allowed' | 'already' | 'old_text' | null>(null);
  const { id, name } = p.person;
  const save = async (m: 'oral' | 'signed_form' | 'button') => {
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
  const notice = (words: ReactNode, extra?: ReactNode) => (
    <main className="page">
      <PageTitle testId={refused === 'old_text' ? 'update-needed-title' : 'undo-notice-title'} docTitle={refused === 'old_text' ? t('consent.update.titleWeb') : t('family.list.title')}>{refused === 'old_text' ? t('consent.update.titleWeb') : name}</PageTitle>
      <p role="alert" data-testid="undo-notice">{words}</p>
      {extra}
      <button type="button" className={extra ? 'btn btn-text' : 'btn btn-primary'} data-testid="undo-notice-back" onClick={p.onList}>{t('common.back')}</button>
    </main>
  );
  if (refused === 'old_text') return notice(t('family.withdraw.undoLeft'), <button type="button" className="btn btn-primary" data-testid="update-needed-get" onClick={() => location.reload()}>{t('consent.update.reload')}</button>);
  if (refused) return notice(refused === 'expired' ? t('family.withdraw.undoExpired', { name }) : refused === 'already' ? t('family.withdraw.undoAlready') : t('family.withdraw.cannot', { name }));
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
