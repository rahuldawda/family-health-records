import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExportError, log, runExport, throttleProgress, type ExportScope, type ExportView } from '@fhr/core';
import { ExportScreen } from './ExportScreen.tsx';
import { OwnerOnlyNotice } from './OwnerOnlyNotice.tsx';
import { canStreamToDisk, createBrowserSink } from './export-sink.ts';
import { setExportRunning } from './export-run.ts';
import { loadRole, type Role } from './role.ts';
import { navigate, pathOf } from './router.ts';
import { useOnline } from './useOnline.ts';
import type { Services } from './App.tsx';

const dayOf = (d: Date) => d.toISOString().slice(0, 10);

/** Runs one export: reads, a streamed archive, one download. While it runs the browser asks before the page is left (the one place the web uses `beforeunload`), and the app keeps this screen. */
export function ExportPage({ s, scope }: { s: Services; scope: ExportScope }) {
  const { t } = useTranslation();
  const online = useOnline();
  const [view, setView] = useState<ExportView>({ k: 'idle' });
  const [last, setLast] = useState<string | null>(null);
  // SC-6: only the owner. The role comes from the server; until it is known nothing owner-only is offered (a typed address shows the notice, never the button).
  const [role, setRole] = useState<Role | undefined | 'loading'>(scope === 'family' ? 'loading' : undefined);
  const running = useRef(false);

  useEffect(() => {
    if (scope !== 'family') return;
    let live = true;
    void loadRole(s).then((r) => { if (live) setRole(r); });
    return () => { live = false; };
  }, [scope, s]);

  useEffect(() => {
    if (scope !== 'family' || role !== 'owner') return;
    let live = true;
    void s.exportSource(scope).lastFamilyExport().then((at) => { if (live) setLast(at); });
    return () => { live = false; };
  }, [scope, s, role]);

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
      setExportRunning(scope);
      setView({ k: 'running', done: 0, total: 0 });
      const announce = throttleProgress((p) => { setView({ k: 'running', ...p }); });
      const result = await runExport(scope, {
        ...s.exportSource(scope), writer: sink.writer, now: () => new Date(),
        onProgress: announce,
        recordExport: async () => { if (!(await s.family.recordExport((await s.manager.getAccessToken()) ?? ''))) throw new Error('record_failed'); },
        log,
      });
      sink.save();
      setView({ k: 'done', files: result.files, missing: result.missing.length });
      if (scope === 'family') setLast(new Date().toISOString());
    } catch (e) {
      setView({ k: 'failed', code: e instanceof ExportError ? e.code : 'failed' });
    } finally { running.current = false; setExportRunning(null); }
  }, [s, scope]);

  if (scope === 'family' && role === 'loading') return <div className="page"><p role="status">{t('common.loading')}</p></div>;
  if (scope === 'family' && role !== 'owner') return <OwnerOnlyNotice onBack={() => navigate(pathOf('settingsPrivacy'))} />;
  return <ExportScreen scope={scope} view={view} online={online} lastExport={last} onStart={() => void start()} onBack={() => navigate(pathOf('settingsPrivacy'))} bufferWarning={!canStreamToDisk()} />;
}
