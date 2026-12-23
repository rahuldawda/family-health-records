import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Body, Button, Heading, Sheet } from './kit.tsx';
import { NO_NAME, type LeftoverNote } from './export-leftover.ts';

/** STORY-087: read once, when the app starts, when no export can be running. Shown once the person is in (`show`), until OK. */
export function ExportLeftoverNotice({ note, show }: { note: LeftoverNote; show: boolean }) {
  const { t } = useTranslation();
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void note.read().then((n) => { if (live) setName(n); }, () => {});
    return () => { live = false; };
  }, [note]);
  if (!name || !show) return null;
  const ok = () => { setName(null); void note.clear().catch(() => {}); };
  return (
    <Sheet onClose={ok}>
      <Heading testID="export-leftover-title" focus>{t('export.leftoverTitle')}</Heading>
      <Body testID="export-leftover-notice">{t('export.leftover')}</Body>
      {name === NO_NAME ? null : <Body testID="export-leftover-notice-name">{t('export.leftoverName', { file: name })}</Body>}
      <Button kind="primary" testID="export-leftover-ok" label={t('common.ok')} onPress={ok} />
    </Sheet>
  );
}
