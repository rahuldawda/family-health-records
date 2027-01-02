// The two short notes of the flow: "Page n removed." with Undo, and, on Home after the lock dropped a flow, "The report you were adding was not saved. Add it again." Both last 8 seconds, 15 with TalkBack on.
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { size, sizeInCalm, space } from '@fhr/ui';
import { useInCalm } from '../regular-sizes.tsx';
import { Snackbar, useSnackbarMs } from '../kit.tsx';

export function PageRemovedNote({ n, onUndo, onDismiss, inline }: { n: number; onUndo: () => void; onDismiss: () => void; inline?: boolean }) {
  const { t } = useTranslation();
  const ms = useSnackbarMs();
  return <Snackbar testID="upload-page-removed" message={t('upload.pageRemoved', { n })} undoLabel={t('common.undo')} onUndo={onUndo} onDismiss={onDismiss} durationMs={ms} inline={inline} />;
}
/** Above the bottom bar. In Calm also above "Add a report", which is at the end of its page. */
function useLift(): number {
  const insets = useSafeAreaInsets();
  return insets.bottom + (useInCalm() ? 2 * sizeInCalm.targetMain + 2 * space[4] : size.tab);
}
export function DroppedNote({ onDismiss, unsure }: { onDismiss: () => void; /** A save was running or had no answer when the lock came: the report may be there. */ unsure?: boolean }) {
  const { t } = useTranslation();
  const ms = useSnackbarMs();
  return <Snackbar testID="upload-dropped" message={unsure ? t('upload.droppedUnsure') : t('upload.droppedByLock')} onDismiss={onDismiss} durationMs={ms} lift={useLift()} />;
}
/** "The report was not saved." after Cancel or Back on UP-7 (contract UPLOAD-LEAVE, part A). */
export function NotSavedNote({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useTranslation();
  const ms = useSnackbarMs();
  return <Snackbar testID="upload-not-saved" message={t('upload.notSaved')} onDismiss={onDismiss} durationMs={ms} lift={useLift()} />;
}
/** "Skipped. Nothing was added." after "Skip" on the repeat warning (S5-A9): nothing to undo, so no button. */
export function SkippedNote({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useTranslation();
  const ms = useSnackbarMs();
  return <Snackbar testID="upload-skipped" message={t('upload.repeat.skipped')} onDismiss={onDismiss} durationMs={ms} lift={useLift()} />;
}
