import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentRef } from 'react';
import { AccessibilityInfo, ScrollView, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { accountIdFromToken, callUrl, canEditCard, emergencyDrafts, emptyCard, sameOnCard, staleOfflineIds, whoToAsk, ageInYears, planEmergencyEntry, rowToCard, saveDraftCard, todayInIndia, type EmergencyCardInput, type EntryPerson, type EntryRow, type FamilyApi } from '@fhr/core';
import type { EmergencyStore, ServerCard } from '../offline/emergency-store.ts';
import { space } from '@fhr/ui';
import { BackButton, Snackbar, useColors, useSnackbarMs } from '../kit.tsx';
import { useLook, useSide } from '../look.ts';
import { useTitleCap } from '../title-cap.ts';
import { EmergencyCardView, type CardStatus } from './EmergencyCardView.tsx';
import { toServerCards } from '../offline/foreground-sync.ts';
import { EditEmergencyCard, type FieldNode, type ShowParts } from './EditEmergencyCard.tsx';
import { scrollToShow, type Box } from './scroll-to-show.ts';
import { WhoseCard } from './WhoseCard.tsx';
import { regularSizes } from '../regular-sizes.tsx';

interface Props {
  api: FamilyApi; store: EmergencyStore | null; backRef?: { current: (() => boolean) | null }; token: () => Promise<string>; online: boolean; look: 'standard' | 'calm';
  /** Whether a dialler can open this tel: URL (Linking.canOpenURL; the app never asks for CALL_PHONE). */
  canOpen: (url: string) => Promise<boolean>;
  /** The own profile id kept for an offline cold start (the saved cards do not say which is the person's own): the offline list puts that card first, with "(you)". */
  offlineOwn?: string | null;
  /** Opens a tel: link in the dialler. */
  onCall: (url: string) => void; onExit: () => void;
  /** The family rows just read: lets the saved copy drop a person who is no longer mine to keep (STORY-080). */
  onFamilyRows?: (rows: Parameters<typeof staleOfflineIds>[1], me: string, withdrawn: string[]) => void;
}
/** `key` is the account and person the form's draft belongs to. */
type Step = { k: 'loading' } | { k: 'list'; rows: EntryRow[]; othersOnline?: boolean } | { k: 'card'; profileId: string; entry: 'direct' | 'list' } | { k: 'edit'; profileId: string; entry: 'direct' | 'list'; key: string };
interface Shown { /** The save count the card was read at: an older one is not shown. */ saves?: number; name: string; age: number | null; /** 'YYYY-MM-DD', as the saved copy holds it. */ born?: string | null; card: EmergencyCardInput | null; updatedAt: string | null; status: CardStatus; copyFailed: boolean; canEdit: boolean; ownerName?: string }

/** EC-1 and EC-2 on Android (STORY-051): the Home button opens the list ("Whose card?"), or the card at once when only one can be opened. Online the card is read from the server and the offline copy is replaced in one
 *  call afterwards; offline it is read from the saved copy. All the decisions (which cards, which entry) are core's: `planEmergencyEntry`. */
export function EmergencyFlow(p: Props) {
  const [step, setStep] = useState<Step>({ k: 'loading' });
  const [shown, setShown] = useState<Shown | null>(null);
  const [people, setPeople] = useState<{ list: EntryPerson[]; own: string | null; managed: string[]; editable: Set<string>; asks: Map<string, string | null>; known: boolean }>({ list: [], own: null, managed: [], editable: new Set(), asks: new Map(), known: true });
  const [tick, setTick] = useState(0);
  const [canDial, setCanDial] = useState(true);
  // what is typed lives in core's drafts, one entry per account and person (EC-3): leaving keeps it, and nothing of it is written to the phone
  useSyncExternalStore(emergencyDrafts.subscribe, emergencyDrafts.version, emergencyDrafts.version);
  // the signed-in account; kept when the connection drops, so an open card and form stay the same person's, and known to a screen opened offline after an edit
  const [account, setAccount] = useState<string | null>(emergencyDrafts.account);
  const stepNow = useRef(step);
  const formScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  /** How far the form is scrolled. */
  const formAt = useRef(0);
  /** After "Undo" of a Cancel, or "Delete what I typed", TalkBack goes to the form's title when it is next drawn. */
  const titleNext = useRef(false);
  useEffect(() => { stepNow.current = step; });
  const c = useColors();
  const { t } = useTranslation();
  const reg = regularSizes(p.look === 'calm');
  const inLook = useLook() && p.look === 'standard';
  const side = useSide();
  const titleCap = useTitleCap(reg.type.headline.size, reg.type.headline.lineHeight);

  // who can be listed: the family as the server shows it, or, offline, the people whose cards are saved on this phone
  useEffect(() => {
    let live = true;
    void (async () => {
      const today = todayInIndia(new Date());
      let list: EntryPerson[] = []; let own: string | null = null; let managed: string[] = []; const editable = new Set<string>(); const asks = new Map<string, string | null>();
      if (p.online) {
        const token = await p.token(); const me = accountIdFromToken(token);
        setAccount(me);
        const r = token ? await p.api.loadFamilyRows(token).catch(() => null) : null;
        if (r && r.ok && me) {
          list = r.profiles.map((x) => ({ id: x.id, name: x.full_name, age: x.date_of_birth ? ageInYears(x.date_of_birth, today) : null, born: x.date_of_birth ?? null }));
          own = r.memberships.find((m) => m.account_id === me)?.own_profile_id ?? null;
          managed = r.profiles.filter((x) => x.managed_by === me).map((x) => x.id);
          const role = r.memberships.find((m) => m.account_id === me)?.role;
          for (const x of r.profiles) { if (canEditCard(role, x.id, own)) editable.add(x.id); asks.set(x.id, whoToAsk(r, x.id, me)); }
          p.onFamilyRows?.(r, me, []);
        }
      }
      const known = list.length > 0;
      if (list.length === 0) {
        for (const id of (await p.store?.ids()) ?? []) {
          const s = (await p.store?.read(id)) ?? { state: 'none' as const };
          if (s.state === 'ok') list.push({ id, name: s.profileName, age: ageInYears(s.birthDate, today), born: s.birthDate });
        }
        // no saved card at all (nothing saved yet, or a damaged store that was wiped): the own card is offered on its own, and opens as "Not available offline yet"
        if (list.length === 0 && p.offlineOwn) list = [{ id: p.offlineOwn, name: '', age: null }];
        managed = list.map((x) => x.id);
        own = p.offlineOwn && list.some((x) => x.id === p.offlineOwn) ? p.offlineOwn : null;
      }
      if (!live) return;
      setPeople({ list, own, managed, editable, asks, known });
      const plan = planEmergencyEntry({ platform: 'android', online: p.online, ownProfileId: own, managedIds: managed, people: list, familyKnown: known });
      // The connection changing reads the family again, maybe long after the person moved on: only the first screen or the list is replaced, never an open card or form.
      const show = (next: Step) => setStep((now) => (now.k === 'loading' || now.k === 'list' ? next : now));
      if (plan.kind === 'direct') show({ k: 'card', profileId: plan.profileId, entry: 'direct' });
      else if (plan.kind === 'list') show({ k: 'list', rows: plan.rows, othersOnline: plan.othersOnline });
    })().catch(() => { if (live) setStep((now) => (now.k === 'loading' ? { k: 'list', rows: [] } : now)); });
    return () => { live = false; };
  }, [p.online]); // eslint-disable-line react-hooks/exhaustive-deps

  // the card of one person
  const profileId = step.k === 'card' || step.k === 'edit' ? step.profileId : null;
  const key = profileId && account ? `${account}:${profileId}` : null;
  // "Undo" does not outlive the person on screen, nor this screen (leaving it, or the app locking)
  useEffect(() => () => emergencyDrafts.forget(), [key]);
  const saves = key ? emergencyDrafts.saved(key) : 0;
  useEffect(() => {
    if (!profileId) return;
    let live = true;
    const mark = emergencyDrafts.mark();
    const person = people.list.find((x) => x.id === profileId);
    const base = { saves, name: person?.name ?? '', age: person?.age ?? null, born: person?.born ?? null, canEdit: people.editable.has(profileId), ownerName: people.asks.get(profileId) ?? undefined };
    const failed: Shown = { ...base, canEdit: false, card: null, updatedAt: null, status: 'failed', copyFailed: false };
    // what stays on screen when the card cannot be read: nothing until the saved copy has been looked at, and the server's card once it has answered
    let couldNotCheck = (): Shown => failed;
    void (async () => {
      const saved = (await p.store?.read(profileId)) ?? { state: 'none' as const };
      // "Edit card" only on a card the server has just sent (security A1): the form of a saved copy would write that copy over a newer card
      const asSaved = (): Shown => {
        if (saved.state === 'ok') return { ...base, canEdit: false, name: saved.profileName, age: ageInYears(saved.birthDate, todayInIndia(new Date())), born: saved.birthDate, card: { ...saved.card, bloodGroup: saved.card.bloodGroup as EmergencyCardInput['bloodGroup'] }, updatedAt: saved.updatedAt, status: 'offline_saved', copyFailed: false };
        return { ...base, canEdit: false, card: null, updatedAt: null, status: saved.state === 'damaged' ? 'damaged' : 'not_saved', copyFailed: false };
      };
      // the saved copy is older than the last save when the server accepted values that it does not show; a refused or unanswered save leaves it as good as before
      const newer = (): EmergencyCardInput | undefined => {
        const just = key ? emergencyDrafts.unread(key) : undefined;
        return just && !(saved.state === 'ok' && sameOnCard(asSaved().card!, just)) ? just : undefined;
      };
      // the server cannot be read: the saved copy, or those newer values, which claim no date and are not said to be saved on the phone
      const fallBack = (other: Shown): Shown => {
        const just = newer();
        return just ? { ...base, canEdit: false, name: base.name || other.name, card: just, updatedAt: null, status: 'online', copyFailed: false } : other;
      };
      if (!p.online) { if (live) setShown(fallBack(asSaved())); return; }
      // a server that cannot answer takes nothing off the screen: the card on the phone stays, said to be unchecked
      couldNotCheck = () => fallBack(saved.state === 'ok' ? { ...asSaved(), status: 'unchecked' } : failed);
      // the saved copy at once, the server answer replaces it in one step; "Loading" only while the copy may be older than the last save
      if (saved.state === 'ok' && live && !newer()) setShown({ ...asSaved(), status: 'online' });
      else if (live) setShown({ ...base, card: null, updatedAt: null, status: 'loading', copyFailed: false });
      const token = await p.token();
      // no token (it could not be refreshed): nothing is sent, so the server's 401 to it is never taken for an ended session, which signs out and wipes the copy by itself
      if (!token) { if (live) setShown(couldNotCheck()); return; }
      const r = await p.api.emergencyCard(token, profileId);
      if (!live) return;
      // refused (an ended session, a removed member): no card by this path, saved or remembered, and nothing typed by "Undo" (security review U2)
      if (!r.ok && r.code === 'refused') emergencyDrafts.forget();
      if (!r.ok) { setShown(r.code === 'refused' ? failed : r.code === 'offline' ? fallBack(asSaved()) : couldNotCheck()); return; }
      const card = r.row ? rowToCard(r.row) : null;
      couldNotCheck = () => ({ ...base, card, updatedAt: r.row?.updated_at ?? null, status: 'online', copyFailed: false });
      if (key && stepNow.current.k === 'card') emergencyDrafts.confirmed(key, card);
      let copyFailed = false;
      let replaced = false;
      // replace the whole saved set (what the server says this phone may keep), in one call
      const all = await p.api.offlineEmergencyCards(token);
      if (all.ok) {
        const cards: ServerCard[] = toServerCards(all.cards);
        replaced = !!p.store && (await p.store.sync(cards).catch(() => false));
        copyFailed = !replaced;
      }
      if (replaced) emergencyDrafts.copied(mark);
      else if (key) emergencyDrafts.saw(key, saved.state === 'ok' ? card : null, mark);
      if (live) setShown({ ...base, card, updatedAt: r.row?.updated_at ?? null, status: 'online', copyFailed });
    })().catch(() => { if (live) setShown(couldNotCheck()); });
    return () => { live = false; };
  }, [profileId, key, p.online, tick, saves]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back from a card opened from the list returns to the list; from a card opened straight from Home, or from the list, to Home
  const back = useCallback((): boolean => {
    // leaving the form keeps what was typed; only Cancel, a save and sign-out drop it
    if (step.k === 'edit') { emergencyDrafts.update(step.key, { on: false }); setStep({ k: 'card', profileId: step.profileId, entry: step.entry }); return true; }
    if (step.k === 'card' && step.entry === 'list') { setShown(null); setStep({ k: 'list', ...planRows(people, p.online) }); return true; }
    return false;
  }, [step, people, p.online]);
  const { backRef } = p;
  useEffect(() => {
    if (!backRef) return;
    backRef.current = back;
    return () => { backRef.current = null; };
  }, [back, backRef]);

  // whether a dialler can open the number on show: when none can, the card says so and prints the number (EC-2)
  const phoneUrl = shown?.card?.contact.phone ? callUrl(shown.card.contact.phone) : null;
  const { canOpen } = p;
  useEffect(() => {
    if (!phoneUrl) return;
    let live = true;
    void canOpen(phoneUrl).then((ok) => { if (live) setCanDial(ok); }, () => { if (live) setCanDial(false); });
    return () => { live = false; };
  }, [phoneUrl, canOpen]);

  // a form field, with its label and message, brought into view (measured once the message is drawn)
  const showField = ({ from, field, to }: ShowParts) => {
    const box = (node: FieldNode | ComponentRef<typeof ScrollView> | null | undefined) => new Promise<Box | undefined>((done) => {
      if (!node?.measureInWindow) { done(undefined); return; }
      node.measureInWindow((_x, y, _width, height) => done({ y, height }));
    });
    setTimeout(() => {
      void Promise.all([box(formScroll.current), box(from), box(field), box(to)]).then(([view, a, b, d]) => {
        if (view && b) formScroll.current?.scrollTo?.({ y: scrollToShow(view, formAt.current, a, b, d), animated: false });
      });
    }, 0);
  };
  // after Cancel or "Delete what I typed", while there is something to give back (section 3). The snackbar stands under the page, so it covers nothing.
  const undoable = key ? emergencyDrafts.undoable(key) : undefined;
  const forget = () => emergencyDrafts.forget();
  if (step.k === 'loading') return <View style={{ flex: 1 }} />;
  const edit = step.k === 'edit' ? emergencyDrafts.get(step.key) : undefined;
  if (step.k === 'edit' && edit) {
    const { profileId: pid, key: draftKey } = step;
    const { opened } = edit;
    const name = shown?.name || people.list.find((x) => x.id === pid)?.name || '';
    const toCard = () => setStep({ k: 'card', profileId: pid, entry: step.entry });
    const save = async (card: EmergencyCardInput) => {
      // an empty card nobody emptied is never sent: it could only replace a card with nothing
      if (!edit.draft && JSON.stringify(card) === JSON.stringify(emptyCard())) { emergencyDrafts.drop(draftKey); toCard(); return; }
      emergencyDrafts.update(draftKey, { status: 'saving', errors: undefined }, opened);
      emergencyDrafts.sent(draftKey);
      // the card the draft began from, or, once it was seen to have changed, the newer one that the draft was carried over to and that was shown
      const over = { since: edit.since, base: edit.base };
      try {
        const r = await p.token().then((token) => saveDraftCard(p.api, token, pid, card, over)).catch(() => ({ ok: false as const, code: 'failed' as const }));
        if (r.ok) {
          emergencyDrafts.done(draftKey, opened, r.card);
          // still on a form of this card whose draft the save ended: back to the card
          const now = stepNow.current;
          if (now.k === 'edit' && now.key === draftKey && !emergencyDrafts.get(draftKey)) toCard();
          return;
        }
        if (r.code === 'changed') {
          emergencyDrafts.moved(draftKey, r.newer, opened);
          formScroll.current?.scrollTo?.({ y: 0, animated: false }); // the notice is at the top of the form
          return;
        }
        emergencyDrafts.update(draftKey, { status: r.code === 'validation' ? 'idle' : r.code === 'unread' ? 'unsure' : 'failed', errors: r.code === 'validation' ? r.errors : undefined }, opened);
      } finally {
        emergencyDrafts.answered(draftKey);
      }
    };
    return (
      <View style={{ flex: 1, backgroundColor: c.surface }}>
      {/* leaves the form as the phone's own Back does: what was typed is kept */}
      {inLook ? <View style={{ paddingTop: reg.gap.top, paddingHorizontal: side }}><BackButton testID="ec-form-back" page={t('emergency.whoseTitle')} onPress={() => { back(); }} /></View> : null}
      <ScrollView ref={formScroll} style={{ flex: 1, backgroundColor: c.surface }} contentContainerStyle={{ padding: space[4], paddingTop: inLook ? space[2] : reg.gap.top, paddingHorizontal: side }} keyboardShouldPersistTaps="handled"
        onScroll={(e) => { formAt.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={16}>
        {/* whose card this is, always above its form (as EC-2's title) */}
        <Text testID="ec-title" ref={(node) => { if (node && titleNext.current) { titleNext.current = false; AccessibilityInfo?.sendAccessibilityEvent?.(node, 'focus'); } }} accessibilityRole="header" maxFontSizeMultiplier={titleCap.maxFontSizeMultiplier} style={{ color: c.onSurface, ...titleCap.style, fontWeight: inLook ? '400' : '500' }}>{name}</Text>
        <EditEmergencyCard key={`${draftKey}:${opened}`} calm={p.look === 'calm'} card={edit.from ?? null} changed={edit.newer}
          onSeeNew={() => { emergencyDrafts.update(draftKey, { on: false }); toCard(); }}
          onDiscardTyped={() => { titleNext.current = true; formScroll.current?.scrollTo?.({ y: 0, animated: false }); emergencyDrafts.discardTyped(draftKey); }} onShow={showField} canEdit editing online={p.online} status={edit.status} errors={edit.errors} draft={edit.draft} typing={edit.typing}
          onAdd={() => {}} onEdit={() => {}} onChange={(draft) => emergencyDrafts.update(draftKey, { draft }, opened)} onTyping={(typing) => emergencyDrafts.update(draftKey, { typing }, opened)}
          onSave={(card) => { void save(card); }} onCancel={() => { emergencyDrafts.cancel(draftKey); toCard(); }} />
      </ScrollView>
      {/* after "Delete what I typed": the draft and the notice come back, and the notice takes TalkBack to itself */}
      {undoable ? <TypedUndo onDismiss={forget} onUndo={() => { emergencyDrafts.undo(draftKey); formScroll.current?.scrollTo?.({ y: 0, animated: false }); }} /> : null}
      </View>
    );
  }
  if (step.k === 'list') return <WhoseCard rows={step.rows} othersOnline={step.othersOnline} look={p.look} onOpen={(id) => { setShown(null); setStep({ k: 'card', profileId: id, entry: 'list' }); }} onBack={p.onExit} />;
  // a card read before the last save is not shown, nor one with a save under way: Loading, never the old values, and so no "Edit card" on them (as on the web).
  // Offline the saved copy stays: it is the emergency card, and nothing can be edited there.
  const stale = !!shown && p.online && ((shown.saves ?? 0) !== saves || (!!key && emergencyDrafts.pending(key)));
  const s: Shown | null = stale ? { ...shown!, card: null, updatedAt: null, status: 'loading' } : shown;
  // a save that failed, or got no answer, after its form was left: the card says so, and "Edit card" still holds what was typed
  const kept = key ? emergencyDrafts.get(key) : undefined;
  const status = kept?.newer ? 'changed' : kept?.status;
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
    <EmergencyCardView
      saveProblem={status === 'changed' || status === 'failed' || status === 'unsure' ? status : undefined}
      name={s?.name ?? ''} age={s?.age ?? null} born={s?.born ?? null} look={p.look} entry={step.entry} card={s?.card ?? null} updatedAt={s?.updatedAt ?? null} status={s?.status ?? 'loading'} copyFailed={s?.copyFailed}
      canEdit={s?.canEdit ?? false} ownerName={s?.ownerName} canDial={canDial} onCall={p.onCall}
      onEdit={() => { if (!key) return; formAt.current = 0; emergencyDrafts.open(key, s?.card ?? null, s?.updatedAt ?? null); setStep({ k: 'edit', profileId: step.profileId, entry: step.entry, key }); }}
      onRetry={() => setTick((n) => n + 1)} onCopyRetry={() => setTick((n) => n + 1)} onBack={() => { if (!back()) p.onExit(); }}
    />
    {undoable ? (
      <TypedUndo onDismiss={forget} onUndo={() => {
        if (!key || step.k !== 'card') return;
        formAt.current = 0;
        titleNext.current = true;
        // checked against the card as the server last sent it, as "Edit card" would be; a save checks again
        emergencyDrafts.undo(key, s?.status === 'online' ? { card: s.card, since: s.updatedAt } : undefined);
        setStep({ k: 'edit', profileId: step.profileId, entry: step.entry, key });
      }} />
    ) : null}
    </View>
  );
}

/** "What you typed was deleted." with Undo: 8 seconds, 15 with TalkBack on. */
function TypedUndo(p: { onUndo: () => void; onDismiss: () => void }) {
  const { t } = useTranslation();
  const ms = useSnackbarMs();
  return (
    <View style={{ paddingHorizontal: space[4], paddingBottom: space[2] }}>
      <Snackbar inline testID="ec-typed-undo" undoTestID="ec-typed-undo-button" message={t('emergency.typedDeleted')} undoLabel={t('common.undo')} onUndo={p.onUndo} onDismiss={p.onDismiss} durationMs={ms} />
    </View>
  );
}

function planRows(people: { list: EntryPerson[]; own: string | null; managed: string[]; known: boolean }, online: boolean): { rows: EntryRow[]; othersOnline?: boolean } {
  const plan = planEmergencyEntry({ platform: 'android', online, ownProfileId: people.own, managedIds: people.managed, people: people.list, familyKnown: people.known });
  return plan.kind === 'list' ? { rows: plan.rows, othersOnline: plan.othersOnline } : { rows: [] };
}
