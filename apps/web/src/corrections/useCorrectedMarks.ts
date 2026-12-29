// STORY-114: the ids of the values that were corrected, for the "Corrected" mark. Ids only; kept in memory and gone with the screen.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { createCorrectedMarks } from '@fhr/core';

const NONE: ReadonlySet<string> = new Set();

/** `read` answers null when the ids could not be read. Without `read`, or while `wanted` is false (offline, nothing to mark), nothing is asked; it is asked again when `wanted` is true again. */
export function useCorrectedMarks(read: (() => Promise<ReadonlySet<string> | null>) | undefined, wanted: boolean): { ids: ReadonlySet<string>; load: () => void; saved: (valueId: string) => void } {
  const marks = useMemo(() => createCorrectedMarks({ read: read ?? (async () => NONE) }), [read]);
  const ids = useSyncExternalStore(marks.subscribe, marks.ids);
  useEffect(() => {
    if (wanted) void marks.load();
    return () => marks.stop();
  }, [marks, wanted]);
  const load = useCallback(() => { void marks.load(); }, [marks]);
  return { ids, load, saved: marks.saved };
}
