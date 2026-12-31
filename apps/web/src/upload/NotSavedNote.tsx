import { useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Snackbar } from '../Snackbar.tsx';

const GAP = 8;

/** The room at the page's end goes with the note, but only once the page does not move by it (nothing slides away under a finger): at once, or at the first scroll that leaves the added room. */
let endWait: (() => void) | null = null;
function dropRoom(): void {
  const root = document.documentElement; const { body } = document;
  const tryNow = () => {
    if (root.scrollHeight - parseFloat(body.style.paddingBottom || '0') - window.innerHeight < Math.floor(window.scrollY) && window.scrollY > 0) return;
    body.style.paddingBottom = ''; endWait?.();
  };
  endWait = () => { window.removeEventListener('scroll', tryNow); endWait = null; };
  window.addEventListener('scroll', tryNow, { passive: true });
  tryNow();
}

/**
 * "The report was not saved." after Cancel on UP-7 (contract UPLOAD-LEAVE, part A). The note is pinned above the bottom bar, and "Add a report" has the focus: while the note shows, the page ends that much
 * later and its scroll area ends above the note, so nothing with the focus stays behind it (WCAG 2.2, 2.4.11), also when the page's results arrive a moment later.
 */
export function NotSavedNote({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useTranslation();
  useLayoutEffect(() => {
    endWait?.(); // the room of an earlier note is taken over
    const root = document.documentElement; const { body } = document;
    const keepClear = () => {
      const note = document.querySelector('[data-testid="upload-not-saved"]')?.getBoundingClientRect(); if (!note) return;
      const room = `${Math.ceil(window.innerHeight - note.top) + GAP}px`; // from the window's end to just above the note
      root.style.scrollPaddingBottom = room; body.style.paddingBottom = room;
      const add = document.querySelector('[data-testid="add-report"]');
      if (!add || document.activeElement !== add) return;
      const b = add.getBoundingClientRect();
      if (b.top < window.innerHeight && b.bottom > note.top) add.scrollIntoView({ block: 'nearest' });
    };
    keepClear();
    const watch = new ResizeObserver(keepClear); watch.observe(body);
    // Calm's page is a window high at least, so results that arrive can move the button without the page growing
    const arrivals = new MutationObserver(keepClear); arrivals.observe(body, { childList: true, subtree: true });
    window.addEventListener('resize', keepClear);
    return () => { watch.disconnect(); arrivals.disconnect(); window.removeEventListener('resize', keepClear); root.style.scrollPaddingBottom = ''; dropRoom(); };
  }, []);
  return <Snackbar testId="upload-not-saved" message={t('upload.notSaved')} onDismiss={onDismiss} />;
}
