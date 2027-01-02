import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { accountIdFromToken, ageInYears, canEditCard, emptyCard, planEmergencyEntry, rowToCard, saveDraftCard, todayInIndia, whoToAsk, type EmergencyCardInput, type EntryPerson, type EntryRow, type FamilyApi } from '@fhr/core';
import { PageTitle } from '../Heading.tsx';
import { Snackbar } from '../Snackbar.tsx';
import { backPast, navigate } from '../router.ts';
import { drafts } from './drafts.ts';
import { EditEmergencyCard } from './EditEmergencyCard.tsx';
import { EmergencyCardView } from './EmergencyCardView.tsx';
import { WhoseCard } from './WhoseCard.tsx';

type Step = { k: 'loading' } | { k: 'list'; rows: EntryRow[] } | { k: 'card'; profileId: string; entry: 'direct' | 'list' };
interface Shown { card: EmergencyCardInput | null; updatedAt: string | null; status: 'online' | 'loading' | 'failed' }

/** EC-1 and EC-2 on the web (STORY-051 AC1, AC5). The card is read from the server every time and held in memory only: nothing is written to the browser (security R8). All decisions are core's: `planEmergencyEntry`. */
export function EmergencyFlow(p: { api: FamilyApi; token: () => Promise<string | null>; online: boolean; look: 'standard' | 'calm'; /** A wide window in the Standard look (STORY-133). */ laptop?: boolean; personId: string | null }) {
  const [people, setPeople] = useState<{ me: string; list: EntryPerson[]; own: string | null; editable: Set<string>; asks: Map<string, string | null> } | null>(null);
  const { t } = useTranslation();
  // what is typed lives in `drafts`, one entry per person: this component holds none of it, so a change of person cannot carry it over
  useSyncExternalStore(drafts.subscribe, drafts.version, drafts.version);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState<{ id: string; saved: number; v: Shown } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!p.online) return;
    let live = true;
    void (async () => {
      const token = await p.token(); const me = token ? accountIdFromToken(token) : null;
      const r = token && me ? await p.api.loadFamilyRows(token).catch(() => null) : null;
      if (!live) return;
      if (!r || !r.ok || !me) { setFailed(true); return; }
      const today = todayInIndia(new Date());
      const own = r.memberships.find((m) => m.account_id === me)?.own_profile_id ?? null;
      const role = r.memberships.find((m) => m.account_id === me)?.role;
      const editable = new Set<string>(r.profiles.filter((x) => canEditCard(role, x.id, own)).map((x) => x.id));
      const asks = new Map<string, string | null>(r.profiles.map((x) => [x.id, whoToAsk(r, x.id, me)]));
      setFailed(false);
      setPeople({ me, list: r.profiles.map((x) => ({ id: x.id, name: x.full_name, age: x.date_of_birth ? ageInYears(x.date_of_birth, today) : null, born: x.date_of_birth ?? null })), own, editable, asks });
    })().catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [p.online, p.api, p.token, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // what was opened while online stays on screen when the connection drops under it; a NEW visit offline (this flow mounted offline) has nothing to show
  const [startedOnline] = useState(p.online);
  let step: Step = { k: 'loading' };
  if (people) {
    const plan = planEmergencyEntry({ platform: 'web', online: p.online || people !== null, ownProfileId: people.own, managedIds: [], people: people.list });
    if (p.personId) step = { k: 'card', profileId: p.personId, entry: plan.kind === 'direct' ? 'direct' : 'list' };
    else if (plan.kind === 'direct') step = { k: 'card', profileId: plan.profileId, entry: 'direct' };
    else if (plan.kind === 'list') step = { k: 'list', rows: plan.rows };
  }
  const profileId = step.k === 'card' ? step.profileId : null;
  const key = people && profileId ? `${people.me}:${profileId}` : null;
  const saved = key ? drafts.saved(key) : 0;
  // leaving the person or the page closes the form; the draft stays for when "Edit" is pressed there again
  useEffect(() => {
    if (!key) return;
    return () => { drafts.update(key, { on: false }); drafts.forget(); }; // "Undo" does not outlive the person on screen
  }, [key]);

  useEffect(() => {
    if (!profileId || !p.online) return;
    let live = true;
    void (async () => {
      const token = await p.token();
      const r = token ? await p.api.emergencyCard(token, profileId) : ({ ok: false } as const);
      if (!live) return;
      // refused (an ended session, a removed member): "Undo" gives nothing back (security review U2)
      if (!r.ok && 'code' in r && r.code === 'refused') drafts.forget();
      if (r.ok && key && !drafts.get(key)?.on) drafts.confirmed(key, r.row ? rowToCard(r.row) : null);
      setShown({ id: profileId, saved, v: r.ok ? { card: r.row ? rowToCard(r.row) : null, updatedAt: r.row?.updated_at ?? null, status: 'online' } : { card: null, updatedAt: null, status: 'failed' } });
    })().catch(() => { if (live) setShown({ id: profileId, saved, v: { card: null, updatedAt: null, status: 'failed' } }); });
    return () => { live = false; };
  }, [profileId, p.online, p.api, p.token, tick, saved]); // eslint-disable-line react-hooks/exhaustive-deps

  const edit = key ? drafts.get(key) : undefined;
  const canEdit = people?.editable.has(profileId ?? '') ?? false;
  const editing = !!edit?.on && canEdit;
  // a card or its form opens at the top of the page, with the name in view ("Edit card" is at the end of the card)
  useEffect(() => {
    if (profileId && typeof window !== 'undefined') window.scrollTo(0, 0);
  }, [profileId, editing]);

  const home = () => navigate('/');
  // "Delete what I typed" takes away the button pressed: to the top of the form and its title (design review)
  const toTop = () => {
    if (typeof window === 'undefined') return;
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>('[data-testid="ec-title"]')?.focus();
  };
  // after Cancel or "Delete what I typed", while there is something to give back (EMERGENCY-FORM-END section 3)
  const undo = (now?: { card: EmergencyCardInput | null; since: string | null }) => {
    if (!key || !drafts.undoable(key)) return null;
    return <Snackbar flow testId="ec-typed-undo" undoTestId="ec-typed-undo-button" message={t('emergency.typedDeleted')} onDismiss={() => drafts.forget()} onUndo={() => drafts.undo(key, now)} />;
  };
  // a card already on screen stays while it is in memory (the connection may drop under it); a NEW visit offline has nothing to show
  const held = startedOnline;
  if (!p.online && !held) return <EmergencyCardView laptop={p.laptop} name="" age={null} look={p.look} entry="list" card={null} updatedAt={null} status="offline" canEdit={false} onBack={home} />;
  if (failed) return <EmergencyCardView laptop={p.laptop} name="" age={null} look={p.look} entry="list" card={null} updatedAt={null} status="failed" canEdit={false} onRetry={() => { setFailed(false); setTick((n) => n + 1); }} onBack={home} />;
  if (step.k === 'loading') return <EmergencyCardView laptop={p.laptop} name="" age={null} look={p.look} entry="list" card={null} updatedAt={null} status={p.online ? 'loading' : 'failed'} canEdit={false} onBack={home} />;
  if (step.k === 'list') return <WhoseCard rows={step.rows} look={p.look} onOpen={(id) => navigate(`/emergency/${encodeURIComponent(id)}`)} onBack={home} />;
  const person = people?.list.find((x) => x.id === step.profileId);
  // a card read before the last save is not shown, nor one with a save still under way: "Loading", never the old values, and so no "Edit card" on them
  const v = shown && shown.id === step.profileId && shown.saved === saved && !(key && drafts.pending(key)) ? shown.v : { card: null, updatedAt: null, status: p.online ? ('loading' as const) : ('failed' as const) };
  if (key && edit && editing) {
    // the person, the key and the opening this form is for: a save sends these, whatever is on screen when its answer arrives
    const pid = step.profileId;
    const { opened } = edit;
    const save = async (card: EmergencyCardInput) => {
      // an empty card nobody emptied is never sent: it could only replace a card with nothing
      if (!edit.draft && JSON.stringify(card) === JSON.stringify(emptyCard())) { drafts.drop(key); return; }
      drafts.update(key, { status: 'saving', errors: undefined }, opened);
      drafts.sent(key);
      // the card the draft began from, or, once it was seen to have changed, the newer one that the draft was carried over to and that was shown
      const over = { since: edit.since, base: edit.base };
      try {
        const token = await p.token();
        const r = token ? await saveDraftCard(p.api, token, pid, card, over) : ({ ok: false, code: 'failed' } as const);
        if (r.ok) { drafts.done(key, opened); return; }
        if (r.code === 'changed') { drafts.moved(key, r.newer, opened); return; }
        drafts.update(key, { status: r.code === 'validation' ? 'idle' : r.code === 'unread' ? 'unsure' : 'failed', errors: r.code === 'validation' ? r.errors : undefined }, opened);
      } finally {
        drafts.answered(key);
      }
    };
    return (
      <>
      <main className="page">
        {/* whose card this is, always with the form */}
        <PageTitle testId="ec-title" docTitle={t('emergency.whoseTitle')}>{person?.name ?? ''}</PageTitle>
        <EditEmergencyCard key={`${key}:${opened}`} card={edit.from ?? null} changed={edit.newer}
          onSeeNew={() => drafts.update(key, { on: false })}
          onDiscardTyped={() => { drafts.discardTyped(key); toTop(); }} canEdit editing online={p.online} status={edit.status} errors={edit.errors} draft={edit.draft} typing={edit.typing}
          onAdd={() => {}} onEdit={() => {}} onChange={(draft) => drafts.update(key, { draft }, opened)} onTyping={(typing) => drafts.update(key, { typing }, opened)}
          onSave={(c) => { void save(c); }} onCancel={() => drafts.cancel(key)} />
      </main>
      {undo()}
      </>
    );
  }
  return (
    <>
    <EmergencyCardView laptop={p.laptop} born={person?.born ?? null} saveProblem={edit?.newer ? 'changed' : edit && (edit.status === 'failed' || edit.status === 'unsure') ? edit.status : undefined} name={person?.name ?? ''} age={person?.age ?? null} look={p.look} entry={step.entry} card={v.card} updatedAt={v.updatedAt} status={v.status} canEdit={canEdit} ownerName={people?.asks.get(step.profileId) ?? undefined} onEdit={() => { if (key) drafts.open(key, v.card, v.updatedAt); }}
      onRetry={() => setTick((n) => n + 1)} onBack={() => { if (!backPast()) { if (step.entry === 'list') navigate('/emergency'); else home(); } }} />
    {undo(v.status === 'online' ? { card: v.card, since: v.updatedAt } : undefined)}
    </>
  );
}
