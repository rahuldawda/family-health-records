import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { loadUploadFamily, uploadPool, DOCUMENT_TYPES, prepareUpload, suggestionsFor, todayInIndia, validateFile, type FamilyApi, type UploadFamily, type ReviewValues, type SuggestionInput, type UploadInput, type UploadOutcome, type UploadPreview, type DuplicateCheck, contentAskOf, initialForm, type ContentAsk, type ContentCheck } from '@fhr/core';
import { AddReportFab } from '../home/AddReportFab.tsx';
import { PageTitle } from '../Heading.tsx';
import { Icon } from '../look/Icon.tsx';
import { stopEngines } from '../engines/pipeline.ts';
import { onAsk, takeAsk } from './ask.ts';
import { browserPorts, uploadCap } from './ports.ts';
import { megabytes } from './sizes.ts';

import { NotSavedNote } from './NotSavedNote.tsx';
import { LaptopAdd } from './LaptopAdd.tsx';
import { UploadDialog } from './UploadDialog.tsx';
import { UploadNotAllowed } from './UploadNotAllowed.tsx';
import { UploadPersonScreen } from './UploadPerson.tsx';
import { UploadRefused } from './UploadRefused.tsx';
import { UploadReview, type UploadResult } from './UploadReview.tsx';
import { UploadSaved } from './UploadSaved.tsx';
import { mayAnswer, openValuesToCheck, useReviewAccess } from '../review/access.ts';

type Phase =
  | { k: 'closed' } | { k: 'dialog' } | { k: 'not_allowed' } | { k: 'person'; file: File }
  | { k: 'working' } | { k: 'review'; /** STORY-133: the copy to be stored, seen beside the fields on a laptop. */ paper: Uint8Array | null; preview: UploadPreview; suggestions: SuggestionInput; commit: (values?: ReviewValues) => Promise<UploadOutcome>; duplicates: DuplicateCheck; recheck: () => Promise<DuplicateCheck>; checking: boolean; /** STORY-010: the same-content check, and its answer for the fields the screen opens with. */ sameContent: (of: ContentAsk) => Promise<ContentCheck>; firstContent: { of: ContentAsk; check: ContentCheck }; saving: boolean; failed: boolean; unsure?: boolean; /** S5-A12: why the plain failure sentence does not fit. */ failure?: 'limit'; leave?: () => void }
  | { k: 'saved'; result: UploadResult } | { k: 'refused'; reason: string; sizeMb?: number };

export interface UploadHostProps {
  api: FamilyApi;
  token: () => Promise<string | null>;
  online: boolean;
  look?: 'standard' | 'calm';
  /** On a laptop (STORY-133): the entry is a thin button in the page's top line, and what it opens is a page with the place to drop a file. */
  line?: boolean;
  /** On a phone in the Standard look (STORY-133) the way in is "Add" in the bar at the bottom: here only what the flow has to say is drawn. */
  bar?: boolean;
  /** Draws the sidebar beside a page of the flow (STORY-133). `off`: a report is half made, so the sidebar is seen, not used. */
  frame?: ((page: ReactNode, off: boolean) => ReactNode) | undefined;
  /** Told whether an "Add a report" flow is open, so that nothing is put over it (STORY-110 AC1). */
  onBusy?: (busy: boolean) => void;
  /** The page the flow started from: given the way in (the "Add a report" button). While UP-2 to UP-9 are open it is not drawn. */
  /** `answered`: "who may add" has answered or failed (STORY-120: Home waits for it before it draws its results). */
  children: (entry: ReactNode, answered: boolean) => ReactNode;
}

/** The E2E build alone may make the suggester fail on request (STORY-008 OPEN-2 edge); a production build never reads the flag. */
const e2eSuggesterFails = (): boolean => import.meta.env.VITE_E2E_STANDIN === '1' && (window as unknown as { __FHR_E2E_SUGGEST_FAIL__?: boolean }).__FHR_E2E_SUGGEST_FAIL__ === true;

const REFUSAL_OF: Record<string, string> = { too_large: 'too_large', unsupported_type: 'unsupported_type', page_too_long: 'unreadable' };

/** The room of the entry with nothing to see, read or press. */
export function UploadSpace({ look, line = false }: { look?: 'standard' | 'calm'; line?: boolean }) {
  const { t } = useTranslation();
  if (line) return <span className="look-button look-button--line look-space" data-testid="upload-space" aria-hidden="true"><Icon name="plus" />{t('upload.open')}</span>;
  const calm = look === 'calm';
  return (
    <div className="upload-space" data-testid="upload-space" aria-hidden="true">
      <span className={calm ? 'btn btn-outlined upload-open upload-open--calm' : 'btn btn-primary upload-open'}>{t('upload.open')}</span>
    </div>
  );
}

/**
 * "Add a report" on the web (S5-A6): UP-1 (dialog), UP-2 (who), UP-6 (reading), UP-7 (check), UP-9 (saved) and the plain refusals. UP-2 to UP-9 are level-2 pages with no app navigation. The job itself is
 * `prepareUpload` of core; this holds the screens, the focus, the leave-page prompt and who may add. Nothing of a file is kept after the flow ends and nothing is put in browser storage.
 */
export function UploadHost(p: UploadHostProps) {
  const { t } = useTranslation();
  const [loaded, setLoaded] = useState<UploadFamily | null>(null);
  const fam = loaded?.fam ?? null;
  const [asked, setAsked] = useState(false); // the first answer to "who may add" has come, whatever it was
  const [phase, setPhase] = useState<Phase>({ k: 'closed' });
  const [chosen, setChosen] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [step, setStep] = useState<'reading' | 'checking'>('reading');
  const cancelled = useRef(false);
  // Cancel while a save was running or had no answer: the report may be there, so it is said (design, S5-A12)
  const [mayBeSaved, setMayBeSaved] = useState(false);
  // any other Cancel on UP-7: the page says that the report was not saved (contract UPLOAD-LEAVE, part A)
  const [notSaved, setNotSaved] = useState(false);
  // who may check values is read only when Saved is on screen; until it is known there is no "Check them"
  const role = useReviewAccess(p.api, p.token, phase.k === 'saved');
  const entry = useRef<HTMLDivElement>(null);
  const ports = useMemo(() => browserPorts({ api: p.api, token: p.token }), [p.api, p.token]);

  // who the person is and who they may add for
  const { api, token, online } = p;
  useEffect(() => {
    let live = true;
    void (async () => {
      const t0 = await token();
      // the family with its withdrawn people marked; while that list cannot be read nobody is compared or named (fail closed)
      const u = t0 ? await loadUploadFamily(api, t0) : null;
      if (live) { setLoaded(u); setAsked(true); }
    })().catch(() => { if (live) { setLoaded(null); setAsked(true); } });
    return () => { live = false; };
  }, [api, token, online]);

  const { onBusy } = p;
  const flowOpen = phase.k !== 'closed';
  useEffect(() => { onBusy?.(flowOpen); return () => onBusy?.(false); }, [flowOpen, onBusy]);

  // the browser asks before the tab is left while a report is half made (UP-2 to UP-7); nothing else uses this prompt
  const active = phase.k === 'person' || phase.k === 'working' || phase.k === 'review';
  useEffect(() => {
    if (!active) return;
    const ask = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [active]);

  const back = useCallback(() => {
    // Cancel and Done: back to where the flow started, with focus on its button
    cancelled.current = true; stopEngines(); ports.forget(); setPhase({ k: 'closed' }); setChosen(null);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-testid="add-report"]')?.focus());
  }, [ports]);

  // "Skip" (S5-A9): nothing was created, so nothing is undone; the flow closes like Cancel, the page's own h1 takes focus, and a status line says so for a while
  const skip = useCallback(() => {
    cancelled.current = true; stopEngines(); ports.forget(); setPhase({ k: 'closed' }); setChosen(null); setSkipped(true);
  }, [ports]);
  useEffect(() => {
    if (!skipped) return;
    const id = window.setTimeout(() => setSkipped(false), 15_000);
    return () => window.clearTimeout(id);
  }, [skipped]);

  // after Skip the page's own h1 takes focus (W-2); a page that draws its h1 a moment later is tried for a few frames
  const skippedHome = skipped && phase.k === 'closed';
  useEffect(() => {
    if (!skippedHome) return;
    let n = 0; let id = 0;
    const tryFocus = () => {
      const h = document.querySelector<HTMLElement>('h1');
      if (h) { h.tabIndex = -1; window.scrollTo(0, 0); h.focus({ preventScroll: true }); if (document.activeElement === h) return; } // the page is at its top, so the h1 that has the focus is in view
      if (++n < 30) id = requestAnimationFrame(tryFocus);
    };
    id = requestAnimationFrame(tryFocus);
    return () => cancelAnimationFrame(id);
  }, [skippedHome]);

  // the connection came back on UP-7 after the check could not run: it runs once more (contract question 3); nothing is saved unchecked
  const reviewing = phase.k === 'review' ? phase : null;
  const wasOnline = useRef(online);
  useEffect(() => {
    const came = online && !wasOnline.current; wasOnline.current = online;
    if (!came || !reviewing || reviewing.duplicates.ok || reviewing.checking || reviewing.saving) return;
    const rc = reviewing.recheck;
    setPhase((cur) => (cur.k === 'review' ? { ...cur, checking: true } : cur));
    void rc().then((d) => { if (!cancelled.current) setPhase((cur) => (cur.k === 'review' ? { ...cur, duplicates: d, checking: false } : cur)); });
  }, [online, reviewing]);

  const picked = (file: File) => {
    const v = validateFile({ type: file.type });
    if (!v.ok) { setPhase({ k: 'refused', reason: v.messageKey === 'upload.heic' ? 'heic' : 'unsupported_type' }); return; }
    const cap = uploadCap();
    if (file.size > cap) { setPhase({ k: 'refused', reason: 'too_large' }); return; } // before the file is read
    cancelled.current = false; setChosen(null); setSkipped(false); setNotSaved(false); setPhase({ k: 'person', file });
  };

  const prepare = async (file: File, profileId: string) => {
    cancelled.current = false; ports.takeTexts(); setStep('reading'); setPhase({ k: 'working' });
    const input: UploadInput = {
      profileId, docType: 'other', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false,
      file: { type: file.type, size: file.size, read: async () => new Uint8Array(await file.arrayBuffer()) },
    };
    const r = await prepareUpload(input, ports, { onChecking: () => setStep('checking') });
    const paper = p.line && !p.bar ? ports.takePaper() : null;
    const read = ports.takeTexts(); // the text of the kept pages, only until the suggestions are made
    if (cancelled.current) return;
    if (!r.ok) { setPhase({ k: 'refused', reason: REFUSAL_OF[r.code] ?? r.code, sizeMb: r.code === 'too_large' ? megabytes(file.size) : undefined }); return; }
    // UP-7 opens when the suggestions are final, so nothing changes under the person's fingers (contract OPEN-1)
    const suggestions = e2eSuggesterFails() ? { type: null, date: null, lab: '', doctor: '', namedId: null } : suggestionsFor(read, allowed, todayInIndia(new Date()));
    // STORY-010: asked here too, so the warning is on the screen when it opens
    const today = todayInIndia(new Date());
    const of = contentAskOf(initialForm(profileId, suggestions, today, allowed.map((x) => x.id)), today);
    setStep('checking');
    const firstContent = { of, check: await r.sameContent(of) };
    if (cancelled.current) return;
    setPhase({ k: 'review', paper, preview: r.preview, suggestions, commit: r.commit, duplicates: r.duplicates, recheck: r.recheck, leave: r.leave, sameContent: r.sameContent, firstContent, checking: false, saving: false, failed: false });
  };

  // S5-A12: however the check screen is left (cancel, skip, the app lock), an upload with no answer is given up, so it cannot show up later
  const leave = phase.k === 'review' ? phase.leave : undefined;
  useEffect(() => leave, [leave]);

  const save = (cur: Extract<Phase, { k: 'review' }>, values?: ReviewValues) => {
    // after no answer Save asks about the report already sent, so the person it was sent for stays; `unsure` stays set while that runs (no repeat warning about itself)
    if (values && !cur.unsure) setChosen(values.personId);
    setPhase({ ...cur, saving: true, failed: false, failure: undefined });
    void cur.commit(values).then((o) => {
      if (cancelled.current) return;
      if (o.ok) { setPhase({ k: 'saved', result: { ...cur.preview, removedPages: o.removedPages, keptPages: o.pageCount, values: o.values } }); return; }
      if (o.code === 'too_large' || o.code === 'unsupported_type') { setPhase({ k: 'refused', reason: o.code }); return; }
      // `unconfirmed`: it may be saved, so no sentence says it is not; Save asks about the same report again
      setPhase({ ...cur, saving: false, failed: o.code !== 'unconfirmed', unsure: o.code === 'unconfirmed', failure: o.code === 'rate_limited' ? 'limit' : undefined });
    });
  };

  const canAdd = fam !== null && fam.role !== 'viewer';
  const pool = uploadPool(loaded);
  const people = pool.people;
  const calm = p.look === 'calm';
  // only the people the user may add for are compared with the name on a report: not a waiting child, and for a member only themselves
  const allowed = people.filter((x) => pool.allowedIds.includes(x.id)).map((x) => ({ id: x.id, name: x.name }));
  // "Add" in the bar, pressed here or on a page without this flow; who may add has to be known first
  const { bar } = p;
  const mayAdd = asked ? canAdd : null;
  useEffect(() => {
    if (!bar || mayAdd === null) return undefined;
    const open = () => { if (!takeAsk()) return; setMayBeSaved(false); setNotSaved(false); cancelled.current = false; setPhase({ k: mayAdd ? 'dialog' : 'not_allowed' }); };
    open();
    return onAsk(open);
  }, [bar, mayAdd]);
  const typeKeys = DOCUMENT_TYPES.map((x) => x.key);

  const onDrop = (e: { dataTransfer: DataTransfer | null }) => {
    setMayBeSaved(false); setNotSaved(false);
    if (!e.dataTransfer) return;
    const items = [...e.dataTransfer.items];
    const entries = items.map((i) => ({ kind: (i as DataTransferItem & { webkitGetAsEntry?: () => { isDirectory: boolean } | null }).webkitGetAsEntry?.()?.isDirectory ? 'directory' : 'file' }));
    if (entries.some((x) => x.kind === 'directory')) { setPhase({ k: 'refused', reason: 'folder' }); return; }
    const files = [...e.dataTransfer.files];
    if (files.length > 1) { setNotice(t('upload.dropOne')); return; }
    setNotice(null);
    if (files[0]) picked(files[0]);
  };

  // a file dropped anywhere on the page is added (Standard). Nothing says so until a file is held over the page: then one line does.
  const takesDrop = canAdd && !calm && phase.k === 'closed';
  const dropped = useRef(onDrop);
  useEffect(() => { dropped.current = onDrop; });
  useEffect(() => {
    if (!takesDrop) return;
    const files = (e: DragEvent): boolean => [...(e.dataTransfer?.types ?? [])].includes('Files');
    const held = (e: DragEvent): void => { if (files(e)) { e.preventDefault(); setOver(true); } };
    const left = (e: DragEvent): void => { if (e.relatedTarget === null) setOver(false); };
    const drop = (e: DragEvent): void => { if (!files(e)) return; e.preventDefault(); setOver(false); dropped.current(e); };
    window.addEventListener('dragover', held); window.addEventListener('dragleave', left); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragover', held); window.removeEventListener('dragleave', left); window.removeEventListener('drop', drop); setOver(false); };
  }, [takesDrop]);

  // STORY-058: until the first answer the entry's room is kept, empty, so what stands below it (Settings) does not move under a press when it arrives
  const fab = p.bar && !(skipped || mayBeSaved || notSaved) ? null : !asked ? <UploadSpace look={p.look} line={p.line} /> : canAdd ? (
    <div ref={entry} className={p.line ? 'look-entry' : undefined}>
      {skipped ? <p role="status" className="note" data-testid="upload-skipped">{t('upload.repeat.skipped')}</p> : null}
      {mayBeSaved ? <p role="status" className="note" data-testid="upload-dropped-unsure">{t('upload.droppedUnsure')}</p> : null}
      {p.bar ? null : <AddReportFab canAdd onOpen={() => { setMayBeSaved(false); setNotSaved(false); cancelled.current = false; setPhase({ k: 'dialog' }); }} look={p.look} line={p.line} />}
      {notSaved ? <NotSavedNote onDismiss={() => setNotSaved(false)} /> : null}
      {notice ? <p role="status" className="note">{notice}</p> : null}
      {over ? <p role="status" className="upload-drop-over" data-testid="upload-drop-over">{t('upload.dropOver')}</p> : null}
      {phase.k === 'dialog' ? <UploadDialog look={p.look} onFile={picked} onClose={back} /> : null}
    </div>
  ) : null;

  const page = (el: ReactNode, half = true) => <>{p.frame ? p.frame(el, half) : el}</>;
  // a press in the sidebar leaves the page, also when it is the page the flow started from
  if (phase.k === 'dialog' && p.line) return <div className="no-box" onClickCapture={(e) => { if ((e.target as Element).closest('.appnav')) back(); }}>{page(<LaptopAdd onFile={picked} onClose={back} over={over} notice={notice} drop={{ onDragOver: (e) => { e.preventDefault(); setOver(true); }, onDragLeave: () => setOver(false), onDrop }} />, false)}</div>;
  if (phase.k === 'not_allowed') return page(<UploadNotAllowed onBack={back} />, false);
  if (phase.k === 'person') {
    const file = phase.file;
    return page(
      <UploadPersonScreen
        people={people.map((x) => ({ id: x.id, name: x.name, isYou: x.isYou, waiting: x.waiting }))} onlyId={fam && fam.role === 'member' ? fam.ownProfileId : null} chosen={chosen} look={p.look}
        onChoose={setChosen} onContinue={() => { if (chosen) void prepare(file, chosen); }} onCancel={back}
      />,
    );
  }
  if (phase.k === 'working') {
    return page(
      <main className="page upload-page">
        <PageTitle testId="upload-working-title">{t('upload.chooseTitle')}</PageTitle>
        <p role="status" data-testid="upload-progress">{step === 'checking' ? t('upload.repeat.step') : t('upload.working')}</p>
        <button type="button" className={calm ? 'btn btn-text upload-text-button upload-text-button--calm' : 'btn btn-text upload-text-button'} data-testid="upload-cancel" onClick={back}>{t('upload.cancel')}</button>
      </main>,
    );
  }
  if (phase.k === 'review') {
    const cur = phase;
    const who = people.find((x) => x.id === chosen)?.name ?? '';
    return page(
      <UploadReview
        laptop={p.line && !p.bar} paper={cur.paper} person={who} result={cur.preview} online={p.online} saving={cur.saving} failed={cur.failed} unsure={cur.unsure} failure={cur.failure} look={p.look} onSave={(v) => save(cur, v)} onCancel={() => { back(); if (cur.unsure || cur.saving) setMayBeSaved(true); else setNotSaved(true); }} duplicates={cur.duplicates} checking={cur.checking} sameContent={cur.sameContent} firstContent={cur.firstContent} onSkip={skip}
        suggestions={cur.suggestions} people={people.map((x) => ({ id: x.id, name: x.name, isYou: x.isYou, waiting: x.waiting }))} personId={chosen ?? undefined} onlyId={fam && fam.role === 'member' ? fam.ownProfileId : null} types={typeKeys} today={todayInIndia(new Date())}
      />,
    );
  }
  if (phase.k === 'saved') return page(<UploadSaved result={phase.result} personName={people.find((x) => x.id === chosen)?.name} look={p.look} onDone={back}
    onCheck={chosen && role && role !== 'loading' && mayAnswer(chosen) ? () => { back(); openValuesToCheck(chosen); } : undefined} />);
  if (phase.k === 'refused') {
    return page(<UploadRefused reason={phase.reason} sizeMb={phase.sizeMb} look={p.look} onChooseAnother={() => { setPhase({ k: 'dialog' }); }} onCancel={back} />);
  }
  return <>{p.children(fab, asked)}</>;
}
