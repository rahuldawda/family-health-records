// STORY-010: when the check screen asks "is this report already saved?" again. The screens call `ask` when a field is left or chosen, never per key, and draw what `running` and `answer` say.
import { valuesOf, type ReviewForm } from './confirm-form.ts';
import { normaliseLab, type ContentCheck } from './duplicates.ts';
import { readsValues } from './upload-job.ts';

export interface ContentAsk { personId: string; docType: string; docDate: string | null; lab: string | null }

/** What is compared: the fields as they stand. The lab counts where Calm does not show it too: it is compared, not saved (`valuesOf` still saves what the look shows). */
export function contentAskOf(form: ReviewForm, today: string): ContentAsk {
  const v = valuesOf(form, today, true);
  return { personId: v.personId, docType: v.docType, docDate: v.docDate, lab: v.lab };
}

/** '' when there is nothing to ask: no date, no lab, or a type whose values are not read. */
function keyOf(a: ContentAsk): string {
  const lab = a.lab === null ? '' : normaliseLab(a.lab);
  return a.docDate && lab !== '' && readsValues(a.docType) ? JSON.stringify([a.personId, a.docDate, lab]) : '';
}

export interface ContentGate {
  /** Asks again when the fields that decide have changed since the last ask. True while an answer is awaited. */
  ask(of: ContentAsk): boolean;
  /** The connection came back: a check that failed runs once more. */
  retry(): void;
  running(): boolean;
  /** The answer for the fields last asked about; null while it is awaited. */
  answer(): ContentCheck | null;
}

export function contentGate(run: ((of: ContentAsk) => Promise<ContentCheck>) | undefined, changed: () => void, first?: { of: ContentAsk; check: ContentCheck }): ContentGate {
  let of = first?.of ?? null;
  let key = first ? keyOf(first.of) : '';
  let answer: ContentCheck | null = first?.check ?? null;
  let waiting = false;
  let turn = 0;
  const start = (): void => {
    const mine = ++turn;
    answer = null; waiting = false;
    if (!run || !of || key === '') { changed(); return; }
    waiting = true; changed();
    void run(of).catch((): ContentCheck => ({ ok: false })).then((c) => {
      if (mine !== turn) return; // an older answer is for fields that have changed since
      answer = c; waiting = false; changed();
    });
  };
  return {
    ask(next) { const k = keyOf(next); if (k !== key) { key = k; of = next; start(); } return waiting; },
    retry() { if (answer !== null && !answer.ok) start(); },
    running: () => waiting,
    answer: () => answer,
  };
}
