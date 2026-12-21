import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { choosablePeople, type PersonChoiceController } from '@fhr/core';
import { WhoseSheet } from './WhoseSheet.tsx';
import { usePersonChoice } from './usePersonChoice.ts';

export type PersonTab = 'home' | 'reports' | 'trends';
/** How long the "person gone" message stays (a screen reader gets longer on Android; the browser cannot tell). */
const GONE_MS = 8_000;

/** The "person gone" message: one nameless string, announced, dismissible with a labelled text button, hidden by itself. */
export function GoneMessage({ onDismiss, ms = GONE_MS }: { onDismiss: () => void; ms?: number }) {
  const { t } = useTranslation();
  const [paused, setPaused] = useState(false);
  const done = useRef(onDismiss);
  useEffect(() => { done.current = onDismiss; });
  useEffect(() => {
    if (paused) return;
    const id = setTimeout(() => done.current(), ms);
    return () => clearTimeout(id);
  }, [paused, ms]);
  return (
    <div className="whose-gone" role="status" data-testid="whose-gone" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <span>{t('person.gone')}</span>
      <button type="button" className="btn btn-text whose-gone-dismiss" data-testid="whose-gone-dismiss" onClick={onDismiss}>{t('common.dismiss')}</button>
    </div>
  );
}

/**
 * The person button of Home, Reports and Trends (S5-B4) with its sheet, "not saved" line and "person gone" message. Nothing is drawn until the people and the stored choice
 * have loaded and at least two people can be chosen (no placeholder, no flash of the wrong name). Reports offers "Everyone" when `everyone` is set (S5-B9 mounts it).
 */
export function PersonBar({ choice, tab, online = true, everyone = false }: { choice: PersonChoiceController; tab: PersonTab; online?: boolean; everyone?: boolean }) {
  const { t } = useTranslation();
  const st = usePersonChoice(choice);
  const [open, setOpen] = useState(false);
  if (st.status !== 'ready') return null;
  const r = choice.resolve(tab);
  const name = st.people.find((x) => x.id === r.personId);
  const gone = st.goneNotice ? <GoneMessage onDismiss={() => choice.dismissGone()} /> : null;
  if (!r.showButton || (!name && !r.everyone)) return gone;
  const people = [...st.people.filter((x) => x.isYou), ...st.people.filter((x) => !x.isYou)];
  const label = r.everyone ? t('person.showingEveryone') : name?.isYou ? t('person.showingYou', { name: name.name }) : t('person.showing', { name: name?.name ?? '' });
  const showEveryone = everyone && tab === 'reports' && choosablePeople(st.people).length >= 2;
  return (
    <div className="whose-bar">
      <button type="button" className="btn btn-outlined whose-button" data-testid="whose-button" aria-haspopup="dialog" aria-expanded={open} onClick={() => { setOpen(true); void choice.refreshPeople(); }}>{label}</button>
      {st.notSaved ? <p className="note" role="status" data-testid="whose-not-saved">{t('person.notSaved')}</p> : null}
      {gone}
      {open ? (
        <WhoseSheet
          people={people} selectedId={r.personId} everyone={r.everyone} showEveryone={showEveryone} online={online}
          status={st.people.length > 0 ? 'ready' : st.refresh === 'failed' ? 'error' : 'loading'}
          onPick={(id) => { setOpen(false); void choice.pick(id); }} onPickEveryone={() => { setOpen(false); void choice.pickEveryone(); }}
          onClose={() => setOpen(false)} onRetry={() => void choice.refreshPeople()}
        />
      ) : null}
    </div>
  );
}

/** What a tab shows in place of its person content when the people or the stored choice could not load (offline, or a load error). One retry for both. */
export function PersonLoadState({ choice, online }: { choice: PersonChoiceController; online: boolean }) {
  const { t } = useTranslation();
  const st = usePersonChoice(choice);
  if (st.status !== 'error') return null;
  return (
    <div className="whose-load" role={online ? 'alert' : 'status'} data-testid="whose-load-state">
      {online ? (
        <p>{t('common.loadFailed')}</p>
      ) : (
        <>
          <p className="whose-offline-title"><span className="whose-cloud" aria-hidden="true" /> <strong>{t('family.needsConnection')}</strong></p>
          <p>{t('person.offlineHelp')}</p>
        </>
      )}
      <button type="button" className="btn btn-primary" data-testid="whose-load-retry" onClick={() => void choice.load()}>{t('common.tryAgain')}</button>
    </div>
  );
}
