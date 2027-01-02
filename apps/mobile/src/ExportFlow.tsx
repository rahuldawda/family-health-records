import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { ExportError, exportLog, isSavedCopy, runExport, throttleProgress, type ExportScope, type ExportView, type FamilyApi, type createExportSource } from '@fhr/core';
import { ExportScreen } from './ExportScreen.tsx';
import { Button, Heading, Sheet } from './kit.tsx';
import { createSafSink, type SafApi, type SafWriter } from './export-sink.ts';
import { NO_NAME, noteLeftover, type LeftoverNote, type Noted } from './export-leftover.ts';
import { useUnsavedWork } from './unsaved-work.ts';

const two = (n: number) => String(n).padStart(2, '0');
/** Day and time on this phone. With the time, to the second, two exports practically never share a name, so "please delete this file" does not point at the copy of the same day that was saved. */
export const exportName = (scope: ExportScope, d: Date): string =>
  `family-health-records-${scope}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.zip`;

/** One export. Each has its own state: a stopped one can end late, when the next is already running. `noted`: its file in the note for the next start. */
interface Run { stopped: boolean; complete: boolean; writer: SafWriter | null; noted: Noted | null; readonly cancel: AbortController }

/** Runs one export on the phone: the person picks a folder, the archive is written into it as it is built. The app lock rules apply: this screen sits under Your privacy.
 *  `backRef` is the hardware Back button's way in: while the export runs it asks "Stop making your file?" and returns true (Back consumed). */
export function ExportFlow({ scope, source, family, token, saf, note, online, backRef, onBack, page }: {
  scope: ExportScope; source: (scope: ExportScope, signal?: AbortSignal) => ReturnType<typeof createExportSource>; family: FamilyApi; token: () => Promise<string>; saf: SafApi; note: LeftoverNote; online?: boolean;
  backRef?: MutableRefObject<(() => boolean) | null>; onBack: () => void; /** The page it was opened from, for the words beside Back. */ page?: string;
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<ExportView>({ k: 'idle' });
  const [last, setLast] = useState<string | null | undefined>(undefined); // undefined: not known (yet), which is not "none"
  const [lastFailed, setLastFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const current = useRef<Run | null>(null);
  const [inHand, setInHand] = useState(false); // from the press: a screen in its place would throw the file away unasked, and later the result unread
  useUnsavedWork(inHand || view.k !== 'idle');
  const fresh = useRef(source);

  // Read again when the connection is back, as long as it is not known; the "could not check" line stays until the answer.
  const known = last !== undefined;
  useEffect(() => {
    if (scope !== 'family' || known) return;
    let live = true;
    void (online === false ? Promise.resolve(undefined) : fresh.current(scope).lastFamilyExport()).then((at) => {
      if (!live) return;
      if (at === undefined) setLastFailed(true);
      else setLast((now) => now ?? at); // a slow answer does not take back the export that was saved meanwhile
    });
    return () => { live = false; };
  }, [scope, online, known]);

  useEffect(() => {
    if (!backRef) return;
    backRef.current = () => { const run = current.current; if (!run || run.stopped || run.complete) return false; setAsking(true); return true; };
    return () => { backRef.current = null; };
  }, [backRef]);

  /** Stops the export, ends its requests and removes the file. The note for the next start stays only when the file could not be removed. */
  const discard = useCallback(async () => {
    const run = current.current;
    if (!run || run.complete) return null;
    run.stopped = true;
    run.cancel.abort();
    const m = run.writer;
    if (!m) return null;
    try { await m.abort(); } catch { /* the sink reports what is left */ }
    if (m.leftover()) return { file: m.fileName(), stopped: true };
    await run.noted?.gone();
    return null;
  }, []);

  // the screen can go away under a running export (the app lock, sign-out): the export goes with it
  useEffect(() => () => { void discard(); }, [discard]);

  const stop = useCallback(async () => {
    setAsking(false);
    const leftover = await discard();
    if (leftover) setView({ k: 'failed', code: 'failed', leftover });
    else onBack();
  }, [discard, onBack]);

  const start = useCallback(async () => {
    const before = current.current;
    if (before && !before.stopped && !before.complete) return;
    // a stopped export can still be ending: it keeps its own state, so "Try again" works at once and neither touches the other's file
    const run: Run = { stopped: false, complete: false, writer: null, noted: null, cancel: new AbortController() };
    current.current = run;
    setInHand(true);
    setView({ k: 'idle' }); // the last notice goes at the next press
    const name = exportName(scope, new Date());
    const from = () => source(scope, run.cancel.signal);
    try {
      // "Needs a connection" before the folder picker opens: a small read as the account, the same kind the export starts with.
      try { await from().source.me(); } catch (e) { if (e instanceof TypeError) { if (!run.stopped) setView({ k: 'failed', code: 'offline' }); return; } }
      // Type and date of each report, from the rows the export reads anyway (on screen only, never logged), to name any report that could not be added.
      const rows = await from().source.documents().catch(() => []);
      const info = Object.fromEntries(rows.filter((x) => !x.deleted_at).map((x) => [x.id, { docType: x.doc_type, docDate: x.doc_date }]));
      if (run.stopped) return;
      const sink = await createSafSink(saf, name);
      if (sink.k === 'cancelled') return;
      // stopped while the picker was open: the new, still empty file goes
      if (run.stopped) { await sink.writer.abort(); return; }
      run.writer = sink.writer;
      run.noted = noteLeftover(note, sink.writer.fileName() ?? NO_NAME);
      await run.noted.added;
      if (run.stopped) return; // `discard` has removed the file, or has said that it is left
      setView({ k: 'running', done: 0, total: 0 });
      const announce = throttleProgress((p) => { if (!run.stopped) setView({ k: 'running', ...p }); }); // after Stop the screen belongs to what Stop says
      const result = await runExport(scope, {
        ...from(), writer: sink.writer, now: () => new Date(),
        onProgress: announce,
        onTotal: (total) => { if (!run.stopped) setView({ k: 'running', done: 0, total }); },
        recordExport: async () => { if (run.stopped || !(await family.recordExport(await token()))) throw new Error('record_failed'); },
        log: exportLog,
      });
      if (run.stopped) return;
      // the file is the person's now: leaving the screen no longer throws it away, and "Stop making your file?" has nothing left to stop
      run.complete = true;
      setAsking(false);
      setView({ k: 'done', files: result.files, missing: result.missing.length, missingIds: result.missing.map((m) => m.document_id), missingInfo: info });
      if (scope === 'family' && isSavedCopy(result)) {
        setLast(new Date().toISOString());
        void token().then((k) => family.recordExportSaved(k)).catch(() => false); // not waited for: the file is saved whatever the answer is
      }
      await run.noted?.gone();
    } catch (e) {
      const leftover = run.writer?.leftover() ? { file: run.writer.fileName(), stopped: false } : undefined;
      if (!leftover) await run.noted?.gone();
      if (!run.stopped) setView({ k: 'failed', code: e instanceof ExportError ? e.code : 'failed', ...(leftover ? { leftover } : {}) });
    } finally {
      run.cancel.abort(); // a failed export leaves no download running either
      // however it ended, there is nothing left to stop; a stopped export that ends late leaves the screen to the one after it
      if (current.current === run) { current.current = null; setInHand(false); setAsking(false); }
    }
  }, [scope, source, family, token, saf, note]);

  return (
    <>
      <ExportScreen scope={scope} view={view} lastExport={last} lastFailed={lastFailed} online={online} onStart={() => void start()} onBack={onBack} page={page} />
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
