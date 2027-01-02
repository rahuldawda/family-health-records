import { useTranslation } from 'react-i18next';
import { PALETTE_CHOICES, type PaletteChoice } from '@fhr/core';
import { Engraved } from './Engraved.tsx';

/** One theme as a small real card, in the mode now in effect; coloured only by the variables of colours.css (`data-preview`). No words, no data. */
export function CardSwatch({ palette }: { palette: PaletteChoice }) {
  return <span className="look-swatch appearance-preview" data-preview={palette} aria-hidden="true"><Engraved width={72} height={45} cx={52} cy={12} r={26} kind="swatch" /></span>;
}

export function usePaletteNames(): Record<PaletteChoice, string> {
  const { t } = useTranslation();
  return { green: t('appearance.colours.green'), wine: t('appearance.colours.wine'), blue: t('appearance.colours.blue'), graphite: t('appearance.colours.graphite') };
}

/** The colour choice (STORY-133; components.md section 3): four small cards with their names. It works at once; there is no Save. Native radios, so the arrow keys move the choice. */
export function ColourChoice({ value, onChoose, labelledBy }: { value: PaletteChoice; onChoose: (p: PaletteChoice) => void; labelledBy: string }) {
  const names = usePaletteNames();
  return (
    <div className="look-colours" role="radiogroup" aria-labelledby={labelledBy}>
      {PALETTE_CHOICES.map((p) => (
        <label key={p} className="look-colour">
          <input type="radio" className="look-colour__input" name="palette" value={p} checked={value === p} onChange={() => onChoose(p)} />
          <span className="look-colour__ring"><CardSwatch palette={p} /></span>
          <span>{names[p]}</span>
        </label>
      ))}
    </div>
  );
}
