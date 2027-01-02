import { useEffect, useRef } from 'react';
import type { FamilyApi } from '@fhr/core';
import { ReportPageHost } from './ReportPageHost.tsx';
import { endOverlayVisit } from './visit.ts';
import './reports.css';

/**
 * "See on report" from a chart (CORRECTIONS section 2): DF-4 lies over the chart as a full-screen dialog with no address of its own. Its Back, Escape and the browser's Back close it,
 * the chart is as it was, and focus returns to the button pressed. It is its own visit: the file is dropped on close.
 */
export function SeeOnReport(p: { documentId: string; pageNo: number; valueId: string; api: FamilyApi; token: () => Promise<string | null>; online: boolean; look: 'standard' | 'calm'; onClose: () => void; /** "Correct", beside the page's title: only for a person who may correct the value. */ correct?: { label: string; onPress: () => void } }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(p.onClose);
  useEffect(() => { close.current = p.onClose; });
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const d = ref.current;
    if (d && !d.open) d.showModal();
    // one step of history, so the browser's Back closes this and not the chart under it
    if (!(history.state as { fhrSee?: boolean } | null)?.fhrSee) history.pushState({ ...(history.state as object | null), fhrSee: true }, '');
    const onPop = () => close.current();
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (d?.open) d.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      endOverlayVisit();
    };
  }, []);
  const back = () => history.back();
  return (
    <dialog ref={ref} className="see-on-report" data-testid="see-on-report" onCancel={(e) => { e.preventDefault(); back(); }}>
      <ReportPageHost documentId={p.documentId} pageNo={p.pageNo} rowId={p.valueId} api={p.api} token={p.token} online={p.online} look={p.look} onBack={back} overlay correct={p.correct} />
    </dialog>
  );
}
