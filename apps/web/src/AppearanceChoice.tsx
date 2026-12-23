// STORY-102 (web): the Colours and Mode groups of "How the app looks" (docs/design/web/appearance.md sections 2 and 3). A choice applies at once;
// there is no Save for them. Native radios, so the arrow keys move within a group and Tab moves between the groups.
import { useTranslation } from 'react-i18next';
import type { ColourMode, PaletteChoice } from '@fhr/core';
import { chooseAppearance, useAppearance } from './appearance.ts';

/** A drawn sample of one palette in the mode now in effect: no words, no data, coloured only by the variables of colours.css. */
function Preview({ palette }: { palette: PaletteChoice }) {
  return (
    <svg className="appearance-preview" data-preview={palette} viewBox="0 0 96 56" aria-hidden="true" focusable="false">
      <rect className="appearance-preview-surface" x="0.5" y="0.5" width="95" height="55" rx="8" />
      <rect className="appearance-preview-card" x="8" y="8" width="80" height="40" rx="6" />
      <rect className="appearance-preview-track" x="16" y="21" width="64" height="2" />
      <rect className="appearance-preview-range" x="32" y="16" width="32" height="12" />
      <rect className="appearance-preview-pill" x="16" y="34" width="40" height="8" rx="4" />
    </svg>
  );
}

export function AppearanceGroups() {
  const { t } = useTranslation();
  const a = useAppearance();
  const palettes: [PaletteChoice, string][] = [['cool', t('appearance.colours.cool')], ['warm', t('appearance.colours.warm')]];
  const modes: [ColourMode, string][] = [['system', t('appearance.mode.system')], ['light', t('appearance.mode.light')], ['dark', t('appearance.mode.dark')]];
  const row = (name: 'palette' | 'mode', value: string, words: string, on: boolean, pick: () => void, preview?: PaletteChoice) => (
    <label key={value} className="appearance-row">
      <input type="radio" name={name} value={value} checked={on} onChange={pick} />
      <span className="appearance-words">
        <span>{words}</span>
        {on ? <span className="appearance-selected" aria-hidden="true" data-testid={`appearance-selected-${value}`}>{t('appearance.selected')}</span> : null}
      </span>
      {preview ? <Preview palette={preview} /> : null}
    </label>
  );
  // The live region is there before the message, so a screen reader hears it arrive.
  const failed = (group: 'palette' | 'mode') => (
    <p role="status" className="appearance-failed">
      {a.unsaved === group ? <><span aria-hidden="true">{t('common.iconInfo')}</span> {t('appearance.saveFailed')}</> : null}
    </p>
  );
  return (
    <>
      <fieldset className="look-set appearance-set">
        <legend className="appearance-legend">{t('appearance.colours.heading')}</legend>
        <div className="appearance-rows">{palettes.map(([v, words]) => row('palette', v, words, a.palette === v, () => chooseAppearance('palette', { palette: v }), v))}</div>
      </fieldset>
      {failed('palette')}
      <fieldset className="look-set appearance-set">
        <legend className="appearance-legend">{t('appearance.mode.heading')}</legend>
        <div className="appearance-rows">{modes.map(([v, words]) => row('mode', v, words, a.mode === v, () => chooseAppearance('mode', { mode: v })))}</div>
      </fieldset>
      {failed('mode')}
      <p className="note" data-testid="appearance-note">{t('appearance.noteWeb')}</p>
    </>
  );
}

/** Line 3 of the Settings row: "Cool, same as device". */
export function useAppearanceLine(): string {
  const { t } = useTranslation();
  const { palette, mode } = useAppearance();
  return t('appearance.row.value', {
    palette: palette === 'warm' ? t('appearance.colours.warm') : t('appearance.colours.cool'),
    mode: mode === 'light' ? t('appearance.mode.light') : mode === 'dark' ? t('appearance.mode.dark') : t('appearance.mode.systemInline'),
  });
}
