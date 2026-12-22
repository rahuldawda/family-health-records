import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { accountIdFromToken, buildFamily, DOCUMENT_TYPES, prepareUpload, suggestionsFor, todayInIndia, validateFile, type FamilyApi, type FamilyView, type ReviewValues, type SuggestionInput, type UploadInput, type UploadOutcome, type UploadPreview } from '@fhr/core';
import { AddReportFab } from '../home/AddReportFab.tsx';
import { PageTitle } from '../Heading.tsx';
import { stopEngines } from '../engines/pipeline.ts';
import { browserPorts, uploadCap } from './ports.ts';
import { megabytes } from './sizes.ts';


import { UploadDialog } from './UploadDialog.tsx';
import { UploadPersonScreen } from './UploadPerson.tsx';
import { UploadRefused } from './UploadRefused.tsx';
import { UploadReview, type UploadResult } from './UploadReview.tsx';
import { UploadSaved } from './UploadSaved.tsx';

type Phase =
  | { k: 'closed' } | { k: 'dialog' } | { k: 'person'; file: File }
  | { k: 'working' } | { k: 'review'; preview: UploadPreview; suggestions: SuggestionInput; commit: (values?: ReviewValues) => Promise<UploadOutcome>; saving: boolean; failed: boolean }
  | { k: 'saved'; result: UploadResult } | { k: 'refused'; reason: string; sizeMb?: number };

export interface UploadHostProps {
  api: FamilyApi;
  token: () => Promise<string | null>;
  online: boolean;
  look?: 'standard' | 'calm';
  /** The page the flow started from: given the way in (the "Add a report" button and, on a wide screen, the drop zone). While UP-2 to UP-9 are open it is not drawn. */
  children: (entry: ReactNode) => ReactNode;
}

/** The E2E build alone may make the suggester fail on request (STORY-008 OPEN-2 edge); a production build never reads the flag. */
const e2eSuggesterFails = (): boolean => import.meta.env.VITE_E2E_STANDIN === '1' && (window as unknown as { __FHR_E2E_SUGGEST_FAIL__?: boolean }).__FHR_E2E_SUGGEST_FAIL__ === true;

const REFUSAL_OF: Record<string, string> = { too_large: 'too_large', unsupported_type: 'unsupported_type', page_too_long: 'unreadable' };

/**
 * "Add a report" on the web (S5-A6): UP-1 (dialog), UP-2 (who), UP-6 (reading), UP-7 (check), UP-9 (saved) and the plain refusals. UP-2 to UP-9 are level-2 pages with no app navigation. The job itself is
 * `prepareUpload` of core; this holds the screens, the focus, the leave-page prompt and who may add. Nothing of a file is kept after the flow ends and nothing is put in browser storage.
 */
export function UploadHost(p: UploadHostProps) {
  const { t } = useTranslation();
  const [fam, setFam] = useState<FamilyView | null>(null);
  const [phase, setPhase] = useState<Phase>({ k: 'closed' });
  const [chosen, setChosen] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const cancelled = useRef(false);
  const entry = useRef<HTMLDivElement>(null);
  const ports = useMemo(() => browserPorts({ api: p.api, token: p.token }), [p.api, p.token]);

  // who the person is and who they may add for
  const { api, token, online } = p;
  useEffect(() => {
    let live = true;
    void (async () => {
      const t0 = await token();
      const me = t0 ? accountIdFromToken(t0) : null;
      const r = t0 && me ? await api.loadFamilyRows(t0) : null;
      if (live) setFam(r && r.ok && me ? buildFamily(r, me, todayInIndia(new Date())) : null);
    })().catch(() => { if (live) setFam(null); });
    return () => { live = false; };
  }, [api, token, online]);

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

  const picked = (file: File) => {
    const v = validateFile({ type: file.type });
    if (!v.ok) { setPhase({ k: 'refused', reason: v.messageKey === 'upload.heic' ? 'heic' : 'unsupported_type' }); return; }
    const cap = uploadCap();
    if (file.size > cap) { setPhase({ k: 'refused', reason: 'too_large' }); return; } // before the file is read
    cancelled.current = false; setChosen(null); setPhase({ k: 'person', file });
  };

  const prepare = async (file: File, profileId: string) => {
    cancelled.current = false; ports.takeTexts(); setPhase({ k: 'working' });
    const input: UploadInput = {
      profileId, docType: 'other', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false,
      file: { type: file.type, size: file.size, read: async () => new Uint8Array(await file.arrayBuffer()) },
    };
    const r = await prepareUpload(input, ports);
    const read = ports.takeTexts(); // the text of the kept pages, only until the suggestions are made
    if (cancelled.current) return;
    if (!r.ok) { setPhase({ k: 'refused', reason: REFUSAL_OF[r.code] ?? r.code, sizeMb: r.code === 'too_large' ? megabytes(file.size) : undefined }); return; }
    // UP-7 opens when the suggestions are final, so nothing changes under the person's fingers (contract OPEN-1)
    const suggestions = e2eSuggesterFails() ? { type: null, date: null, lab: '', doctor: '', namedId: null } : suggestionsFor(read, allowed, todayInIndia(new Date()));
    setPhase({ k: 'review', preview: r.preview, suggestions, commit: r.commit, saving: false, failed: false });
  };

  const save = (cur: Extract<Phase, { k: 'review' }>, values?: ReviewValues) => {
    if (values) setChosen(values.personId);
    setPhase({ ...cur, saving: true, failed: false });
    void cur.commit(values).then((o) => {
      if (cancelled.current) return;
      if (o.ok) { setPhase({ k: 'saved', result: { ...cur.preview, removedPages: o.removedPages, keptPages: o.pageCount } }); return; }
      if (o.code === 'too_large' || o.code === 'unsupported_type') { setPhase({ k: 'refused', reason: o.code }); return; }
      setPhase({ ...cur, saving: false, failed: true });
    });
  };

  const canAdd = fam !== null && fam.role !== 'viewer';
  const people = useMemo(() => (fam ? [...fam.people.filter((x) => x.isYou && !x.withdrawn), ...fam.people.filter((x) => !x.isYou && !x.withdrawn)] : []), [fam]);
  const calm = p.look === 'calm';
  // only the people the user may add for are compared with the name on a report: not a waiting child, and for a member only themselves
  const allowed = people.filter((x) => !x.waiting && (fam?.role !== 'member' || x.id === fam.ownProfileId)).map((x) => ({ id: x.id, name: x.name }));
  const typeKeys = DOCUMENT_TYPES.map((x) => x.key);

  const onDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault(); setOver(false);
    const items = [...e.dataTransfer.items];
    const entries = items.map((i) => ({ kind: (i as DataTransferItem & { webkitGetAsEntry?: () => { isDirectory: boolean } | null }).webkitGetAsEntry?.()?.isDirectory ? 'directory' : 'file' }));
    if (entries.some((x) => x.kind === 'directory')) { setPhase({ k: 'refused', reason: 'folder' }); return; }
    const files = [...e.dataTransfer.files];
    if (files.length > 1) { setNotice(t('upload.dropOne')); return; }
    setNotice(null);
    if (files[0]) picked(files[0]);
  };

  const fab = canAdd ? (
    <div ref={entry}>
      <AddReportFab canAdd onOpen={() => { cancelled.current = false; setPhase({ k: 'dialog' }); }} look={p.look} />
      {!calm ? (
        <section className={over ? 'upload-dropzone upload-dropzone--over' : 'upload-dropzone'} data-testid="upload-dropzone" aria-label={t('upload.dropRegion')} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
          <p>{t('upload.dropText')}</p>
          {notice ? <p role="status" className="note">{notice}</p> : null}
        </section>
      ) : null}
      {phase.k === 'dialog' ? <UploadDialog look={p.look} onFile={picked} onClose={back} /> : null}
    </div>
  ) : null;

  if (phase.k === 'person') {
    const file = phase.file;
    return (
      <UploadPersonScreen
        people={people.map((x) => ({ id: x.id, name: x.name, isYou: x.isYou, waiting: x.waiting }))} onlyId={fam && fam.role === 'member' ? fam.ownProfileId : null} chosen={chosen} look={p.look}
        onChoose={setChosen} onContinue={() => { if (chosen) void prepare(file, chosen); }} onCancel={back}
      />
    );
  }
  if (phase.k === 'working') {
    return (
      <main className="page upload-page">
        <PageTitle testId="upload-working-title">{t('upload.chooseTitle')}</PageTitle>
        <p role="status" data-testid="upload-progress">{t('upload.working')}</p>
        <button type="button" className={calm ? 'btn btn-text upload-text-button upload-text-button--calm' : 'btn btn-text upload-text-button'} data-testid="upload-cancel" onClick={back}>{t('upload.cancel')}</button>
      </main>
    );
  }
  if (phase.k === 'review') {
    const cur = phase;
    const who = people.find((x) => x.id === chosen)?.name ?? '';
    return (
      <UploadReview
        person={who} result={cur.preview} online={p.online} saving={cur.saving} failed={cur.failed} look={p.look} onSave={(v) => save(cur, v)} onCancel={back}
        suggestions={cur.suggestions} people={people.map((x) => ({ id: x.id, name: x.name, isYou: x.isYou, waiting: x.waiting }))} personId={chosen ?? undefined} onlyId={fam && fam.role === 'member' ? fam.ownProfileId : null} types={typeKeys} today={todayInIndia(new Date())}
      />
    );
  }
  if (phase.k === 'saved') return <UploadSaved result={phase.result} look={p.look} onDone={back} />;
  if (phase.k === 'refused') {
    return <UploadRefused reason={phase.reason} sizeMb={phase.sizeMb} look={p.look} onChooseAnother={() => { setPhase({ k: 'dialog' }); }} onCancel={back} />;
  }
  return <>{p.children(fab)}</>;
}
