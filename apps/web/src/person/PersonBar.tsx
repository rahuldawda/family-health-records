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
export function PersonBar({ choice, tab, online = true, everyone = false }: { choice: PersonChoiceController; tab: PersonTab; online?: boolean; everyone?: boolean }) {
  const st = usePersonChoice(choice);
  const [open, setOpen] = useState(false);
  if (st.status !== 'ready') return null;
  const r = choice.resolve(tab);
  const name = st.people.find((x) => x.id === r.personId);
  const gone = st.goneNotice ? <WhoseGone onDismiss={() => choice.dismissGone()} /> : null;
  if (!showPersonButton(st.people) || (!name && !r.everyone)) return gone;
  const showEveryone = everyone && tab === 'reports' && choosablePeople(st.people).length >= 2;
  return (
    <div className="whose-bar">
      <WhoseButton name={name?.name ?? ''} isYou={name?.isYou} everyone={r.everyone} expanded={open} onOpen={() => { setOpen(true); void choice.refreshPeople(); }} />
      {st.notSaved ? <WhoseNotSaved /> : null}
      {gone}
      {open ? (
        <PersonSheet
          people={st.people} selectedId={r.personId} everyone={r.everyone} showEveryone={showEveryone} offline={!online}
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
