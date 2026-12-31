import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExportError, exportLog, isSavedCopy, runExport, throttleProgress, todayInIndia, type ArchiveWriter, type ExportScope, type ExportView } from '@fhr/core';
import { ExportScreen } from './ExportScreen.tsx';
import { OwnerOnlyNotice } from './OwnerOnlyNotice.tsx';
import { DISK_THRESHOLD_BYTES, canStreamToDisk, createBrowserSink } from './export-sink.ts';
import { setExportRunning } from './export-run.ts';
import { loadRole, type Role } from './role.ts';
import { navigate, pathOf, routeOf } from './router.ts';
import { useOnline } from './useOnline.ts';
import type { Services } from './App.tsx';

/** Runs one export: reads, a streamed archive, one download. While it runs the browser asks before the page is left (the one place the web uses `beforeunload`), and the app keeps this screen. */
export function ExportPage({ s, scope, onBack }: { s: Services; scope: ExportScope; /** Opened from the consent screens (STORY-110 AC12): Back and the end of the download return there, and the address stays. */ onBack?: () => void }) {
  const { t } = useTranslation();
  const online = useOnline();
  const [view, setView] = useState<ExportView>({ k: 'idle' });
  const [last, setLast] = useState<string | null | undefined>(undefined); // undefined: not known (yet), which is not "none"
  const [lastFailed, setLastFailed] = useState(false);
  // SC-6: only the owner. The role comes from the server; until it is known nothing owner-only is offered (a typed address shows the notice, never the button).
  const [role, setRole] = useState<Role | undefined | 'loading'>(scope === 'family' ? 'loading' : undefined);
  const running = useRef(false);
  const [fellBack, setFellBack] = useState(false);
  // the screen can go away under a running export (sign-out): the export goes with it, and no file is made or saved afterwards
  const gone = useRef(false);
  const writer = useRef<ArchiveWriter | null>(null);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      if (!writer.current) return;
      void writer.current.abort().catch(() => {});
      setExportRunning(null);
    };
  }, []);

  useEffect(() => {
    if (scope !== 'family') return;
    let live = true;
    void loadRole(s).then((r) => { if (live) setRole(r); });
    return () => { live = false; };
  }, [scope, s]);

  // Read again when the connection is back, as long as it is not known; the "could not check" line stays until the answer.
  const known = last !== undefined;
  useEffect(() => {
    if (scope !== 'family' || role !== 'owner' || known) return;
    if (!online) { setLastFailed(true); return; }
    let live = true;
    void s.exportSource(scope).lastFamilyExport().then((at) => {
      if (!live) return;
      if (at === undefined) setLastFailed(true);
      else setLast((now) => now ?? at); // a slow answer does not take back the export that was saved meanwhile
    });
    return () => { live = false; };
  }, [scope, s, role, online, known]);

  useEffect(() => {
    if (view.k !== 'running') return;
    const guard = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', guard);
    return () => { window.removeEventListener('beforeunload', guard); };
  }, [view.k]);

  const start = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    let info: Record<string, { docType: string; docDate: string | null }>;
    try {
      // A small export is an ordinary download. A large one is written straight to disk where the browser can: that save dialog needs this click, so it comes first,
      // and a dismissed dialog makes nothing.
      // The stored size and the type and date of each report come from rows the export reads anyway. A failed read counts as large (the dialog is tried; a refusal falls back).
      const rows = await s.exportSource(scope).source.documents().catch(() => null);
      const live = rows?.filter((x) => !x.deleted_at) ?? [];
      const stored = rows ? live.reduce((n, x) => n + (typeof x['size_bytes'] === 'number' ? x['size_bytes'] : 0), 0) : Number.POSITIVE_INFINITY;
      info = Object.fromEntries(live.map((x) => [x.id, { docType: x.doc_type, docDate: x.doc_date }]));
      if (gone.current) return;
      const sink = await createBrowserSink(`${scope === 'family' ? 'fhr-family' : 'fhr-my-data'}-${todayInIndia(new Date())}.zip`, { bigExport: stored > DISK_THRESHOLD_BYTES });
      if (sink.k === 'cancelled') return;
      if (gone.current) { await sink.writer.abort(); return; }
      writer.current = sink.writer;
      setFellBack(sink.fellBack === true);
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
      if (gone.current) return;
      sink.save();
      writer.current = null; // the file is the person's now: leaving the page no longer throws it away
      setView({ k: 'done', files: result.files, missing: result.missing.length, missingIds: result.missing.map((m) => m.document_id), missingInfo: info });
      if (scope === 'family' && isSavedCopy(result)) {
        setLast(new Date().toISOString());
        void s.manager.getAccessToken().then((k) => s.family.recordExportSaved(k ?? '')).catch(() => false); // not waited for: the file is saved whatever the answer is
      }
    } catch (e) {
      setView({ k: 'failed', code: e instanceof ExportError ? e.code : 'failed' });
    } finally {
      running.current = false;
      writer.current = null;
      // After a browser Back the address is no longer this screen: bring it back (the same element, so its state is kept) before the running mark is cleared, so the result is seen.
      const here = scope === 'family' ? 'exportFamily' : 'exportMine';
      if (!onBack && !gone.current && routeOf(location.pathname) !== here) navigate(pathOf(here), true);
      setExportRunning(null);
    }
  }, [s, scope, onBack]);
  const back = onBack ?? (() => navigate(pathOf('settingsPrivacy')));

  if (scope === 'family' && role === 'loading') return <div className="page"><p role="status">{t('common.loading')}</p></div>;
  if (scope === 'family' && role !== 'owner') return <OwnerOnlyNotice onBack={() => navigate(pathOf('settingsPrivacy'))} />;
  return <ExportScreen scope={scope} view={view} online={online} lastExport={last} lastFailed={lastFailed} onStart={() => void start()} onBack={back} bufferWarning={!canStreamToDisk() || fellBack} />;
}
