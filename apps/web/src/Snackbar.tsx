import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** A snackbar with Undo (W-4): 15 seconds, paused while the pointer is over it or focus is inside it. The words are announced politely. */
export function Snackbar({ message, onUndo, onDismiss, testId, undoTestId, flow }: { message: string; onUndo?: () => void; onDismiss: () => void; testId?: string; undoTestId?: string; /** Stays in the page's flow (stuck to the bottom), so the page can scroll past it and it covers nothing for good. */ flow?: boolean }) {
  const { t } = useTranslation();
  const [paused, setPaused] = useState(false);
  const done = useRef(onDismiss);
  useEffect(() => { done.current = onDismiss; });
  useEffect(() => {
    if (paused) return;
    const id = setTimeout(() => done.current(), 15_000);
    return () => clearTimeout(id);
  }, [paused, message]);
  return (
    <div className={flow ? 'snackbar snackbar-flow' : 'snackbar'} role="status" data-testid={testId} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <span>{message}</span>
      {onUndo ? <button type="button" className="btn btn-text snackbar-undo" data-testid={undoTestId ?? (testId ? `${testId}-undo` : undefined)} onClick={onUndo}>{t('common.undo')}</button> : null}
    </div>
  );
}
