// STORY-134: the picture of every row of the list. A page is drawn once and its strips are cut from it, in the order the rows stand; they are given to the screen a few at a time.
import { useCallback, useEffect, useRef, useState } from 'react';
import { log, type ReviewValue } from '@fhr/core';
import type { Pictures, Strip } from '../pictures.ts';

export type StripState = Strip | 'failed';
/** `rows`: the rows of the list, in its order; `all`: every value of the report. A row with no entry is still loading. */
export function useStrips(pictures: Pictures, documentId: string, rows: readonly ReviewValue[], all: readonly ReviewValue[]): { strips: ReadonlyMap<string, StripState>; retry: () => void } {
  const [strips, setStrips] = useState<ReadonlyMap<string, StripState>>(() => new Map());
  const done = useRef(new Map<string, StripState>());
  const [round, setRound] = useState(0);
  const key = rows.map((r) => r.id).join(' ');
  useEffect(() => {
    let live = true; let timer: ReturnType<typeof setTimeout> | null = null;
    const show = () => { timer = null; if (live) setStrips(new Map(done.current)); };
    const wanted = rows.filter((r) => !done.current.has(r.id));
    if (wanted.length > 0) {
      void pictures.strips(documentId, wanted, all, (id, strip) => {
        if (!live) return;
        if (!strip) log('review_crop_failed');
        done.current.set(id, strip ?? 'failed');
        timer ??= setTimeout(show, 50);
      }, () => live);
    }
    return () => { live = false; if (timer) clearTimeout(timer); };
  }, [pictures, documentId, key, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const retry = useCallback(() => {
    for (const [id, s] of done.current) if (s === 'failed') done.current.delete(id);
    setStrips(new Map(done.current));
    setRound((n) => n + 1);
  }, []);
  return { strips, retry };
}
