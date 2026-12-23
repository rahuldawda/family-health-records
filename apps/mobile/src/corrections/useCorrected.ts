// STORY-114: the ids of a person's values that were corrected, for the "Corrected" mark. Ids only; kept in memory and gone with the screen.
import { useCallback, useEffect, useState } from 'react';
import { correctionsApi } from './api.ts';

const NONE: ReadonlySet<string> = new Set();

export function useCorrectedIds(personId: string | null, token: () => Promise<string | null>): { ids: ReadonlySet<string>; reload: () => void } {
  const [got, setGot] = useState<{ personId: string; ids: ReadonlySet<string> } | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!personId) return;
    let live = true;
    void (async () => {
      const tk = await token();
      const ids = tk ? await correctionsApi.correctedIds(tk, personId) : NONE;
      if (live) setGot({ personId, ids });
    })().catch(() => {});
    return () => { live = false; };
  }, [personId, token, n]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  return { ids: got && got.personId === personId ? got.ids : NONE, reload };
}
