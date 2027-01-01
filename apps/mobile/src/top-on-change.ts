import { useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import type { ScrollView } from 'react-native';

/**
 * Calm has two scroll areas, one in the other, and the text size decides which of them scrolls (CalmShell). The one that stops is put at its top: it could not be moved any more, and what stood above its place would be out of reach.
 * `scrolls` is whether this area scrolls now; nothing happens when the screen opens.
 */
export function useTopWhenStopped(area: RefObject<ComponentRef<typeof ScrollView> | null>, scrolls: boolean): void {
  const did = useRef(scrolls);
  useEffect(() => {
    if (did.current && !scrolls) area.current?.scrollTo({ y: 0, animated: false });
    did.current = scrolls;
  }, [area, scrolls]);
}
