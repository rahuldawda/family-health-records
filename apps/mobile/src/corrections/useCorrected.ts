// STORY-114: the ids of a person's values that were corrected, for the "Corrected" mark. Ids only; kept in memory and gone with the screen.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { createCorrectedMarks } from '@fhr/core';
import { correctionsApi } from './api.ts';

export function useCorrectedIds(personId: string | null, token: () => Promise<string | null>, online: boolean): { ids: ReadonlySet<string>; load: () => void; saved: (valueId: string) => void } {
  // a new store for each person
  const marks = useMemo(() => createCorrectedMarks({ read: async () => { const tk = personId ? await token() : null; return tk ? correctionsApi.correctedIds(tk) : null; } }), [personId, token]);
  const ids = useSyncExternalStore(marks.subscribe, marks.ids, marks.ids);
  useEffect(() => {
    if (personId && online) void marks.load(); // again when the connection is back
    return () => marks.stop();
  }, [marks, personId, online]);
  const load = useCallback(() => { if (personId) void marks.load(); }, [marks, personId]);
  return { ids, load, saved: marks.saved };
}
