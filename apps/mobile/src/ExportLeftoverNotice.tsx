import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Body, Button, Heading, Sheet } from './kit.tsx';
import { NO_NAME, namesIn, removeLeftovers, type LeftoverNote } from './export-leftover.ts';

/** STORY-087: read once, when the app starts, when no export can be running. Shown once the person is in (`show`), until OK. */
export function ExportLeftoverNotice({ note, show }: { note: LeftoverNote; show: boolean }) {
  const { t } = useTranslation();
  const [names, setNames] = useState<readonly string[]>([]);
  useEffect(() => {
    let live = true;
    void note.read().then((n) => { if (live) setNames(namesIn(n)); }, () => {});
    return () => { live = false; };
  }, [note]);
  if (names.length === 0 || !show) return null;
  const ok = () => { setNames([]); void removeLeftovers(note, names); }; // only the names that were shown
  return (
    <Sheet onClose={ok}>
      <Heading testID="export-leftover-title" focus>{t('export.leftoverTitle', { count: names.length })}</Heading>
      <Body testID="export-leftover-notice">{t('export.leftover', { count: names.length })}</Body>
      {[...new Set(names)].filter((n) => n !== NO_NAME).map((n) => <Body key={n} testID="export-leftover-notice-name">{t('export.leftoverName', { file: n })}</Body>)}
      <Button kind="primary" testID="export-leftover-ok" label={t('common.ok')} onPress={ok} />
    </Sheet>
  );
}
