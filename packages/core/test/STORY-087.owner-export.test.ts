// STORY-087 AC7, AC8 (routine), AC9 (slice 4, PR S4-9; OD-003, SR-17): the owner's "Export everything I can see": every person of the family with reports, values and the family's activity log,
// exactly what the owner can read; refused for every other role; logged once; built on the device and streamed like the own export. Fakes: helpers/export-world.ts.
// Module under test: packages/core/src/export/index.ts. Contract: docs/testing/s4/S4-9.md.
import { describe, expect, it } from 'vitest';
import { ownerExportOffered, runExport } from '../src/export/index.ts';
import { A, buildWorld, ID, jsonAt, makePorts, P, paths } from './helpers/export-world.ts';

const family = async (account = A.owner, o: Parameters<typeof makePorts>[2] = {}) => {
  const w = buildWorld();
  const made = makePorts(w, account, o);
  const result = await runExport('family', made.ports as never);
  return { w, ...made, result };
};

describe('STORY-087 AC7 the owner’s export holds the whole family', () => {
  it('STORY-087 AC7 every person of the family, with their details', async () => {
    const { trace } = await family();
    expect(jsonAt(trace, 'profiles.json').map((p: { id: string }) => p.id).sort()).toEqual([P.owner, P.caregiver, P.member, P.viewer, P.managed].sort());
  });

  it('STORY-087 AC7 every live report as its file under documents/<profile id>/<document id>.<ext>, for every person', async () => {
    const { trace } = await family();
    expect(paths(trace).filter((p) => p.startsWith('documents/')).sort()).toEqual([
      `documents/${P.member}/${ID('d0', 1)}.pdf`, `documents/${P.member}/${ID('d0', 2)}.pdf`, `documents/${P.managed}/${ID('d0', 3)}.pdf`, `documents/${P.managed}/${ID('d0', 4)}.pdf`,
      `documents/${P.owner}/${ID('d0', 5)}.pdf`, `documents/${P.member}/${ID('d0', 7)}.jpg`,
    ].sort());
  });

  it('STORY-087 AC7 every value of every person, and the family’s whole activity log (not only the owner’s own entries)', async () => {
    const { trace, w } = await family();
    expect(jsonAt(trace, 'lab_values.json').map((v: { id: string }) => v.id).sort()).toEqual(w.values.map((v) => v.id).sort());
    expect(jsonAt(trace, 'activity.json').map((e: { id: string }) => e.id).sort()).toEqual(w.activity.map((e) => e.id).sort());
  });

  it('STORY-087 AC7 the account details and the owner’s own role are in it, and the README says it is the family’s file and to keep it private', async () => {
    const { trace } = await family();
    expect(jsonAt(trace, 'account.json')).toMatchObject({ id: A.owner });
    expect(jsonAt(trace, 'membership.json')).toMatchObject({ role: 'owner' });
    const readme = trace.written.find((x) => x.path === 'README.txt')!.text!;
    expect(readme.toLowerCase()).toContain('family');
    expect(readme.toLowerCase()).toMatch(/private|safe place|encrypted/);
  });

  it('STORY-087 AC7 nothing more than the owner can read: another family’s rows are dropped even if a port returns them, and nothing is read that no port returned', async () => {
    const { trace } = await family(A.owner, { leakForeign: true });
    const all = trace.written.map((x) => `${x.path} ${x.text ?? ''}`).join('\n');
    expect(all).not.toContain(ID('d0', 50));
    expect(all).not.toContain(ID('f0', 50));
    expect(all).not.toContain(P.other);
    expect(trace.events).not.toContain(`link:${ID('d0', 50).slice(-3)}`);
  });

  it('STORY-087 AC7 documents in the Trash are left out, as in the own export', async () => {
    const { trace } = await family();
    expect(paths(trace).some((p) => p.includes(ID('d0', 6)))).toBe(false);
  });

  it('STORY-087 AC7 the Trash’s confirmed values stay (they are the family’s data, labelled source deleted)', async () => {
    const { trace } = await family();
    expect(jsonAt(trace, 'lab_values.json').some((v: { id: string }) => v.id === ID('f0', 6))).toBe(true);
  });
});

describe('STORY-087 AC8 only the owner', () => {
  it.each([['caregiver', A.caregiver], ['member', A.member], ['viewer', A.viewer]] as const)('STORY-087 AC8 the %s is refused with "owner_only" and nothing is read, fetched or written', async (_r, account) => {
    const w = buildWorld();
    const { ports, trace } = makePorts(w, account);
    await expect(runExport('family', ports as never)).rejects.toMatchObject({ code: 'owner_only' });
    expect(trace.events.filter((e) => e !== 'me')).toEqual([]);
    expect(trace.written).toEqual([]);
    expect(trace.recorded).toEqual([]);
  });

  it.each([['owner', true], ['caregiver', false], ['member', false], ['viewer', false]] as const)('STORY-087 AC8 ownerExportOffered(%s) is %s', (role, want) => {
    expect(ownerExportOffered(role)).toBe(want);
  });

  it('STORY-087 AC8 the refusal does not depend on what the UI showed: the routine reads the role from the server, not from a caller option', async () => {
    const w = buildWorld();
    const { ports } = makePorts(w, A.member);
    await expect(runExport('family', { ...ports, role: 'owner' } as never)).rejects.toMatchObject({ code: 'owner_only' });
  });
});

describe('STORY-087 AC9 and SR-17 built on the device, streamed, and logged', () => {
  it('STORY-087 AC9 one file at a time, as streams, with progress to the total', async () => {
    const { trace, result } = await family(A.owner, { chunkCount: 3 });
    expect(trace.maxOpen).toBe(1);
    expect(result.files).toBe(6);
    expect(trace.progress.at(-1)).toEqual({ done: 6, total: 6 });
  });

  it('STORY-087 AC9 files are never held whole: no more than two undelivered chunks', async () => {
    const w = buildWorld();
    const made = makePorts(w, A.owner, { chunkCount: 64, chunkBytes: 1_000_000 });
    await runExport('family', made.ports as never);
    expect(made.lag()).toBeLessThanOrEqual(2);
  });

  it('STORY-087 SR-17 one export entry is recorded, before the first file is fetched', async () => {
    const { trace } = await family();
    expect(trace.recorded).toEqual(['family']);
    expect(trace.events.indexOf('record')).toBeLessThan(trace.events.findIndex((e) => e.startsWith('link:')));
  });

  it('STORY-087 SR-17 an export that cannot be recorded is not made: code "log_failed", no file fetched, nothing written', async () => {
    const w = buildWorld();
    const { ports, trace } = makePorts(w, A.owner, { recordFails: true });
    await expect(runExport('family', ports as never)).rejects.toMatchObject({ code: 'log_failed' });
    expect(trace.events.some((e) => e.startsWith('link:') || e.startsWith('open:'))).toBe(false);
    expect(trace.written).toEqual([]);
  });

  it('STORY-087 SR-17 offline: nothing is recorded for an export that could not start', async () => {
    const w = buildWorld();
    const { ports, trace } = makePorts(w, A.owner, { offline: true });
    await expect(runExport('family', ports as never)).rejects.toMatchObject({ code: 'offline' });
    expect(trace.recorded).toEqual([]);
  });

  it('STORY-087 edge a missing file in the owner’s export is listed, and the export still completes and is recorded once', async () => {
    const { trace, result } = await family(A.owner, { failFiles: new Set([ID('d0', 4)]) });
    expect(result.missing).toEqual([{ document_id: ID('d0', 4) }]);
    expect(jsonAt(trace, 'missing.json')).toEqual([{ document_id: ID('d0', 4) }]);
    expect(trace.recorded).toEqual(['family']);
    expect(trace.closed).toBe(true);
  });

  it('STORY-087 the owner’s own-data export is still available and is not recorded', async () => {
    const w = buildWorld();
    const { ports, trace } = makePorts(w, A.owner);
    await runExport('mine', ports as never);
    expect(trace.recorded).toEqual([]);
    expect(jsonAt(trace, 'profile.json').id).toBe(P.owner);
  });
});
