// STORY-096 AC4, E2E build only (docs/testing/s5/S5-0b-e2e.md): a hook that makes a component inside the outermost ErrorBoundary throw during its next render, once. It exists only when the build
// has VITE_E2E_STANDIN=1: main.tsx draws <CrashProbe /> under that condition, so a production build drops this file. The hook never reads or sends data.
import { useEffect, useState } from 'react';

declare global { interface Window { __FHR_E2E_CRASH__?: (o?: { message?: string; code?: unknown }) => void } }

export function CrashProbe() {
  const [crash, setCrash] = useState<Error | null>(null);
  useEffect(() => {
    window.__FHR_E2E_CRASH__ = (o) => { setCrash(Object.assign(new Error(o?.message ?? 'synthetic crash'), o?.code === undefined ? {} : { code: o.code })); };
    return () => { delete window.__FHR_E2E_CRASH__; };
  }, []);
  // The boundary shows its fallback and drops this component; after "Try again" a fresh one is drawn, so the crash is one shot.
  if (crash) throw crash;
  return null;
}
