import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { accountIdFromToken, callUrl, canEditCard, createPlace, staleOfflineIds, whoToAsk, ageInYears, planEmergencyEntry, rowToCard, saveCardReadBack, todayInIndia, type EmergencyCardErrors, type EmergencyCardInput, type EntryPerson, type EntryRow, type FamilyApi } from '@fhr/core';
import type { EmergencyStore, ServerCard } from '../offline/emergency-store.ts';
import { space, type } from '@fhr/ui';
import { useColors } from '../kit.tsx';
import { useTitleCap } from '../title-cap.ts';
import { EmergencyCardView, type CardStatus } from './EmergencyCardView.tsx';
import { toServerCards } from '../offline/foreground-sync.ts';
import { EditEmergencyCard } from './EditEmergencyCard.tsx';
import { WhoseCard } from './WhoseCard.tsx';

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
type Step = { k: 'loading' } | { k: 'list'; rows: EntryRow[]; othersOnline?: boolean } | { k: 'card'; profileId: string; entry: 'direct' | 'list' } | { k: 'edit'; profileId: string; entry: 'direct' | 'list' };
interface Shown { name: string; age: number | null; card: EmergencyCardInput | null; updatedAt: string | null; status: CardStatus; copyFailed: boolean; canEdit: boolean; ownerName?: string }

/** EC-1 and EC-2 on Android (STORY-051): the Home button opens the list ("Whose card?"), or the card at once when only one can be opened. Online the card is read from the server and the offline copy is replaced in one
 *  call afterwards; offline it is read from the saved copy. All the decisions (which cards, which entry) are core's: `planEmergencyEntry`. */
export function EmergencyFlow(p: Props) {
  const [step, setStep] = useState<Step>({ k: 'loading' });
  const [shown, setShown] = useState<Shown | null>(null);
  const [people, setPeople] = useState<{ list: EntryPerson[]; own: string | null; managed: string[]; editable: Set<string>; asks: Map<string, string | null>; known: boolean }>({ list: [], own: null, managed: [], editable: new Set(), asks: new Map(), known: true });
  const [tick, setTick] = useState(0);
  const [canDial, setCanDial] = useState(true);
  const [edit, setEdit] = useState<{ opened?: EmergencyCardInput | null; draft?: EmergencyCardInput; status: 'idle' | 'saving' | 'failed' | 'unsure'; errors?: EmergencyCardErrors }>({ status: 'idle' });
  // the edit form is a place: a save's answer goes only to the form it was sent from
  const [form] = useState(createPlace);
  const stepNow = useRef(step);
  useEffect(() => { stepNow.current = step; });
  const c = useColors();
  const titleCap = useTitleCap(type.headline.size, type.headline.lineHeight);

  // who can be listed: the family as the server shows it, or, offline, the people whose cards are saved on this phone
  useEffect(() => {
    let live = true;
    void (async () => {
      const today = todayInIndia(new Date());
      let list: EntryPerson[] = []; let own: string | null = null; let managed: string[] = []; const editable = new Set<string>(); const asks = new Map<string, string | null>();
      if (p.online) {
        const token = await p.token(); const me = accountIdFromToken(token);
        const r = token ? await p.api.loadFamilyRows(token).catch(() => null) : null;
        if (r && r.ok && me) {
          list = r.profiles.map((x) => ({ id: x.id, name: x.full_name, age: x.date_of_birth ? ageInYears(x.date_of_birth, today) : null }));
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
          if (s.state === 'ok') list.push({ id, name: s.profileName, age: ageInYears(s.birthDate, today) });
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
  useEffect(() => {
    if (!profileId) return;
    let live = true;
    const person = people.list.find((x) => x.id === profileId);
    const base = { name: person?.name ?? '', age: person?.age ?? null, canEdit: people.editable.has(profileId), ownerName: people.asks.get(profileId) ?? undefined };
    void (async () => {
      const saved = (await p.store?.read(profileId)) ?? { state: 'none' as const };
      const asSaved = (): Shown => {
        if (saved.state === 'ok') return { ...base, name: saved.profileName, age: ageInYears(saved.birthDate, todayInIndia(new Date())), card: { ...saved.card, bloodGroup: saved.card.bloodGroup as EmergencyCardInput['bloodGroup'] }, updatedAt: saved.updatedAt, status: 'offline_saved', copyFailed: false };
        return { ...base, card: null, updatedAt: null, status: saved.state === 'damaged' ? 'damaged' : 'not_saved', copyFailed: false };
      };
      if (!p.online) { if (live) setShown(asSaved()); return; }
      if (saved.state === 'ok' && live) setShown({ ...asSaved(), status: 'online' }); // the saved copy at once; the server answer replaces it in one step
      else if (live) setShown({ ...base, card: null, updatedAt: null, status: 'loading', copyFailed: false });
      const token = await p.token();
      const r = await p.api.emergencyCard(token, profileId);
      if (!live) return;
      if (!r.ok) { setShown(r.code === 'offline' ? asSaved() : { ...base, card: null, updatedAt: null, status: 'failed', copyFailed: false }); return; }
      const card = r.row ? rowToCard(r.row) : null;
      let copyFailed = false;
      // replace the whole saved set (what the server says this phone may keep), in one call
      const all = await p.api.offlineEmergencyCards(token);
      if (all.ok) {
        const cards: ServerCard[] = toServerCards(all.cards);
        copyFailed = !p.store || !(await p.store.sync(cards).catch(() => false));
      }
      if (live) setShown({ ...base, card, updatedAt: r.row?.updated_at ?? null, status: 'online', copyFailed });
    })().catch(() => { if (live) setShown({ ...base, card: null, updatedAt: null, status: 'failed', copyFailed: false }); });
    return () => { live = false; };
  }, [profileId, p.online, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back from a card opened from the list returns to the list; from a card opened straight from Home, or from the list, to Home
  const back = useCallback((): boolean => {
    if (step.k === 'edit') { form.leave(); setEdit({ status: 'idle' }); setStep({ k: 'card', profileId: step.profileId, entry: step.entry }); return true; }
    if (step.k === 'card' && step.entry === 'list') { setShown(null); setStep({ k: 'list', ...planRows(people, p.online) }); return true; }
    return false;
  }, [step, people, p.online, form]);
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

  if (step.k === 'loading') return <View style={{ flex: 1 }} />;
  if (step.k === 'edit') {
    const pid = step.profileId;
    const name = shown?.name || people.list.find((x) => x.id === pid)?.name || '';
    const save = async (card: EmergencyCardInput) => {
      const stillHere = form.ask();
      setEdit((e) => ({ ...e, status: 'saving', errors: undefined }));
      const r = await saveCardReadBack(p.api.emergencyCardPort(await p.token()), pid, card);
      if (!stillHere()) {
        // saved, and the person is looking at that card again: read it once more, so the old one does not stay
        if (r.ok && stepNow.current.k === 'card' && stepNow.current.profileId === pid) setTick((n) => n + 1);
        return;
      }
      if (r.ok) { setEdit({ status: 'idle' }); setShown(null); setStep({ k: 'card', profileId: pid, entry: step.entry }); setTick((n) => n + 1); return; }
      setEdit((e) => ({ ...e, status: r.code === 'validation' ? 'idle' : r.code === 'unread' ? 'unsure' : 'failed', errors: r.code === 'validation' ? r.errors : undefined }));
    };
    return (
      <ScrollView style={{ flex: 1, backgroundColor: c.surface }} contentContainerStyle={{ padding: space[4], paddingTop: space[6] }} keyboardShouldPersistTaps="handled">
        {/* whose card this is, always above its form (as EC-2's title) */}
        <Text testID="ec-title" accessibilityRole="header" maxFontSizeMultiplier={titleCap.maxFontSizeMultiplier} style={{ color: c.onSurface, ...titleCap.style, fontWeight: '500' }}>{name}</Text>
        <EditEmergencyCard key={pid} card={shown?.card ?? edit.opened ?? null} canEdit editing online={p.online} status={edit.status} errors={edit.errors} draft={edit.draft}
          onAdd={() => {}} onEdit={() => {}} onChange={(draft) => setEdit((e) => ({ ...e, draft }))} onSave={(card) => { void save(card); }} onCancel={() => { back(); }} />
      </ScrollView>
    );
  }
  if (step.k === 'list') return <WhoseCard rows={step.rows} othersOnline={step.othersOnline} look={p.look} onOpen={(id) => { setShown(null); setStep({ k: 'card', profileId: id, entry: 'list' }); }} onBack={p.onExit} />;
  const s = shown;
  return (
    <EmergencyCardView
      name={s?.name ?? ''} age={s?.age ?? null} look={p.look} entry={step.entry} card={s?.card ?? null} updatedAt={s?.updatedAt ?? null} status={s?.status ?? 'loading'} copyFailed={s?.copyFailed}
      canEdit={s?.canEdit ?? false} ownerName={s?.ownerName} canDial={canDial} onCall={p.onCall} onEdit={() => { form.leave(); setEdit({ status: 'idle', opened: s?.card }); setStep({ k: 'edit', profileId: step.profileId, entry: step.entry }); }} onRetry={() => setTick((n) => n + 1)} onCopyRetry={() => setTick((n) => n + 1)} onBack={() => { if (!back()) p.onExit(); }}
    />
  );
}

function planRows(people: { list: EntryPerson[]; own: string | null; managed: string[]; known: boolean }, online: boolean): { rows: EntryRow[]; othersOnline?: boolean } {
  const plan = planEmergencyEntry({ platform: 'android', online, ownProfileId: people.own, managedIds: people.managed, people: people.list, familyKnown: people.known });
  return plan.kind === 'list' ? { rows: plan.rows, othersOnline: plan.othersOnline } : { rows: [] };
}
