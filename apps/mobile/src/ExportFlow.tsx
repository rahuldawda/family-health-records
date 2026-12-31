import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { ExportError, exportLog, isSavedCopy, runExport, throttleProgress, type ExportScope, type ExportView, type FamilyApi, type createExportSource } from '@fhr/core';
import { ExportScreen } from './ExportScreen.tsx';
import { Button, Heading, Sheet } from './kit.tsx';
import { createSafSink, type SafApi, type SafWriter } from './export-sink.ts';
import { NO_NAME, type LeftoverNote } from './export-leftover.ts';
import { useUnsavedWork } from './unsaved-work.ts';

const dayOf = (d: Date) => d.toISOString().slice(0, 10);

/** Runs one export on the phone: the person picks a folder, the archive is written into it as it is built. The app lock rules apply: this screen sits under Your privacy.
 *  `backRef` is the hardware Back button's way in: while the export runs it asks "Stop making your file?" and returns true (Back consumed). */
export function ExportFlow({ scope, source, family, token, saf, note, online, backRef, onBack }: {
  scope: ExportScope; source: (scope: ExportScope) => ReturnType<typeof createExportSource>; family: FamilyApi; token: () => Promise<string>; saf: SafApi; note: LeftoverNote; online?: boolean;
  backRef?: MutableRefObject<(() => boolean) | null>; onBack: () => void;
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<ExportView>({ k: 'idle' });
  const [last, setLast] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const running = useRef(false);
  const [inHand, setInHand] = useState(false); // from the press: a screen in its place would throw the file away unasked, and later the result unread
  useUnsavedWork(inHand || view.k !== 'idle');
  const stopped = useRef(false);
  const made = useRef<SafWriter | null>(null);
  const fresh = useRef(source);

  useEffect(() => {
    if (scope !== 'family') return;
    let live = true;
    void fresh.current(scope).lastFamilyExport().then((at) => { if (live) setLast(at); });
    return () => { live = false; };
  }, [scope]);

  useEffect(() => {
    if (!backRef) return;
    backRef.current = () => { if (!running.current || stopped.current) return false; setAsking(true); return true; };
    return () => { backRef.current = null; };
  }, [backRef]);

  /** Stops and removes the file. The note for the next start stays only when the file could not be removed. */
  const discard = useCallback(async () => {
    stopped.current = true;
    const m = made.current;
    if (!m) return null;
    try { await m.abort(); } catch { /* the sink reports what is left */ }
    if (m.leftover()) return { file: m.fileName(), stopped: true };
    await note.clear().catch(() => {});
    return null;
  }, [note]);

  // the screen can go away under a running export (the app lock, sign-out): the export goes with it
  useEffect(() => () => { void discard(); }, [discard]);

  const stop = useCallback(async () => {
    setAsking(false);
    const leftover = await discard();
    if (leftover) setView({ k: 'failed', code: 'failed', leftover });
    else onBack();
  }, [discard, onBack]);

  const start = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    stopped.current = false;
    setInHand(true);
    setView({ k: 'idle' }); // the last notice goes at the next press
    const name = `family-health-records-${scope}-${dayOf(new Date())}.zip`;
    let out: SafWriter | null = null;
    try {
      // "Needs a connection" before the folder picker opens: a small read as the account, the same kind the export starts with.
      try { await source(scope).source.me(); } catch (e) { if (e instanceof TypeError) { setView({ k: 'failed', code: 'offline' }); return; } }
      // Type and date of each report, from the rows the export reads anyway (on screen only, never logged), to name any report that could not be added.
      const rows = await source(scope).source.documents().catch(() => []);
      const info = Object.fromEntries(rows.filter((x) => !x.deleted_at).map((x) => [x.id, { docType: x.doc_type, docDate: x.doc_date }]));
      if (stopped.current) return;
      const sink = await createSafSink(saf, name);
      if (sink.k === 'cancelled') return;
      // stopped while the picker was open: the new, still empty file goes
      if (stopped.current) { await sink.writer.abort(); return; }
      out = sink.writer;
      made.current = sink.writer;
      await note.write(sink.writer.fileName() ?? NO_NAME).catch(() => {});
      if (stopped.current) { await discard(); return; }
      setView({ k: 'running', done: 0, total: 0 });
      const announce = throttleProgress((p) => { if (!stopped.current) setView({ k: 'running', ...p }); }); // after Stop the screen belongs to what Stop says
      const result = await runExport(scope, {
        ...source(scope), writer: sink.writer, now: () => new Date(),
        onProgress: announce,
        onTotal: (total) => { if (!stopped.current) setView({ k: 'running', done: 0, total }); },
        recordExport: async () => { if (!(await family.recordExport(await token()))) throw new Error('record_failed'); },
        log: exportLog,
      });
      if (stopped.current) return;
      made.current = null; // the file is the person's now: leaving the screen no longer throws it away
      await note.clear().catch(() => {});
      setView({ k: 'done', files: result.files, missing: result.missing.length, missingIds: result.missing.map((m) => m.document_id), missingInfo: info });
      if (scope === 'family' && isSavedCopy(result)) {
        setLast(new Date().toISOString());
        void token().then((k) => family.recordExportSaved(k)).catch(() => false); // not waited for: the file is saved whatever the answer is
      }
    } catch (e) {
      const leftover = out?.leftover() ? { file: out.fileName(), stopped: false } : undefined;
      // a stopped export leaves the note to `discard`: it can end late, when the note is already the next export's
      if (out && !leftover && !stopped.current) await note.clear().catch(() => {});
      if (!stopped.current) setView({ k: 'failed', code: e instanceof ExportError ? e.code : 'failed', ...(leftover ? { leftover } : {}) });
    } finally { running.current = false; made.current = null; setInHand(false); setAsking(false); } // however it ended, "Stop making your file?" has nothing left to stop
  }, [scope, source, family, token, saf, note, discard]);

  return (
    <>
      <ExportScreen scope={scope} view={view} lastExport={last} online={online} onStart={() => void start()} onBack={onBack} />
      {asking ? (
        <Sheet onClose={() => setAsking(false)}>
          <Heading testID="export-stop-title">{t('export.stopTitle')}</Heading>
          <Button kind="primary" testID="export-stop-keep" label={t('export.stopNo')} onPress={() => setAsking(false)} />
          <Button kind="outlined" testID="export-stop-yes" label={t('export.stopYes')} onPress={() => void stop()} />
        </Sheet>
      ) : null}
    </>
  );
}
