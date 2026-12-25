// STORY-117: a value sent back to "Values to check" by the administrator (change_history action `recall_reading`) is not described as a correction in "Download my data". Synthetic data only.
import { describe, expect, it } from 'vitest';
import { correctionEntry, type ChangeRow } from '../src/export/corrections.ts';

const content = (status: string) => ({ value_original: '182', unit_original: 'mg/dL', marker_code: '13457-7', flag: null, verification_status: status, doc_type: 'lab_report', doc_date: '2026-03-12' });
const row: ChangeRow = {
  id: 'h1', at: '2026-12-26T10:00:00+00:00', profile_id: 'p1', actor_account_id: null, action: 'recall_reading',
  before: content('auto_accepted'), after: content('pending'), reason_code: null, reason: null, erased_at: null,
};

describe('STORY-117 a recalled value in corrections.json', () => {
  it('STORY-117 the entry says the administrator sent it back to be checked, not that a person corrected it', () => {
    const entry = correctionEntry(row, 'Test Person', undefined);
    expect(entry).toMatchObject({ changed_by: 'the app administrator', change: 'Sent back to "Values to check"', reason: 'No person had checked it.' });
    expect(JSON.stringify(entry)).not.toMatch(/corrected|former member/i);
  });
});
