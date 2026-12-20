import { useCallback, useEffect, useRef, useState } from 'react';
import { ExportError, log, runExport, type ExportScope } from '@fhr/core';
import { ExportScreen, type ExportView } from './ExportScreen.tsx';
import { createBrowserSink } from './export-sink.ts';
import { navigate } from './router.ts';
import { useOnline } from './useOnline.ts';
import type { Services } from './App.tsx';

const dayOf = (d: Date) => d.toISOString().slice(0, 10);

/** Runs one export: reads, a streamed archive, one download. While it runs the browser asks before the page is left (the one place the web uses `beforeunload`). */
export function ExportPage({ s, scope }: { s: Services; scope: ExportScope }) {
  const online = useOnline();
  const [view, setView] = useState<ExportView>({ k: 'idle' });
  const [last, setLast] = useState<string | null>(null);
  const running = useRef(false);
  const source = useRef(s.exportSource);

  useEffect(() => {
    if (scope !== 'family') return;
    let live = true;
    void source.current.lastFamilyExport().then((at) => { if (live) setLast(at); });
    return () => { live = false; };
  }, [scope]);

  useEffect(() => {
    if (view.k !== 'running') return;
    const guard = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', guard);
    return () => { window.removeEventListener('beforeunload', guard); };
  }, [view.k]);

  const start = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setView({ k: 'running', done: 0, total: 0 });
    const sink = createBrowserSink();
    try {
      const result = await runExport(scope, {
        ...source.current, writer: sink.writer, now: () => new Date(),
        onProgress: (p) => { setView({ k: 'running', ...p }); },
        recordExport: async () => { if (!(await s.family.recordExport((await s.manager.getAccessToken()) ?? ''))) throw new Error('record_failed'); },
        log,
      });
      sink.save(`family-health-records-${scope === 'family' ? 'family' : 'mine'}-${dayOf(new Date())}.zip`);
      setView({ k: 'done', files: result.files, missing: result.missing.length });
      if (scope === 'family') setLast(new Date().toISOString());
    } catch (e) {
      setView({ k: 'failed', code: e instanceof ExportError ? e.code : 'failed' });
    } finally { running.current = false; }
  }, [s, scope]);

  return <ExportScreen scope={scope} view={view} online={online} lastExport={last} onStart={() => void start()} onBack={() => navigate('/settings/privacy')} />;
}
