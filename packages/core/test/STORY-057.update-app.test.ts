// STORY-057 AC5: the report controller never asks for a signed link for, or reads values of, a stored file of a version this build does not know. Synthetic data only.
import { describe, expect, it, vi } from 'vitest';
import { parseReportDoc } from '../src/insights/report-doc.ts';
import { createReportScreen, reportScreenData } from '../src/insights/report-screen.ts';

const row = { id: 'd1', profile_id: 'p1', doc_type: 'lab_report', doc_date: '2026-06-14', created_at: '2026-06-15T10:00:00Z', mime_type: 'application/pdf' };

describe('STORY-057 AC5 the report controller and an unknown version', () => {
  it.each([1, 2, null, '0'])('STORY-057 AC5 version %s: no values read, no signed link and nothing saved', async (version) => {
    const values = vi.fn(async () => ({ ok: true as const, rows: [] }));
    const sign = vi.fn(async () => ({ ok: true as const, url: 'https://synthetic.invalid/file' }));
    const screen = createReportScreen({
      report: async () => ({ ok: true, report: parseReportDoc({ ...row, encryption_version: version }) }),
      values, sign, family: async () => ({ ok: true, family: { accountId: 'a1', personName: () => 'Asha Synthetic', names: {} } }),
    });
    await screen.load('d1');
    expect(reportScreenData(screen.state().view!).updateApp).toBe(true);
    const save = vi.fn(async () => {});
    await screen.saveFile(true, save);
    expect(save).not.toHaveBeenCalled();
    expect(values).not.toHaveBeenCalled();
    expect(sign).not.toHaveBeenCalled();
  });
});
