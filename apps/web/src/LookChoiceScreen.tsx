import { useTranslation } from 'react-i18next';
import type { UiMode } from '@fhr/core';
import { AppearanceGroups } from './AppearanceChoice.tsx';
import { PageTitle } from './Heading.tsx';
import { useMissing } from './missing.tsx';

export interface LookChoiceScreenProps {
  /** "setup": the step after About you, Standard scale, no way out. "settings": the same choice from Settings, with the current look selected. */
  variant: 'setup' | 'settings';
  selected: UiMode | null;
  /** Kept for the protected STORY-072 test that passes it; the screens never set it. */
  saving?: boolean;
  onSelect: (mode: UiMode) => void;
  onSubmit: () => void;
  /** Settings variant only: leave without changing. */
  onBack?: () => void;
}

/** CM-1 How would you like the app to look? (STORY-072). Two radio cards in one fieldset, each in the sizes of its own look; nothing is chosen until the person chooses; the choice only ever changes their own look. */
export function LookChoiceScreen(p: LookChoiceScreenProps) {
  const { t } = useTranslation();
  const setup = p.variant === 'setup';
  const disabled = p.saving ?? false;
  const firstLook = '[data-testid="look-choice-calm"]';
  const missing = useMissing(p.selected === null ? { field: firstLook, words: t('calm.look.reason') } : null, 'look-reason');
  // From Settings the screen is named like its row, and holds Colours and Mode too (STORY-102); the setup step asks its question and has neither.
  const title = setup ? t('calm.look.title') : t('calm.look.row');
  const card = (mode: UiMode, name: string, hint: string | null, selected: string) => (
    <label className={`look-card look-card-${mode}${p.selected === mode ? ' look-card-on' : ''}`}>
      <input type="radio" name="look" value={mode} data-testid={`look-choice-${mode}`} checked={p.selected === mode} onChange={() => p.onSelect(mode)} />
      <span className={`look-picture look-picture-${mode}`} data-testid={`look-picture-${mode}`} aria-hidden="true">{mode === 'calm' ? <span className="look-pic-button" /> : null}<span className="look-pic-bar">{(mode === 'calm' ? [0, 1, 2] : [0, 1, 2, 3]).map((i) => <span key={i} />)}</span></span>
      <span className="look-text">
        <strong className="look-name">{name}</strong>
        {hint ? <span className="look-hint">{hint}</span> : null}
        {p.selected === mode ? <span className="look-selected"><span aria-hidden="true">{t('common.iconTick')}</span> <span aria-hidden="true" data-testid={`look-selected-${mode}`}>{selected}</span></span> : null}
      </span>
    </label>
  );
  return (
    <main className="page" data-testid="look-screen" data-ui-scale={setup ? 'standard' : undefined}>
      {!setup && p.onBack ? <button type="button" className="btn btn-text btn-back" data-testid="look-back" onClick={p.onBack}>{t('common.back')}</button> : null}
      <PageTitle testId="look-title">{title}</PageTitle>
      <fieldset className="look-set">
        <legend className={setup ? 'visually-hidden' : 'appearance-legend'}>{setup ? title : t('appearance.look.heading')}</legend>
        <div className="look-cards">
          {card('calm', t('calm.look.calm.name'), t('calm.look.calm.hint'), t('calm.look.selected'))}
          {card('standard', t('calm.look.standard.name'), null, t('calm.look.selected'))}
        </div>
      </fieldset>
      {missing.at(firstLook)}
      {setup ? <p className="note" data-testid="look-note">{t('calm.look.note')}</p> : <AppearanceGroups />}
      <button
        type="button" className="btn btn-primary" data-testid="look-submit" aria-disabled={disabled}
        onClick={() => { if (!disabled && !missing.ask()) p.onSubmit(); }}
      >
        {p.saving ? t('family.saving') : setup ? t('common.continue') : t('calm.look.save')}
      </button>
    </main>
  );
}
