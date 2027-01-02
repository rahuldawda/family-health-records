import { useTranslation } from 'react-i18next';
import { BackButton, Banner, Body, Button, Chip, Screen, Title, useScale } from './kit.tsx';
import { indiaDate, indiaDateTime } from './indiaDate.ts';
import { LoadState } from './LoadState.tsx';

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
}

/** FS-5 Person page, the minimal slice 4 build (STORY-101, Android): the name, age, relationship and sign-in chip, the waiting banner, and either the Withdraw consent button or the withdrawn banner with Undo. */
export function PersonScreen(p: PersonScreenProps) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const status = p.status ?? 'ready';
  const x = p.person;
  const rel = x.relationship ? { parent: t('family.add.rel.parent'), spouse_or_partner: t('family.add.rel.spouse_or_partner'), child: t('family.add.rel.child'), sibling: t('family.add.rel.sibling'), grandparent: t('family.add.rel.grandparent'), /* "Other, age 74" says nothing about the person */ other: undefined }[x.relationship] : undefined;
  const { look } = useScale();
  const header = <BackButton testID="person-back" onPress={p.onBack} page={t('family.list.title')} />;
  if (status === 'no_permission') return <Screen header={header}><Title testID="person-title">{t('family.person.noPermission')}</Title></Screen>;
  const w = status === 'ready' ? p.withdrawal : null;
  const late = w ? Date.parse(p.now) >= Date.parse(w.undoUntil) : false;
  const showUndo = w !== null && !late && p.canUndo;
  const showWithdraw = status === 'ready' && w === null && p.canWithdraw && !x.hasLogin && !x.waiting;
  const offline = !online && (showUndo || showWithdraw);
  return (
    <Screen header={header}>
      <Title testID="person-title">{x.name}</Title>
      {status === 'loading' ? <Body muted live>{t('common.loading')}</Body> : null}
      {status === 'error' ? (
        <LoadState retryTestID="person-retry" onRetry={p.onRetry}>
          <Banner error>{t('common.loadFailed')}</Banner>
          <Button kind="primary" testID="person-retry" label={t('common.tryAgain')} onPress={p.onRetry} />
        </LoadState>
      ) : null}
      {status === 'ready' ? (
        <>
          <Body testID="person-age" muted={look} tight={look}>{rel ? t('family.person.relationship', { value: rel, age: x.age }) : t('family.list.age', { age: x.age })}</Body>
          {x.hasLogin ? null : look ? <Body testID="person-chip" muted>{t('family.list.noPhone')}</Body> : <Chip testID="person-chip">{t('family.list.noPhone')}</Chip>}
          {x.waiting ? <Banner testID="person-waiting">{t('family.list.waiting')}</Banner> : null}
          {w ? <Banner testID="person-withdrawn-banner" error>{late ? t('family.withdraw.bannerLate', { date: indiaDate(w.deleteBy) }) : t('family.withdraw.banner', { date: indiaDateTime(w.undoUntil, t) })}</Banner> : null}
          {showUndo ? <Button kind="outlined" testID="person-undo" label={t('family.withdraw.undo')} disabled={!online} onPress={p.onUndo} /> : null}
          {showWithdraw ? <Button kind="outlined" danger testID="person-withdraw" label={t('family.withdraw.row')} disabled={!online} onPress={p.onWithdraw} /> : null}
          {offline ? <Body testID="person-offline-reason" muted live>{t('family.needsConnection')}</Body> : null}
        </>
      ) : null}
    </Screen>
  );
}
