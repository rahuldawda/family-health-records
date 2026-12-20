import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExportError, exportLog, runExport, throttleProgress, type ExportScope, type ExportView } from '@fhr/core';
import { ExportScreen } from './ExportScreen.tsx';
import { OwnerOnlyNotice } from './OwnerOnlyNotice.tsx';
import { DISK_THRESHOLD_BYTES, canStreamToDisk, createBrowserSink } from './export-sink.ts';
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
      // A small export is an ordinary download. A large one is written straight to disk where the browser can: that save dialog needs this click, so it comes first,
      // and a dismissed dialog makes nothing.
      const stored = await s.exportSource(scope).source.documents().then((d) => d.filter((x) => !x.deleted_at).reduce((n, x) => n + (typeof x['size_bytes'] === 'number' ? x['size_bytes'] : 0), 0), () => 0);
      const sink = await createBrowserSink(`${scope === 'family' ? 'fhr-family' : 'fhr-my-data'}-${dayOf(new Date())}.zip`, { bigExport: stored > DISK_THRESHOLD_BYTES });
      if (sink.k === 'cancelled') return;
      setExportRunning(scope);
      setView({ k: 'running', done: 0, total: 0 });
      const announce = throttleProgress((p) => { setView({ k: 'running', ...p }); });
      const result = await runExport(scope, {
        ...s.exportSource(scope), writer: sink.writer, now: () => new Date(),
        onProgress: announce,
        onTotal: (total) => { setView({ k: 'running', done: 0, total }); },
        recordExport: async () => { if (!(await s.family.recordExport((await s.manager.getAccessToken()) ?? ''))) throw new Error('record_failed'); },
        log: exportLog,
      });
      sink.save();
      setView({ k: 'done', files: result.files, missing: result.missing.length, missingIds: result.missing.map((m) => m.document_id) });
      if (scope === 'family') setLast(new Date().toISOString());
    } catch (e) {
      setView({ k: 'failed', code: e instanceof ExportError ? e.code : 'failed' });
    } finally { running.current = false; setExportRunning(null); }
  }, [s, scope]);

  if (scope === 'family' && role === 'loading') return <div className="page"><p role="status">{t('common.loading')}</p></div>;
  if (scope === 'family' && role !== 'owner') return <OwnerOnlyNotice onBack={() => navigate(pathOf('settingsPrivacy'))} />;
  return <ExportScreen scope={scope} view={view} online={online} lastExport={last} onStart={() => void start()} onBack={() => navigate(pathOf('settingsPrivacy'))} bufferWarning={!canStreamToDisk()} />;
}
