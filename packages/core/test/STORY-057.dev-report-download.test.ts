// STORY-057 AC-6 (web "Download file", LOST-ANSWERS.md 9): the controller asks for one signed link, stays "opening" until the file has been handed over, and keeps no link.
import { describe, expect, it, vi } from 'vitest';
import { createReportScreen, type ReportScreenPort, type SignResult } from '../src/insights/report-screen.ts';

const doc = { id: 'd1', profileId: 'p1', typeKey: 'lab_report', documentDate: null, lab: null, doctor: null, uploadedBy: 'a1', createdAt: '2026-06-15T00:00:00Z', deletedAt: null as string | null, pageCount: 1, removedPageCount: 0, notOptimised: false, handwritten: false, isPdf: true };
const LINK = 'https://files.example.test/obj?sig=1';

async function ready(sign: () => Promise<SignResult> = async () => ({ ok: true, url: LINK }), deletedAt: string | null = null) {
  const signed = vi.fn(sign);
  const port: ReportScreenPort = {
    report: async () => ({ ok: true, report: { ...doc, deletedAt } as never }),
    values: async () => ({ ok: true, rows: [] }),
    family: async () => ({ ok: true, family: { accountId: 'a1', personName: () => 'Asha Synthetic', names: {} } }),
    sign: signed,
  };
  const ctl = createReportScreen(port);
  await ctl.load('d1');
  return { ctl, signed };
}
const gate = () => { let done!: () => void; const p = new Promise<void>((a) => { done = a; }); return { p, done }; };

describe('STORY-057 AC-6 saving the file', () => {
  it('STORY-057 AC-6 stays "opening" while the file is fetched, ignores a second press, then says it was started', async () => {
    const { ctl, signed } = await ready();
    const g = gate();
    const save = vi.fn((_url: string) => g.p);
    const first = ctl.saveFile(true, save);
    await vi.waitFor(() => expect(save).toHaveBeenCalledWith(LINK));
    expect(ctl.state().open).toBe('opening');
    await ctl.saveFile(true, save);
    expect(signed).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(1);
    g.done(); await first;
    expect(ctl.state().open).toBe('started');
    expect(JSON.stringify(ctl.state())).not.toContain('files.example.test');
  });
  it('STORY-057 AC-6 a file that cannot be fetched is "failed", and the next press tries again', async () => {
    const { ctl, signed } = await ready();
    await ctl.saveFile(true, async () => { throw new Error('download_failed'); });
    expect(ctl.state().open).toBe('failed');
    await ctl.saveFile(true, async () => {});
    expect(ctl.state().open).toBe('started');
    expect(signed).toHaveBeenCalledTimes(2);
  });
  it('STORY-057 AC-6 no link, nothing is saved: limit, offline, failed', async () => {
    for (const [code, open] of [['rate_limited', 'limit'], ['offline', 'offline'], ['failed', 'failed'], ['not_found', 'failed']] as const) {
      const { ctl } = await ready(async () => ({ ok: false, code }));
      const save = vi.fn(async () => {});
      await ctl.saveFile(true, save);
      expect(save).not.toHaveBeenCalled();
      expect(ctl.state().open).toBe(open);
    }
  });
  it('STORY-057 AC-6 offline or in Trash: no link is asked for', async () => {
    const off = await ready();
    await off.ctl.saveFile(false, async () => {});
    expect(off.signed).not.toHaveBeenCalled();
    const trashed = await ready(undefined, '2026-06-20T00:00:00Z');
    await trashed.ctl.saveFile(true, async () => {});
    expect(trashed.signed).not.toHaveBeenCalled();
  });
  it('STORY-057 AC-6 an answer for a report that was left changes nothing on the next one', async () => {
    const { ctl } = await ready();
    const g = gate();
    const running = ctl.saveFile(true, () => g.p);
    await ctl.load('d1');
    g.done(); await running;
    expect(ctl.state().open).toBe('idle');
  });
});
