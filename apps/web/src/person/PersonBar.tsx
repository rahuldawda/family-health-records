import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { choosablePeople, showPersonButton, type PersonChoiceController } from '@fhr/core';
import { PersonSheet, WhoseButton, WhoseGone, WhoseNotSaved } from './PersonSheet.tsx';
import { usePersonChoice } from './usePersonChoice.ts';

export type PersonTab = 'home' | 'reports' | 'trends';

/**
 * The person button of Home, Reports and Trends (S5-B4) with its sheet, "not saved" line and "person gone" message. Nothing is drawn until the people and the stored choice
 * have loaded and at least two people can be chosen (no placeholder, no flash of the wrong name). Reports offers "Everyone" when `everyone` is set (S5-B9 mounts it).
 */
export function PersonBar({ choice, tab, online = true, everyone = false, part = 'both' }: { choice: PersonChoiceController; tab: PersonTab; online?: boolean; everyone?: boolean; /** Calm keeps only the button in the fixed top bar; the "not saved" line and the "gone" message go at the top of the content. */ part?: 'button' | 'notices' | 'both' }) {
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
  if (!ready) return part === 'button' ? null : notices;
  const r = choice.resolve(tab);
  const name = st.people.find((x) => x.id === r.personId);
  if (part === 'notices') return notices;
  const hasButton = showPersonButton(st.people) && (name || r.everyone);
  const showEveryone = everyone && tab === 'reports' && choosablePeople(st.people).length >= 2;
  const button = hasButton ? (
    <>
      <WhoseButton name={name?.name ?? ''} isYou={name?.isYou} everyone={r.everyone} expanded={open} onOpen={() => { setOpen(true); void choice.refreshPeople(); }} />
      {open ? (
        <PersonSheet
          people={st.people} selectedId={r.personId} everyone={r.everyone} showEveryone={showEveryone} offline={!online}
          status={st.people.length > 0 ? 'ready' : st.refresh === 'failed' ? 'error' : 'loading'}
          onPick={(id) => { setOpen(false); void choice.pick(id); }} onPickEveryone={() => { setOpen(false); void choice.pickEveryone(); }}
          onClose={() => setOpen(false)} onRetry={() => void choice.refreshPeople()}
        />
      ) : null}
    </>
  ) : null;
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
