import { useEffect, useState } from 'react';
import { watchOnline } from './online.ts';

/** Whether the phone has a network now. Starts true: unknown counts as online, so a failed check never blocks the person. Same name and meaning as apps/web/src/useOnline.ts. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => watchOnline(setOnline), []);
  return online;
}
