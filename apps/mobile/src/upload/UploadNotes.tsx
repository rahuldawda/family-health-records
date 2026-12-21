// The two short notes of the flow: "Page n removed." with Undo, and, on Home after the lock dropped a flow, "The report you were adding was not saved. Add it again." Both last 8 seconds, 15 with TalkBack on.
import { useTranslation } from 'react-i18next';
import { Snackbar, useSnackbarMs } from '../kit.tsx';

export function PageRemovedNote({ n, onUndo, onDismiss }: { n: number; onUndo: () => void; onDismiss: () => void }) {
  const { t } = useTranslation();
  const ms = useSnackbarMs();
  return <Snackbar testID="upload-page-removed" message={t('upload.pageRemoved', { n })} undoLabel={t('common.undo')} onUndo={onUndo} onDismiss={onDismiss} durationMs={ms} />;
}
export function DroppedNote({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useTranslation();
  const ms = useSnackbarMs();
  return <Snackbar testID="upload-dropped" message={t('upload.droppedByLock')} onDismiss={onDismiss} durationMs={ms} />;
}
