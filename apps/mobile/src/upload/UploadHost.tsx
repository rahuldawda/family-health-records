// "Add a report" on the phone (S5-A7): UP-1 (sheet and the system picker), UP-2 (who), UP-5 (your pages, for photos), UP-6 (reading), UP-7 (check), UP-9 (saved) and the plain refusals. The job itself is `prepareUpload` of core
// (the web's); this holds the screens, the picker hand-off, the cleanup of every copy and who may add. A picked file is copied by the intake into the app's own folder and judged by its bytes; it is read once, and every copy is
// removed at the end of the job: saved, cancelled, refused, failed, left, or signed out. Nothing of a file is logged. The lock covers the picker: this host is unmounted by the lock screen and ends its job when it goes.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler } from 'react-native';
import { useTranslation } from 'react-i18next';
import { assemblePhotos, loadUploadFamily, uploadPool, DOCUMENT_TYPES, prepareUpload, suggestionsFor, todayInIndia, type FamilyApi, type UploadFamily, type ReviewValues, type SuggestionInput, type UploadInput, type UploadOutcome, type UploadPreview, type DuplicateCheck, contentAskOf, initialForm, type ContentAsk, type ContentCheck } from '@fhr/core';
import { DEFAULT_LIMITS } from '@fhr/core/pdf/limits';
import { Body, Button, Sheet, Title, type Scale } from '../kit.tsx';
import { UploadFrame } from './frame.tsx';
import { afterPicker, pickFiles, uploadScreenFor, type UploadPhase } from './picker.ts';
import { removeAt, restore, type Removed } from './page-undo.ts';
import { DroppedNote, NotSavedNote, PageRemovedNote, SkippedNote } from './UploadNotes.tsx';
import { useUnsavedWork } from '../unsaved-work.ts';
import { phoneNative, type PhoneNative } from './nativeUpload.ts';
import { copyMany, type IntakeFile } from './intake.ts';
import { UploadPages, type UploadPage } from './UploadPages.tsx';
import { UploadPersonScreen } from './UploadPersonScreen.tsx';
import { UploadRefused } from './UploadRefused.tsx';
import { UploadReview, type UploadResult } from './UploadReview.tsx';
import { UploadSaved } from './UploadSaved.tsx';
import { mayAnswer, openValuesToCheck, useReviewAccess } from '../review/access.ts';


import { UploadSourceSheet } from './UploadSourceSheet.tsx';

interface Copy { id: string; file: IntakeFile; src: string | null; discard: () => Promise<void> }
type Phase =
  | { k: 'closed' } | { k: 'sheet' } | { k: 'picking' }
  | { k: 'pages'; open: number | null } | { k: 'person' } | { k: 'working' }
  | { k: 'review'; preview: UploadPreview; suggestions: SuggestionInput; commit: (values?: ReviewValues) => Promise<UploadOutcome>; duplicates: DuplicateCheck; recheck: () => Promise<DuplicateCheck>; checking: boolean; /** STORY-010: the same-content check, and its answer for the fields the screen opens with. */ sameContent: (of: ContentAsk) => Promise<ContentCheck>; firstContent: { of: ContentAsk; check: ContentCheck }; saving: boolean; failed: boolean; unsure?: boolean; /** S5-A12: why the plain failure sentence does not fit. */ failure?: 'limit'; leave?: () => void }
  | { k: 'saved'; result: UploadResult } | { k: 'refused'; reason: string };

const PHASE_OF: Record<Phase['k'], UploadPhase | null> = { closed: null, sheet: 'choose', picking: 'choose', pages: 'pages', person: 'person', working: 'working', review: 'review', saved: 'saved', refused: 'refused' };
const REFUSAL_OF: Record<string, string> = { too_large: 'too_large', unsupported_type: 'unsupported_type', page_too_long: 'unreadable', empty: 'unreadable' };

export interface AddReportEntry { canAdd: boolean; /** The family list has never loaded (offline at the start): the button is drawn disabled, with its reason, instead of vanishing. */ unavailable?: boolean; onOpen: () => void; /** Changes each time the flow closes: the button takes TalkBack focus back. */ focusKey: number; /** False until "who may add" has answered or failed (STORY-120: Calm Home waits for it before it draws its results). */ answered?: boolean }
export interface UploadHostProps {
  api: FamilyApi;
  token: () => Promise<string | null>;
  online: boolean;
  look?: Scale;
  /** Called with the name of the screen the flow is on (for FLAG_SECURE: all of them are secure), or null when the flow is closed. */
  /** True while a report is being added (the lock uses it to tell Home that one was dropped); `maybeSaved`: a save is running or got no answer, so "not saved" may be untrue. */
  onActive?: (active: boolean, maybeSaved: boolean) => void;
  onScreen?: (name: ReturnType<typeof uploadScreenFor> | null) => void;
  /** The native side; given only by tests. */
  native?: () => PhoneNative;
  /** The page the flow started from: given the way in (`canAdd` false for a viewer, who has none). While UP-2 to UP-9 are open it is not drawn. */
  children: (entry: AddReportEntry) => ReactNode;
}

/** A reload that fails (the connection changed) keeps the last good value, so a name or a button never goes blank because the network blinked. */
export function keepLastGood<T>(prev: T | null, next: T | null): T | null { return next ?? prev; }

/** The page the flow started from, drawn by the caller's function (a component of its own, so the caller's function is not called inside the host's render). */
function Page({ render, entry }: { render: (e: AddReportEntry) => ReactNode; entry: AddReportEntry }) { return <>{render(entry)}</>; }

export function UploadHost(p: UploadHostProps) {
  const { t } = useTranslation();
  const [loaded, setLoaded] = useState<UploadFamily | null>(null);
  const [asked, setAsked] = useState(false); // the first answer to "who may add" has come, whatever it was
  const fam = loaded?.fam ?? null;
  const [phase, setPhase] = useState<Phase>({ k: 'closed' });
  const [copies, setCopies] = useState<Copy[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const cancelled = useRef(false);
  const alive = useRef(true);
  const nextId = useRef(1);
  const getNative = p.native ?? phoneNative;
  // a build without the native module (an old dev build, a test) simply has no way in: Home is drawn without the button
  const native = useMemo<PhoneNative | null>(() => { try { return getNative(); } catch { return null; } }, [getNative]);
  const { api, token, online, onScreen, onActive } = p;
  const [focusKey, setFocusKey] = useState(0);
  const [skipped, setSkipped] = useState(false);
  // Cancel or Back while a save was running or had no answer: the report may be there, so it is said (as after the app lock)
  const [mayBeSaved, setMayBeSaved] = useState(false);
  // any other Cancel or Back on UP-7: Home says that the report was not saved (contract UPLOAD-LEAVE, part A)
  const [notSaved, setNotSaved] = useState(false);
  const [step, setStep] = useState<'reading' | 'checking'>('reading');
  const [moved, setMoved] = useState<{ n: number; key: number } | null>(null);
  const [undo, setUndo] = useState<{ removed: Removed<Copy>; n: number } | null>(null);
  const up = useMemo(() => (native ? native.upload({ api, token }) : null), [native, api, token]);

  // who the person is and who they may add for
  useEffect(() => {
    let live = true;
    void (async () => {
      const t0 = await token();
      // the family with its withdrawn people marked; while that list cannot be read nobody is compared or named (fail closed)
      const u = t0 ? await loadUploadFamily(api, t0) : null;
      // a reload that fails (the connection changed) keeps the last good list: the name on UP-7 and UP-9 and the button on Home never go blank
      if (live) { setLoaded((prev) => keepLastGood(prev, u)); setAsked(true); }
    })().catch(() => { if (live) setAsked(true); });
    return () => { live = false; };
  }, [api, token, online]);

  // every copy goes when the flow ends or this host is left (the lock screen, a sign-out): the job ends, the engines' temporary copies are swept
  const cleanup = useCallback(async () => { if (!native) return; await native.intake.endJob(); await native.sweepEngineTemps(); }, [native]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; cancelled.current = true; void cleanup(); void native?.stopEngines().catch(() => undefined); }; }, [cleanup, native]);
  const flowOpen = phase.k !== 'closed' && phase.k !== 'saved' && phase.k !== 'refused';
  // wider than `flowOpen`: "Saved", the refusal and "it may be saved" are answers the person has not put away yet, and another screen in their place loses them
  useUnsavedWork(phase.k !== 'closed' || mayBeSaved);
  // who may check values is read only when Saved is on screen; until it is known there is no "Check them"
  const role = useReviewAccess(api, token, phase.k === 'saved');
  const maybeSaved = phase.k === 'review' && (phase.saving || phase.unsure === true);
  useEffect(() => { onActive?.(flowOpen, maybeSaved); }, [flowOpen, maybeSaved, onActive]); // no call on unmount: the lock reads the last value
  useEffect(() => { const k = PHASE_OF[phase.k]; onScreen?.(k ? uploadScreenFor(k) : null); }, [phase.k, onScreen]);

  const close = useCallback((moveFocus = true) => {
    cancelled.current = true;
    void native?.stopEngines().catch(() => undefined);
    void cleanup().then(() => { if (alive.current) { setCopies([]); setChosen(null); setUndo(null); setPhase({ k: 'closed' }); if (moveFocus) setFocusKey((n) => n + 1); } });
  }, [cleanup, native]);

  /** "Skip" on the repeat warning (S5-A9): nothing was created; every copy goes as Cancel removes them, then the skipped note is shown. */
  // TalkBack hears the skipped note (a live region) and is not pulled to the button, so the note is not cut off (contract section 2)
  const skip = useCallback(() => { setSkipped(true); close(false); void AccessibilityInfo.announceForAccessibility(t('upload.repeat.skipped')); }, [close, t]);

  // the connection came back on UP-7 after the check could not run: it runs once more (contract question 3); nothing is saved unchecked
  const reviewing = phase.k === 'review' ? phase : null;
  const wasOnline = useRef(online);
  useEffect(() => {
    const came = online && !wasOnline.current; wasOnline.current = online;
    if (!came || !reviewing || reviewing.duplicates.ok || reviewing.checking || reviewing.saving) return;
    const rc = reviewing.recheck;
    setPhase((cur) => (cur.k === 'review' ? { ...cur, checking: true } : cur));
    void rc().then((d) => { if (!cancelled.current && alive.current) setPhase((cur) => (cur.k === 'review' ? { ...cur, duplicates: d, checking: false } : cur)); });
  }, [online, reviewing]);

  /** A refusal: the copies are gone before the screen shows (security R3). */
  const refuse = useCallback((reason: string) => { void cleanup().then(() => { if (alive.current) { setCopies([]); setPhase({ k: 'refused', reason }); } }); }, [cleanup]);

  /** Cancel and Back. On UP-7 a note says that the report was not saved, or that it may be; TalkBack hears it and is not pulled to the button, as after "Skip". Before UP-7 nobody was asked to save, so nothing is said. */
  const onReview = phase.k === 'review';
  const cancel = useCallback(() => {
    if (!onReview) { close(); return; }
    if (cancelled.current) { close(false); return; } // Back while the copies are still being removed (after Cancel, Back or Skip): that is tried again, and its note was said
    if (maybeSaved) setMayBeSaved(true); else setNotSaved(true);
    close(false); void AccessibilityInfo.announceForAccessibility(t(maybeSaved ? 'upload.droppedUnsure' : 'upload.notSaved'));
  }, [close, maybeSaved, onReview, t]);

  // hardware Back is Cancel and asks nothing
  const active = phase.k !== 'closed' && phase.k !== 'picking';
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { cancel(); return true; });
    return () => sub.remove();
  }, [active, cancel]);

  const openSheet = useCallback(() => { cancelled.current = false; setSkipped(false); setMayBeSaved(false); setNotSaved(false); setPhase({ k: 'sheet' }); }, []);
  const canAdd = native !== null && fam !== null && fam.role !== 'viewer';
  const pool = uploadPool(loaded);
  const people = pool.people;
  const onlyId = fam && fam.role === 'member' ? fam.ownProfileId : null;
  const choosable = people.filter((x) => !x.waiting && (onlyId === null || x.id === onlyId));
  // only the people the user may add for are compared with the name on a report
  const allowed = people.filter((x) => pool.allowedIds.includes(x.id)).map((x) => ({ id: x.id, name: x.name }));

  const prepare = async (list: Copy[], profileId: string) => {
    if (!up) return;
    cancelled.current = false; setStep('reading'); setPhase({ k: 'working' });
    const photos = list.length > 1 || list[0]?.file.type !== 'application/pdf';
    let file: IntakeFile = list[0]!.file; let pickedBytes = 0; let pageCount = 1;
    if (photos) {
      const a = await assemblePhotos(list.map((c) => c.file), up.photoPorts(DEFAULT_LIMITS.maxPages));
      if (cancelled.current || !alive.current) return;
      if (!a.ok) { refuse(REFUSAL_OF[a.code] ?? a.code); return; }
      file = a.file; pickedBytes = a.pickedBytes; pageCount = a.pageCount;
    }
    const input: UploadInput = { profileId, docType: 'other', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false, file };
    up.takeTexts();
    const r = await prepareUpload(input, up.ports, { onChecking: () => setStep('checking') });
    const read = up.takeTexts(); // the text of the kept pages, only until the suggestions are made
    if (cancelled.current || !alive.current) return;
    if (!r.ok) { refuse(REFUSAL_OF[r.code] ?? r.code); return; }
    // the picked files are not needed any more: the bytes are in memory and every copy is removed before the check screen
    await cleanup();
    if (cancelled.current || !alive.current) return;
    setCopies([]);
    const preview: UploadPreview = photos ? { ...r.preview, kind: 'photo', beforeBytes: pickedBytes, keptPages: pageCount, removedPages: 0, hasText: false } : r.preview;
    // UP-7 opens when the suggestions are final, so nothing changes under the person's fingers (contract OPEN-1)
    const suggestions = photos ? suggestionsFor([], allowed, todayInIndia(new Date())) : suggestionsFor(read, allowed, todayInIndia(new Date()));
    // STORY-010: asked here too, so the warning is on the screen when it opens
    const today = todayInIndia(new Date());
    const of = contentAskOf(initialForm(profileId, suggestions, today, allowed.map((x) => x.id)), today);
    setStep('checking');
    const firstContent = { of, check: await r.sameContent(of) };
    if (cancelled.current || !alive.current) return;
    setPhase({ k: 'review', preview, suggestions, commit: r.commit, duplicates: r.duplicates, recheck: r.recheck, leave: r.leave, sameContent: r.sameContent, firstContent, checking: false, saving: false, failed: false });
  };

  const continueFrom = (list: Copy[]) => {
    const only = choosable.length === 1 ? choosable[0]! : null;
    if (only) { setChosen(only.id); void prepare(list, only.id); return; }
    setChosen(null); setPhase({ k: 'person' });
  };

  /** The system picker, then the copy of each pick into our own folder. */
  const pick = async (kind: 'file' | 'photos', keep: Copy[]) => {
    if (!native) return;
    cancelled.current = false; setPhase({ k: 'picking' });
    const picked = await pickFiles(native.picker, kind);
    if (!alive.current) return; // left while the picker was open (the lock): the host's own cleanup already ran
    const step = afterPicker({ locked: false, picked });
    if (step.next === 'cancelled') { if (keep.length > 0) setPhase({ k: 'pages', open: null }); else close(); return; }
    if (!picked.ok) { refuse('unreadable'); return; }
    // all the picks against one total cap, with a running total: the first one that passes it stops the copying and removes what was copied (security L-A7-2)
    const many = await copyMany(native.intake, picked.uris, DEFAULT_LIMITS.maxInputBytes, keep.reduce((n, c) => n + c.file.size, 0));
    if (!alive.current) { void cleanup(); return; }
    if (!many.ok) { refuse(many.code); return; }
    if (kind === 'photos' && many.copies.some((a) => a.file.type === 'application/pdf')) { for (const a of many.copies) await a.discard(); refuse('unsupported_type'); return; }
    const added: Copy[] = many.copies.map((a) => ({ id: `c${nextId.current++}`, file: a.file, src: native.intake.srcOf(a.file), discard: a.discard }));
    const all = [...keep, ...added];
    if (all.length > DEFAULT_LIMITS.maxPages) { refuse('too_many_pages'); return; }
    setCopies(all);
    if (kind === 'photos') { setPhase({ k: 'pages', open: null }); return; }
    continueFrom(all);
  };

  // S5-A12: however the check screen is left (cancel, skip, the app lock), an upload with no answer is given up, so it cannot show up later
  const leave = phase.k === 'review' ? phase.leave : undefined;
  useEffect(() => leave, [leave]);

  const save = (cur: Extract<Phase, { k: 'review' }>, values?: ReviewValues) => {
    // after no answer Save asks about the report already sent, so the person it was sent for stays; `unsure` stays set while that runs (no repeat warning about itself)
    if (values && !cur.unsure) setChosen(values.personId);
    setPhase({ ...cur, saving: true, failed: false, failure: undefined });
    void cur.commit(values).then((o) => {
      if (cancelled.current || !alive.current) return;
      if (o.ok) { setPhase({ k: 'saved', result: { ...cur.preview, removedPages: o.removedPages, keptPages: o.pageCount, values: o.values } }); return; }
      if (o.code === 'too_large' || o.code === 'unsupported_type') { refuse(o.code); return; }
      // `unconfirmed`: it may be saved, so no sentence says it is not; Save asks about the same report again
      setPhase({ ...cur, saving: false, failed: o.code !== 'unconfirmed', unsure: o.code === 'unconfirmed', failure: o.code === 'rate_limited' ? 'limit' : undefined });
    });
  };

  const movePage = (n: number, to: number) => {
    setCopies((cur) => { const a = [...cur]; const [m] = a.splice(n - 1, 1); a.splice(to - 1, 0, m!); return a; });
    setPhase({ k: 'pages', open: null });
    setMoved((m) => ({ n: to, key: (m?.key ?? 0) + 1 }));
    void AccessibilityInfo.announceForAccessibility(t('upload.pageMoved', { n, to }));
  };
  const entry: AddReportEntry = { canAdd, unavailable: native !== null && fam === null, onOpen: openSheet, focusKey, answered: asked };
  const who = people.find((x) => x.id === chosen)?.name ?? '';

  if (phase.k === 'pages') {
    const first = copies.find((c) => c.src)?.src ?? '';
    const dir = first.startsWith('file://') ? first.slice('file://'.length, first.lastIndexOf('/')) : '/';
    const pages: UploadPage[] = copies.map((c) => ({ id: c.id, src: c.src ?? '', state: c.src ? undefined : 'failed' }));
    const page = (
      <UploadPages
        pages={pages} openPage={phase.open} look={p.look} privateDir={dir}
        onOpen={(n) => setPhase({ k: 'pages', open: n >= 1 ? n : null })}
        onMoveEarlier={(n) => movePage(n, n - 1)} onMoveLater={(n) => movePage(n, n + 1)}
        onDelete={(n) => {
          // the page leaves the list now; its copy is kept for Undo until the note ends, the flow closes or Done is pressed (then every copy goes)
          if (undo) void undo.removed.item.discard();
          const { rest, removed } = removeAt(copies, n); if (!removed) return;
          setCopies(rest); setUndo({ removed, n }); setPhase({ k: 'pages', open: null });
        }}
        focusPage={moved} onCancel={close}
        note={undo ? (
          <PageRemovedNote
            inline n={undo.n} onUndo={() => { setCopies((cur) => restore(cur, undo.removed)); setUndo(null); }}
            onDismiss={() => { void undo.removed.item.discard(); setUndo(null); if (copies.length === 0) close(); }}
          />
        ) : null}
        onAddPage={() => void pick('photos', copies)} onDone={() => { if (copies.length === 0) return; if (undo) { void undo.removed.item.discard(); setUndo(null); } continueFrom(copies); }}
      />
    );
    return page;
  }
  if (phase.k === 'person') {
    return (
      <UploadPersonScreen
        people={people.map((x) => ({ id: x.id, name: x.name, isYou: x.isYou, waiting: x.waiting }))} onlyId={onlyId} chosen={chosen} look={p.look}
        onChoose={setChosen} onContinue={() => { if (chosen) void prepare(copies, chosen); }} onCancel={close}
      />
    );
  }
  if (phase.k === 'working') {
    return (
      <UploadFrame onBack={close} look={p.look} footer={<Button kind="text" testID="upload-cancel" label={t('upload.cancel')} onPress={close} />}>
        <Title focus testID="upload-working-title">{t('upload.chooseTitle')}</Title>
        <Body testID="upload-progress" live>{step === 'checking' ? t('upload.repeat.step') : t('upload.working')}</Body>
      </UploadFrame>
    );
  }
  if (phase.k === 'review') {
    const cur = phase;
    return (
      <UploadReview
        person={who} result={cur.preview} online={online} saving={cur.saving} failed={cur.failed} unsure={cur.unsure} failure={cur.failure} look={p.look} onSave={(v) => save(cur, v)} onCancel={cancel} duplicates={cur.duplicates} checking={cur.checking} sameContent={cur.sameContent} firstContent={cur.firstContent} onSkip={skip}
        suggestions={cur.suggestions} people={people.map((x) => ({ id: x.id, name: x.name, isYou: x.isYou, waiting: x.waiting }))} personId={chosen ?? undefined} onlyId={onlyId} types={DOCUMENT_TYPES.map((x) => x.key)} today={todayInIndia(new Date())}
      />
    );
  }
  if (phase.k === 'saved') return <UploadSaved result={phase.result} personName={who} look={p.look} onDone={close}
    // the flow is told closed before the screen changes, so a later lock does not report a dropped report; Back from the list goes Home
    onCheck={chosen && role && role !== 'loading' && mayAnswer(chosen) ? () => { onActive?.(false, false); close(false); openValuesToCheck(chosen, undefined, true); } : undefined} />;
  if (phase.k === 'refused') return <UploadRefused reason={phase.reason} look={p.look} onChooseAnother={() => { setPhase({ k: 'sheet' }); }} onCancel={close} />;
  return (
    <>
      <Page render={p.children} entry={entry} />
      {skipped && phase.k === 'closed' ? <SkippedNote onDismiss={() => setSkipped(false)} /> : null}
      {notSaved && phase.k === 'closed' ? <NotSavedNote onDismiss={() => setNotSaved(false)} /> : null}
      {mayBeSaved && phase.k === 'closed' ? <DroppedNote unsure onDismiss={() => setMayBeSaved(false)} /> : null}
      {phase.k === 'sheet' ? (
        <Sheet onClose={close}>
          <UploadSourceSheet look={p.look} onChooseFile={() => void pick('file', [])} onChoosePhotos={() => void pick('photos', [])} onCancel={close} />
        </Sheet>
      ) : null}
    </>
  );
}
