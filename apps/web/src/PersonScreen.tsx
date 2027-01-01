import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';
import { PersonWayRows } from './look/PersonWays.tsx';
import { indiaDate, indiaDateTime } from './indiaDate.ts';

export interface PersonScreenProps {
  /** Shown at once from the list while the rest loads. `hasLogin` is true for a person with their own sign-in. */
  person: { id: string; name: string; age: number; relationship?: string; hasLogin: boolean; waiting?: boolean };
  /** The person may withdraw consent (owner, a caregiver, or who recorded it). The screen also requires a managed person who is not waiting. */
  canWithdraw: boolean;
  /** The person may undo (the owner or the creator); the screen also requires that the server's undo date has not passed. */
  canUndo: boolean;
  /** The server's dates once consent was withdrawn, else null. */
  withdrawal: { undoUntil: string; deleteBy: string } | null;
  /** The current time (ISO), compared with the server's undo date; nothing is calculated from it. */
  now: string;
  online?: boolean;
  status?: 'ready' | 'loading' | 'error' | 'no_permission';
  onBack: () => void;
  onWithdraw: () => void;
  onUndo: () => void;
  onRetry: () => void;
  /** On a phone in the Standard look (STORY-133): the ways to this person's results, reports and emergency card. */
  onShow?: ((what: 'home' | 'reports' | 'emergency') => void) | undefined;
}

/** FS-5 Person page, the minimal slice 4 build (STORY-101): the name, age, relationship and sign-in chip, the waiting banner, and either the Withdraw consent row or the withdrawn banner with Undo. */
export function PersonScreen(p: PersonScreenProps) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const status = p.status ?? 'ready';
  const x = p.person;
  const rel = x.relationship ? { parent: t('family.add.rel.parent'), spouse_or_partner: t('family.add.rel.spouse_or_partner'), child: t('family.add.rel.child'), sibling: t('family.add.rel.sibling'), grandparent: t('family.add.rel.grandparent'), other: t('family.add.rel.other') }[x.relationship] : undefined;
  const back = <button type="button" className="btn btn-text btn-back" data-testid="person-back" onClick={p.onBack}>{t('common.back')}</button>;
  if (status === 'no_permission') return <main className="page">{back}<PageTitle testId="person-title">{t('family.person.noPermission')}</PageTitle></main>;
  const w = status === 'ready' ? p.withdrawal : null;
  const late = w ? Date.parse(p.now) >= Date.parse(w.undoUntil) : false;
  const showUndo = w !== null && !late && p.canUndo;
  const showWithdraw = status === 'ready' && w === null && p.canWithdraw && !x.hasLogin && !x.waiting;
  const reasonId = 'person-offline-reason-text';
  const offline = !online && (showUndo || showWithdraw);
  return (
    <main className="page">
      {back}
      <PageTitle testId="person-title" docTitle={t('family.list.title')}>{x.name}</PageTitle>
      {status === 'loading' ? <p role="status">{t('common.loading')}</p> : null}
      {status === 'error' ? <div role="alert"><p className="banner banner-error">{t('common.loadFailed')}</p><button type="button" className="btn btn-primary" data-testid="person-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button></div> : null}
      {status === 'ready' ? (
        <>
          <p data-testid="person-age">{t('family.list.age', { age: x.age })}</p>
          {rel ? <p data-testid="person-relationship">{t('family.person.relationship', { value: rel })}</p> : null}
          <p><span className="chip" data-testid="person-chip">{x.hasLogin ? t('family.list.signIn') : t('family.list.noPhone')}</span></p>
          {x.waiting ? <p className="banner" data-testid="person-waiting">{t('family.list.waiting')}</p> : null}
          {p.onShow && !x.waiting && !w ? <ul className="look-lines"><PersonWayRows onShow={p.onShow} /></ul> : null}
          {w ? <p className="banner banner-error" data-testid="person-withdrawn-banner">{late ? t('family.withdraw.bannerLate', { date: indiaDate(w.deleteBy) }) : t('family.withdraw.banner', { date: indiaDateTime(w.undoUntil, t) })}</p> : null}
          {showUndo ? <button type="button" className="btn btn-outlined" data-testid="person-undo" aria-disabled={!online} aria-describedby={offline ? reasonId : undefined} onClick={() => { if (online) p.onUndo(); }}>{t('family.withdraw.undo')}</button> : null}
          {showWithdraw ? <button type="button" className="btn btn-outlined btn-danger" data-testid="person-withdraw" aria-disabled={!online} aria-describedby={offline ? reasonId : undefined} onClick={() => { if (online) p.onWithdraw(); }}>{t('family.withdraw.row')}</button> : null}
          {offline ? <p id={reasonId} className="note" data-testid="person-offline-reason">{t('family.needsConnection')}</p> : null}
        </>
      ) : null}
    </main>
  );
}
