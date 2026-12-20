import { useCallback, useEffect, useRef, useState } from 'react';
import { ExportError, log, runExport, type ExportScope, type ExportView, type FamilyApi, type createExportSource } from '@fhr/core';
import { ExportScreen } from './ExportScreen.tsx';
import { createSafSink, type SafApi } from './export-sink.ts';

const dayOf = (d: Date) => d.toISOString().slice(0, 10);

/** Runs one export on the phone: the person picks a folder, the archive is written into it as it is built. The app lock rules apply: this screen sits under Your privacy. */
export function ExportFlow({ scope, source, family, token, saf, online, onBack }: {
  scope: ExportScope; source: (scope: ExportScope) => ReturnType<typeof createExportSource>; family: FamilyApi; token: () => Promise<string>; saf: SafApi; online?: boolean; onBack: () => void;
}) {
  const [view, setView] = useState<ExportView>({ k: 'idle' });
  const [last, setLast] = useState<string | null>(null);
  const running = useRef(false);
  const fresh = useRef(source);

  useEffect(() => {
    if (scope !== 'family') return;
    let live = true;
    void fresh.current(scope).lastFamilyExport().then((at) => { if (live) setLast(at); });
    return () => { live = false; };
  }, [scope]);

  const start = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      const sink = await createSafSink(saf, `family-health-records-${scope}-${dayOf(new Date())}.zip`);
      if (sink.k === 'cancelled') return;
      setView({ k: 'running', done: 0, total: 0 });
      const result = await runExport(scope, {
        ...source(scope), writer: sink.writer, now: () => new Date(),
        onProgress: (p) => { setView({ k: 'running', ...p }); },
        recordExport: async () => { if (!(await family.recordExport(await token()))) throw new Error('record_failed'); },
        log,
      });
      setView({ k: 'done', files: result.files, missing: result.missing.length });
      if (scope === 'family') setLast(new Date().toISOString());
    } catch (e) {
      setView({ k: 'failed', code: e instanceof ExportError ? e.code : 'failed' });
    } finally { running.current = false; }
  }, [scope, source, family, token, saf]);

  return <ExportScreen scope={scope} view={view} lastExport={last} online={online} onStart={() => void start()} onBack={onBack} />;
}
