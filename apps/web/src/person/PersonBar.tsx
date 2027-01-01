import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { choosablePeople, showPersonButton, type PersonChoiceController } from '@fhr/core';
import { PersonSheet, WhoseButton, WhoseGone, WhoseNotSaved } from './PersonSheet.tsx';
import { usePersonChoice } from './usePersonChoice.ts';

export type PersonTab = 'home' | 'reports' | 'trends';

/**
 * The person button of Home, Reports and Trends (S5-B4) with its sheet, "not saved" line and "person gone" message. The button is drawn only once the people and the stored
 * choice have loaded and at least two people can be chosen (no flash of the wrong name). Until then, and when there is only one person, its room stays empty, so nothing under
 * it moves while someone is pressing it. Reports offers "Everyone" when `everyone` is set (S5-B9 mounts it).
 */
export function PersonBar({ choice, tab, online = true, everyone = false, part = 'both', place, onAccount }: { /** On a phone's Home (STORY-133): Settings and Activity stand under the people, so the name can be pressed also where there is one person. */ onAccount?: ((to: 'settings' | 'activity') => void) | undefined; /** The name alone, as the page's title or beside one (STORY-133). */ place?: 'page' | 'beside'; choice: PersonChoiceController; tab: PersonTab; online?: boolean; everyone?: boolean; /** Calm keeps only the button in the fixed top bar; the "not saved" line and the "gone" message go at the top of the content. */ part?: 'button' | 'notices' | 'both' }) {
  const st = usePersonChoice(choice);
  const [open, setOpen] = useState(false);
  // The live region is mounted before the people have loaded and stays mounted, so the message is inserted into an existing region and announced.
  const ready = st.status === 'ready';
  const notices = (
    <div className="whose-notices" role="status" aria-live="polite">
      {ready && (st.notSaved || st.unsure) ? <WhoseNotSaved unsure={st.unsure} live={tab !== 'trends'} /> : null}
      {ready && st.goneNotice ? <WhoseGone onDismiss={() => choice.dismissGone()} live={tab !== 'trends'} /> : null}
    </div>
  );
  if (part === 'notices') return notices;
  const r = ready ? choice.resolve(tab) : null;
  const name = r ? st.people.find((x) => x.id === r.personId) : undefined;
  const hasButton = r !== null && (showPersonButton(st.people) || !!onAccount) && (name || r.everyone);
  const showEveryone = everyone && tab === 'reports' && choosablePeople(st.people).length >= 2;
  // where the name is the page's title the sheet is not put inside the heading
  const sheet = (r: NonNullable<ReturnType<typeof choice.resolve>>) => (
      <PersonSheet
        people={st.people} selectedId={r.personId} everyone={r.everyone} showEveryone={showEveryone} offline={!online}
        status={st.people.length > 0 ? 'ready' : st.refresh === 'failed' ? 'error' : 'loading'}
        onPick={(id) => { setOpen(false); void choice.pick(id); }} onPickEveryone={() => { setOpen(false); void choice.pickEveryone(); }}
        onAccount={onAccount} onClose={() => setOpen(false)} onRetry={() => void choice.refreshPeople()}
      />
  );
  const button = hasButton ? (
    <>
      <WhoseButton name={name?.name ?? ''} isYou={name?.isYou} everyone={r.everyone} place={place} expanded={open} onOpen={() => { setOpen(true); void choice.refreshPeople(); }} />
      {open ? (place === 'page' ? createPortal(sheet(r), document.body) : sheet(r)) : null}
    </>
  ) : place ? (name ? <span className={place === 'page' ? 'look-title' : 'look-top__note'} data-testid="whose-only">{name.name}</span> : <span className={place === 'page' ? 'look-title look-title--space' : 'look-button look-space'} data-testid="whose-space" aria-hidden="true" />)
    : <span className="btn btn-outlined whose-button whose-space" data-testid="whose-space" aria-hidden="true" />;
  return part === 'button' ? button : <div className="whose-bar">{button}{notices}</div>;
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
