import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionHeading } from './look/SectionHeading.tsx';

export type DataRow = 'download' | 'delete';
export interface YourDataProps {
  online?: boolean;
  /** An answer is being saved: the rows wait. */
  busy?: boolean;
  /** After a transfer made from here: the new owner's name (design contract STORY-110, 3a). */
  newOwner?: string | null;
  /** After "Done" on the list of people: nothing holds up the deletion any more. */
  canDelete?: boolean;
  /** The row that was pressed before: it gets the focus again when the person comes back. */
  focusRow?: DataRow | null;
  onFocused?: () => void;
  onDownload: () => void;
  onDelete: () => void;
}

/** STORY-110 AC12 (web): "Download my data" and "Delete my account" stay within reach before the person agrees. */
export function YourData(p: YourDataProps) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const off = !online || (p.busy ?? false);
  const download = useRef<HTMLButtonElement>(null);
  const del = useRef<HTMLButtonElement>(null);
  const { focusRow, onFocused } = p;
  useEffect(() => {
    if (!focusRow) return;
    (focusRow === 'delete' ? del : download).current?.focus();
    onFocused?.();
  }, [focusRow, onFocused]);
  const line = p.newOwner ? t('consent.again.transferred', { name: p.newOwner }) : p.canDelete ? t('consent.again.canDelete') : null;
  return (
    <section className="consent-data">
      <SectionHeading testId="consent-again-data">{t('consent.again.data')}</SectionHeading>
      {line ? <p id="consent-can-delete" role="status" data-testid="consent-again-can-delete">{line}</p> : null}
      {online ? null : <p id="consent-data-offline" className="note">{t('family.needsConnection')}</p>}
      <ul className="rows">
        <li><button ref={download} type="button" className="row row-button row-download" data-testid="consent-again-download" aria-disabled={off} aria-describedby={online ? undefined : 'consent-data-offline'} onClick={() => { if (!off) p.onDownload(); }}>{t('privacy.exportMine')}</button></li>
        <li><button ref={del} type="button" className="row row-button row-delete" data-testid="consent-again-delete" aria-disabled={off} aria-describedby={[line ? 'consent-can-delete' : '', online ? '' : 'consent-data-offline'].join(' ').trim() || undefined} onClick={() => { if (!off) p.onDelete(); }}>{t('privacy.delete')}</button></li>
      </ul>
    </section>
  );
}
