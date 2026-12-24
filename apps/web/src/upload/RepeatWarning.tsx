import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import type { WarningView } from '@fhr/core';
import { stay, take } from './press.ts';

type T = ReturnType<typeof useTranslation>['t'];
/** The sentence of one warning. Each key is written out, so the key check can see it is used. */
export function sentenceOf(t: T, v: WarningView): string {
  const o = { name: v.name, date: v.date ? formatDate(v.date) : '' };
  switch (v.key) {
    case 'same': return t('upload.repeat.same', o);
    case 'sameAdded': return t('upload.repeat.sameAdded', o);
    case 'other': return t('upload.repeat.other', o);
    case 'otherAdded': return t('upload.repeat.otherAdded', o);
    case 'trash': return t('upload.repeat.trash', o);
    case 'trashNoDate': return t('upload.repeat.trashNoDate', o);
    case 'content': return t('upload.repeat.content', { lab: v.lab ?? '', date: o.date });
    default: return t('upload.repeat.family');
  }
}

export interface RepeatWarningProps {
  /** The picked warning, or null when the check made no match. */
  view: WarningView | null;
  /** The check could not run: the words, no buttons, Save stays as it is (STORY-009 edge "Error"). */
  failed: boolean;
  /** A re-check is running after the connection came back. */
  checking: boolean;
  /** The name of the chosen person, for "Save for Ravi anyway". */
  who: string;
  /** A report is being saved, and which button was pressed. */
  saving: boolean; pressed: 'report' | 'anyway';
  /** An S5-A8 blocker is open (type, date, the name question): the second button is `aria-disabled` and shows why, never bypasses it. */
  blocked: boolean; describedBy?: string;
  look?: 'standard' | 'calm';
  onSkip: () => void; onSaveAnyway: () => void;
}

/** UP-7 repeat warning (S5-A9, STORY-009 AC3 and AC4): neutral style, never an alert. "Skip" is the default and first; the second button saves at once. */
export function RepeatWarning(p: RepeatWarningProps) {
  const { t } = useTranslation();
  const calm = p.look === 'calm';
  const big = calm ? ' upload-save--calm' : '';
  if (p.checking) return <p id="upload-repeat-checking" role="status" className="note" data-testid="upload-repeat-checking">{t('upload.repeat.checking')}</p>;
  if (p.failed) {
    return (
      <section className={calm ? 'upload-repeat upload-repeat--calm' : 'upload-repeat'} data-testid="upload-repeat" aria-labelledby="upload-repeat-text">
        <p id="upload-repeat-text"><span aria-hidden="true" className="upload-repeat-icon">{t('common.iconInfo')}</span> <span data-testid="upload-repeat-failed">{t('upload.repeat.failed')}</span></p>
      </section>
    );
  }
  const v = p.view;
  if (!v) return null;
  const off = p.saving;
  const anyway = p.saving && p.pressed === 'anyway' ? t('upload.saving') : v.forOther ? t('upload.repeat.saveFor', { name: p.who }) : t('upload.repeat.saveAnyway');
  return (
    <section className={calm ? 'upload-repeat upload-repeat--calm' : 'upload-repeat'} data-testid="upload-repeat" aria-labelledby="upload-repeat-text">
      <p id="upload-repeat-text"><span aria-hidden="true" className="upload-repeat-icon">{t('common.iconInfo')}</span> <span data-testid={`upload-repeat-${v.id}`}>{sentenceOf(t, v)}</span></p>
      <button type="button" className={`btn btn-primary upload-save${big}`} data-testid="upload-repeat-skip" onMouseDown={stay} aria-disabled={off ? true : undefined} onClick={(e) => { take(e); if (!off) p.onSkip(); }}>{t('upload.repeat.skip')}</button>
      <button type="button" className={`btn btn-text upload-text-button${big}`} data-testid="upload-repeat-save" onMouseDown={stay} aria-disabled={off || p.blocked ? true : undefined} aria-busy={p.saving && p.pressed === 'anyway' ? true : undefined} aria-describedby={p.describedBy} onClick={(e) => { take(e); p.onSaveAnyway(); }}>{anyway}</button>
    </section>
  );
}
