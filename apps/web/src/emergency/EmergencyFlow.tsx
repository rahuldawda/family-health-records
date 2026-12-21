import { useEffect, useState } from 'react';
import { accountIdFromToken, ageInYears, planEmergencyEntry, rowToCard, todayInIndia, type EmergencyCardInput, type EntryPerson, type EntryRow, type FamilyApi } from '@fhr/core';
import { navigate } from '../router.ts';
import { EmergencyCardView } from './EmergencyCardView.tsx';
import { WhoseCard } from './WhoseCard.tsx';

type Step = { k: 'loading' } | { k: 'list'; rows: EntryRow[] } | { k: 'card'; profileId: string; entry: 'direct' | 'list' };
interface Shown { card: EmergencyCardInput | null; updatedAt: string | null; status: 'online' | 'loading' | 'failed' }

/** EC-1 and EC-2 on the web (STORY-051 AC1, AC5). The card is read from the server every time and held in memory only: nothing is written to the browser (security R8). All decisions are core's: `planEmergencyEntry`. */
export function EmergencyFlow(p: { api: FamilyApi; token: () => Promise<string | null>; online: boolean; look: 'standard' | 'calm'; personId: string | null }) {
  const [people, setPeople] = useState<{ list: EntryPerson[]; own: string | null; editable: Set<string> } | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState<{ id: string; v: Shown } | null>(null);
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
      const editable = new Set<string>([...r.profiles.filter((x) => x.managed_by === me).map((x) => x.id), ...(own ? [own] : [])]);
      setFailed(false);
      setPeople({ list: r.profiles.map((x) => ({ id: x.id, name: x.full_name, age: x.date_of_birth ? ageInYears(x.date_of_birth, today) : null })), own, editable });
    })().catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [p.online, p.api, p.token, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // what was opened while online stays on screen when the connection drops under it; a NEW visit offline (this flow mounted offline) has nothing to show
  const [startedOnline] = useState(p.online);
  let step: Step = { k: 'loading' };
  if (people) {
    const plan = planEmergencyEntry({ platform: 'web', online: p.online || people !== null, ownProfileId: people.own, managedIds: [], people: people.list });
    if (p.personId) step = { k: 'card', profileId: p.personId, entry: 'list' };
    else if (plan.kind === 'direct') step = { k: 'card', profileId: plan.profileId, entry: 'direct' };
    else if (plan.kind === 'list') step = { k: 'list', rows: plan.rows };
  }
  const profileId = step.k === 'card' ? step.profileId : null;

  useEffect(() => {
    if (!profileId || !p.online) return;
    let live = true;
    void (async () => {
      const token = await p.token();
      const r = token ? await p.api.emergencyCard(token, profileId) : ({ ok: false } as const);
      if (!live) return;
      setShown({ id: profileId, v: r.ok ? { card: r.row ? rowToCard(r.row) : null, updatedAt: r.row?.updated_at ?? null, status: 'online' } : { card: null, updatedAt: null, status: 'failed' } });
    })().catch(() => { if (live) setShown({ id: profileId, v: { card: null, updatedAt: null, status: 'failed' } }); });
    return () => { live = false; };
  }, [profileId, p.online, p.api, p.token, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const home = () => navigate('/');
  // a card already on screen stays while it is in memory (the connection may drop under it); a NEW visit offline has nothing to show
  const held = startedOnline;
  if (!p.online && !held) return <EmergencyCardView name="" age={null} look={p.look} entry="list" card={null} updatedAt={null} status="offline" canEdit={false} onBack={home} />;
  if (failed) return <EmergencyCardView name="" age={null} look={p.look} entry="list" card={null} updatedAt={null} status="failed" canEdit={false} onRetry={() => { setFailed(false); setTick((n) => n + 1); }} onBack={home} />;
  if (step.k === 'loading') return <EmergencyCardView name="" age={null} look={p.look} entry="list" card={null} updatedAt={null} status={p.online ? 'loading' : 'failed'} canEdit={false} onBack={home} />;
  if (step.k === 'list') return <WhoseCard rows={step.rows} look={p.look} onOpen={(id) => navigate(`/emergency/${encodeURIComponent(id)}`)} />;
  const person = people?.list.find((x) => x.id === step.profileId);
  const v = shown && shown.id === step.profileId ? shown.v : { card: null, updatedAt: null, status: p.online ? ('loading' as const) : ('failed' as const) };
  return (
    <EmergencyCardView name={person?.name ?? ''} age={person?.age ?? null} look={p.look} entry={step.entry} card={v.card} updatedAt={v.updatedAt} status={v.status} canEdit={people?.editable.has(step.profileId) ?? false}
      onRetry={() => setTick((n) => n + 1)} onBack={() => (step.entry === 'list' ? navigate('/emergency') : home())} />
  );
}
