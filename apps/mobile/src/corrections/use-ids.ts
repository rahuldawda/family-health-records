// STORY-114, STORY-134: the ids of a person's values that carry a mark. Ids only; kept in memory and gone with the screen.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { createCorrectedMarks } from '@fhr/core';

export interface MarkedIds { ids: ReadonlySet<string>; load: () => void; saved: (valueId: string) => void }
/** `read` is a function of the module, never made while drawing. */
export function useIds(read: (token: string) => Promise<ReadonlySet<string> | null>, personId: string | null, token: () => Promise<string | null>, online: boolean): MarkedIds {
  // a new store for each person
  const marks = useMemo(() => createCorrectedMarks({ read: async () => { const tk = personId ? await token() : null; return tk ? read(tk) : null; } }), [read, personId, token]);
  const ids = useSyncExternalStore(marks.subscribe, marks.ids, marks.ids);
  useEffect(() => {
    if (personId && online) void marks.load(); // again when the connection is back
    return () => marks.stop();
  }, [marks, personId, online]);
  const load = useCallback(() => { if (personId) void marks.load(); }, [marks, personId]);
  return { ids, load, saved: marks.saved };
}
