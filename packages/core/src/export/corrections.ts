// STORY-087 AC10: one entry of `corrections.json`, in words. A row of change_history (ADR-012) as the database keeps it; the reason and the values are health data,
// so they go into the file the person asked for and nowhere else (no log, no error).
import { todayInIndia } from '../age.ts';
import { markerName } from '../insights/trend-model.ts';

export interface ChangeRow {
  id: string; at: string; profile_id: string; actor_account_id: string | null; action: string;
  before: Record<string, unknown> | null; after: Record<string, unknown> | null;
  reason_code: string | null; reason: string | null; erased_at: string | null;
  [k: string]: unknown;
}

// the words of the reason step (docs/design/contracts/CORRECTIONS.md)
const REASONS: Record<string, string> = {
  read_wrong: 'The app read it wrong', typed_wrong: 'It was typed wrong before', lab_corrected: 'The lab sent a corrected report', other: 'Something else',
};
const FLAGS: Record<string, string> = { H: 'High', L: 'Low' };
const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

const content = (c: Record<string, unknown>) => {
  const code = text(c.marker_code);
  const flag = text(c.flag);
  const range = text(c.ref_range_text);
  return { test: code === null ? text(c.own_test_name) : markerName(code), value: text(c.value_original), unit: text(c.unit_original), marked: flag === null ? null : (FLAGS[flag] ?? flag),
    // the range is in an entry only when it was changed, or the test is the person's own
    ...('ref_range_text' in c ? { range } : {}) };
};

export function correctionEntry(row: ChangeRow, person: string, actor: string | undefined): Record<string, unknown> {
  // a recall (STORY-117) has no account: the administrator ran it
  const recall = row.action === 'recall_reading';
  // STORY-125: a value typed in by hand; there was nothing before it
  const added = row.action === 'add_reading';
  const head = { date: todayInIndia(new Date(row.at)), at: row.at, person, changed_by: recall ? 'the app administrator' : (actor ?? 'a former member') };
  if (row.erased_at || !row.before || !row.after) return { ...head, note: 'The details were removed by the app administrator.' };
  const reason = recall ? 'No person had checked it.' : row.reason_code === null ? 'No reason was asked.' : row.reason_code === 'other' && row.reason ? row.reason : (REASONS[row.reason_code] ?? row.reason_code);
  return {
    ...head,
    change: recall ? 'Sent back to "Values to check"' : added ? 'Value typed in by hand' : row.after.verification_status === 'rejected' ? 'Marked as not a test result' : 'Value corrected',
    report: { type: text(row.after.doc_type), date: text(row.after.doc_date) },
    before: added ? null : content(row.before), after: content(row.after),
    reason,
    ...(row.reason_code !== 'other' && row.reason ? { note: row.reason } : {}),
  };
}
