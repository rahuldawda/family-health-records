import { useCallback, useEffect, useRef, useState } from 'react';
import { ExportError, log, runExport, type ExportScope, type ExportView } from '@fhr/core';
import { ExportScreen } from './ExportScreen.tsx';
import { canStreamToDisk, createBrowserSink } from './export-sink.ts';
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

  useEffect(() => {
    if (scope !== 'family') return;
    let live = true;
    void s.exportSource(scope).lastFamilyExport().then((at) => { if (live) setLast(at); });
    return () => { live = false; };
  }, [scope, s]);

  useEffect(() => {
    if (view.k !== 'running') return;
    const guard = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', guard);
    return () => { window.removeEventListener('beforeunload', guard); };
  }, [view.k]);

  const start = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      // The save dialog first (it needs this click); a dismissed dialog makes nothing.
      const sink = await createBrowserSink(`family-health-records-${scope}-${dayOf(new Date())}.zip`);
      if (sink.k === 'cancelled') return;
      setView({ k: 'running', done: 0, total: 0 });
      const result = await runExport(scope, {
        ...s.exportSource(scope), writer: sink.writer, now: () => new Date(),
        onProgress: (p) => { setView({ k: 'running', ...p }); },
        recordExport: async () => { if (!(await s.family.recordExport((await s.manager.getAccessToken()) ?? ''))) throw new Error('record_failed'); },
        log,
      });
      sink.save();
      setView({ k: 'done', files: result.files, missing: result.missing.length });
      if (scope === 'family') setLast(new Date().toISOString());
    } catch (e) {
      setView({ k: 'failed', code: e instanceof ExportError ? e.code : 'failed' });
    } finally { running.current = false; }
  }, [s, scope]);

  return <ExportScreen scope={scope} view={view} online={online} lastExport={last} onStart={() => void start()} onBack={() => navigate('/settings/privacy')} bufferWarning={!canStreamToDisk()} />;
}
