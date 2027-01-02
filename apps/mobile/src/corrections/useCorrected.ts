// STORY-114: the ids of a person's values that were corrected, for the "Corrected" mark. Ids only; kept in memory and gone with the screen.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { createCorrectedMarks } from '@fhr/core';
import { reviewApi } from '../review/api.ts';
import { correctionsApi } from './api.ts';

type Read = (token: string) => Promise<ReadonlySet<string> | null>;
const correctedIds: Read = (tk) => correctionsApi.correctedIds(tk);
const typedIds: Read = (tk) => reviewApi.typedIds(tk).catch(() => null);

/** The values of the person that were typed in by hand (STORY-134), read like the corrected ones. A failed read shows no mark. */
export const useTypedIds = (personId: string | null, token: () => Promise<string | null>, online: boolean) => useIds(typedIds, personId, token, online);
export const useCorrectedIds = (personId: string | null, token: () => Promise<string | null>, online: boolean) => useIds(correctedIds, personId, token, online);

function useIds(read: Read, personId: string | null, token: () => Promise<string | null>, online: boolean): { ids: ReadonlySet<string>; load: () => void; saved: (valueId: string) => void } {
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
