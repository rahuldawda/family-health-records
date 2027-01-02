import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Body, Button, Heading, useScale } from './kit.tsx';
import { Icon } from './Icon.tsx';
import { AtLeft } from './look-parts.tsx';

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

/** STORY-110 AC12 (Android): "Download my data" and "Delete my account" stay within reach before the person agrees. */
export function YourData(p: YourDataProps) {
  const { t } = useTranslation();
  const { look } = useScale();
  const online = p.online ?? true;
  const off = !online || (p.busy ?? false);
  const { focusRow, onFocused } = p;
  // The row takes the focus as it appears (Button `focus`, a child's effect, so it runs first); then the wish is forgotten.
  useEffect(() => { if (focusRow) onFocused?.(); }, [focusRow, onFocused]);
  const line = p.newOwner ? t('consent.again.transferred', { name: p.newOwner }) : p.canDelete ? t('consent.again.canDelete') : null;
  return (
    <>
      <Heading testID="consent-again-data">{t('consent.again.data')}</Heading>
      {line ? <Body testID="consent-again-can-delete" live>{line}</Body> : null}
      {online ? null : <Body muted>{t('family.needsConnection')}</Body>}
      {look ? (
        <>
          <Button row between flush tight kind="text" mark={<Icon name="download" />} testID="consent-again-download" focus={focusRow === 'download'} disabled={off} label={t('privacy.exportMine')} onPress={p.onDownload} />
          <AtLeft><Button row flush tight danger kind="text" testID="consent-again-delete" focus={focusRow === 'delete'} disabled={off} hint={line ?? undefined} label={t('privacy.delete')} onPress={p.onDelete} /></AtLeft>
        </>
      ) : (
        <>
          <Button row kind="outlined" testID="consent-again-download" focus={focusRow === 'download'} disabled={off} icon={t('common.iconDownload')} label={t('privacy.exportMine')} onPress={p.onDownload} />
          <Button row kind="outlined" testID="consent-again-delete" focus={focusRow === 'delete'} disabled={off} hint={line ?? undefined} label={t('privacy.delete')} onPress={p.onDelete} />
        </>
      )}
    </>
  );
}
