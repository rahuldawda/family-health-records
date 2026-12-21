// STORY-082 AC4 and AC8 (slice 4, PR S4-8): the order of the purge and what it does when a step fails, with fakes for the database and the provider, so the failure cases can be made to
// happen. Needs nothing from the network or Docker (the same kind of test as STORY-063.sigv4.int.test.ts). Contract: docs/testing/s4/S4-8.md "the module the sequence test imports".
// Module under test: backend/supabase/functions/_shared/purge.ts, which must not use Deno globals or `console` (so it runs here), exporting
//   purgeDue(deps): Promise<{ processed: number; failures: number; overdue: number }>
//   purgeResult(outcome): { status: number; body: Record<string, number | string> }
// The Edge Function purge-trash/index.ts wires the real calls into deps and answers with purgeResult.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { purgeDue, purgeResult } from '../_shared/purge.ts';

type Due = { id: string; storage_provider: 'r2' | 'b2'; object_key: string };
const doc = (n: number, provider: 'r2' | 'b2' = 'r2'): Due => ({ id: `00000000-0000-0000-0000-00000000dd0${n}`, storage_provider: provider, object_key: `11111111-1111-1111-1111-11111111aa0${n}` });
const LOG_FIELDS = ['appVersion', 'count', 'durationMs', 'errorCode'];

/** Fakes that record what happened in order. `gone` decides whether an object is removed; `purged` what the database says. */
function world(due: Due[], o: { claimed?: (id: string) => boolean | Error; gone?: (d: Due) => boolean | Error; purged?: (id: string) => boolean | Error; overdue?: number | Error; listError?: boolean } = {}) {
  const calls: string[] = [];
  const logs: { event: string; fields: Record<string, unknown> }[] = [];
  const deps = {
    listDue: async () => { calls.push('list'); if (o.listError) throw new Error('db down: Rahul Sharma'); return due; },
    claim: async (id: string) => {
      calls.push(`claim:${id.slice(-2)}`);
      const r = o.claimed ? o.claimed(id) : true;
      if (r instanceof Error) throw r;
      return r;
    },
    deleteObject: async (provider: string, key: string) => {
      const d = due.find((x) => x.object_key === key)!;
      calls.push(`delete:${provider}:${d.id.slice(-2)}`);
      const r = o.gone ? o.gone(d) : true;
      if (r instanceof Error) throw r;
      return r;
    },
    purge: async (id: string) => {
      calls.push(`purge:${id.slice(-2)}`);
      const r = o.purged ? o.purged(id) : true;
      if (r instanceof Error) throw r;
      return r;
    },
    overdue: async () => { calls.push('overdue'); const r = o.overdue ?? 0; if (r instanceof Error) throw r; return r; },
    log: (event: string, fields: Record<string, unknown> = {}) => { logs.push({ event, fields }); },
  };
  return { deps, calls, logs };
}

afterEach(() => vi.restoreAllMocks());

describe('STORY-082 AC2 the order: the object first, then the row', () => {
  it('STORY-082 AC2 for each document the provider delete comes before the database purge, with the provider and key of that row', async () => {
    const w = world([doc(1, 'r2'), doc(2, 'b2')]);
    const r = await purgeDue(w.deps as never);
    expect(w.calls).toEqual(['list', 'claim:01', 'delete:r2:01', 'purge:01', 'claim:02', 'delete:b2:02', 'purge:02', 'overdue']);
    expect(r).toEqual({ processed: 2, failures: 0, overdue: 0 });
  });

  it("STORY-082 AC2 the key handed to the provider is the row's object_key and the provider is the row's storage_provider", async () => {
    const seen: [string, string][] = [];
    const w = world([doc(1, 'b2')]);
    const deps = { ...w.deps, deleteObject: async (p: string, k: string) => { seen.push([p, k]); return true; } };
    await purgeDue(deps as never);
    expect(seen).toEqual([['b2', doc(1).object_key]]);
  });

  it('STORY-082 AC2 nothing due: no provider call, no purge, still the health check, and {processed: 0}', async () => {
    const w = world([]);
    expect(await purgeDue(w.deps as never)).toEqual({ processed: 0, failures: 0, overdue: 0 });
    expect(w.calls).toEqual(['list', 'overdue']);
  });
});

describe('STORY-082 AC4 a failed storage delete keeps the row, and the job goes on', () => {
  it('STORY-082 AC4 the provider says no: the row is not purged, it is counted as a failure, the other documents are purged', async () => {
    const w = world([doc(1), doc(2), doc(3)], { gone: (d) => d.id.endsWith('02') ? false : true });
    const r = await purgeDue(w.deps as never);
    expect(w.calls).toEqual(['list', 'claim:01', 'delete:r2:01', 'purge:01', 'claim:02', 'delete:r2:02', 'claim:03', 'delete:r2:03', 'purge:03', 'overdue']);
    expect(r).toEqual({ processed: 2, failures: 1, overdue: 0 });
  });

  it('STORY-082 AC4 the provider call throws (unreachable): same, the row stays and nothing else is lost', async () => {
    const w = world([doc(1), doc(2)], { gone: (d) => d.id.endsWith('01') ? new TypeError('fetch failed') : true });
    const r = await purgeDue(w.deps as never);
    expect(w.calls).toEqual(['list', 'claim:01', 'delete:r2:01', 'claim:02', 'delete:r2:02', 'purge:02', 'overdue']);
    expect(r).toEqual({ processed: 1, failures: 1, overdue: 0 });
  });

  it('STORY-082 AC4 every delete fails (provider unreachable): nothing is purged, nothing is processed, every document is a failure', async () => {
    const w = world([doc(1), doc(2), doc(3)], { gone: () => new TypeError('fetch failed') });
    const r = await purgeDue(w.deps as never);
    expect(w.calls.filter((c) => c.startsWith('purge'))).toEqual([]);
    expect(r).toEqual({ processed: 0, failures: 3, overdue: 0 });
  });

  it('STORY-082 AC4 the database purge throws after the object is gone: a failure, the next document is still tried (a re-run finds the object already deleted and the provider treats that as success)', async () => {
    const w = world([doc(1), doc(2)], { purged: (id) => id.endsWith('01') ? new Error('boom') : true });
    const r = await purgeDue(w.deps as never);
    expect(w.calls).toEqual(['list', 'claim:01', 'delete:r2:01', 'purge:01', 'claim:02', 'delete:r2:02', 'purge:02', 'overdue']);
    expect(r).toEqual({ processed: 1, failures: 1, overdue: 0 });
  });

  it('STORY-082 AC4 the claim is lost (a restore won the row): no provider DELETE is sent, no purge is called, and the document counts as neither processed nor failed; the others go on', async () => {
    const w = world([doc(1), doc(2)], { claimed: (id) => !id.endsWith('01') });
    const r = await purgeDue(w.deps as never);
    expect(w.calls).toEqual(['list', 'claim:01', 'claim:02', 'delete:r2:02', 'purge:02', 'overdue']);
    expect(r).toEqual({ processed: 1, failures: 0, overdue: 0 });
  });

  it('STORY-082 AC4 the claim throws: nothing is deleted for that document, it counts as one failure, the others go on, and no message leaves the module', async () => {
    const w = world([doc(1), doc(2)], { claimed: (id) => (id.endsWith('01') ? new Error('Rahul Sharma LDL 187') : true) });
    const r = await purgeDue(w.deps as never);
    expect(w.calls).toEqual(['list', 'claim:01', 'claim:02', 'delete:r2:02', 'purge:02', 'overdue']);
    expect(r).toEqual({ processed: 1, failures: 1, overdue: 0 });
    expect(JSON.stringify(w.logs)).not.toContain('Rahul');
  });

  it('STORY-082 AC4 a claimed row whose object delete fails is a failure and stays listed: the run is red (500) while it is overdue, and the next night claims it again, deletes, purges and is green', async () => {
    const first = world([doc(1)], { gone: () => false, overdue: 1 });
    const r1 = await purgeDue(first.deps as never);
    expect(first.calls).toEqual(['list', 'claim:01', 'delete:r2:01', 'overdue']);
    expect(r1).toEqual({ processed: 0, failures: 1, overdue: 1 });
    expect(purgeResult(r1).status).toBe(500);
    const second = world([doc(1)]); // the same row is listed again (it is purging), and claiming it again answers true
    const r2 = await purgeDue(second.deps as never);
    expect(second.calls).toEqual(['list', 'claim:01', 'delete:r2:01', 'purge:01', 'overdue']);
    expect(r2).toEqual({ processed: 1, failures: 0, overdue: 0 });
    expect(purgeResult(r2)).toEqual({ status: 200, body: { processed: 1 } });
  });

  it('STORY-082 AC4 a claimed and deleted row whose purge errors counts one failure, and is purged on the next run', async () => {
    const first = world([doc(1)], { purged: () => new Error('boom'), overdue: 1 });
    expect(await purgeDue(first.deps as never)).toEqual({ processed: 0, failures: 1, overdue: 1 });
    expect(first.calls).toEqual(['list', 'claim:01', 'delete:r2:01', 'purge:01', 'overdue']);
    const second = world([doc(1)]);
    expect(await purgeDue(second.deps as never)).toEqual({ processed: 1, failures: 0, overdue: 0 });
  });

  it('STORY-082 AC4 the purge says false after a won claim and a deleted object (the row is gone or changed under it): a failure, not silence', async () => {
    const w = world([doc(1)], { purged: () => false });
    expect(await purgeDue(w.deps as never)).toEqual({ processed: 0, failures: 1, overdue: 0 });
  });

  it('STORY-082 AC4 each document is tried once per run: no retry inside a run (the retry is the next night)', async () => {
    const w = world([doc(1)], { gone: () => false });
    await purgeDue(w.deps as never);
    expect(w.calls.filter((c) => c.startsWith('delete'))).toHaveLength(1);
  });

  it('STORY-082 AC4 a list that cannot be read is an error for the caller, with no provider call and no purge', async () => {
    const w = world([doc(1)], { listError: true });
    await expect(purgeDue(w.deps as never)).rejects.toThrow();
    expect(w.calls).toEqual(['list']);
  });
});

describe('STORY-082 AC8 the health check', () => {
  it('STORY-082 AC8 the overdue count is read after the loop, so a document purged in this run is not counted', async () => {
    const w = world([doc(1)], { overdue: 0 });
    await purgeDue(w.deps as never);
    expect(w.calls.at(-1)).toBe('overdue');
  });

  it('STORY-082 AC8 documents still overdue after the run are reported', async () => {
    const w = world([doc(1)], { gone: () => false, overdue: 1 });
    expect(await purgeDue(w.deps as never)).toEqual({ processed: 0, failures: 1, overdue: 1 });
  });

  it('STORY-082 AC8 a health check that cannot be read counts as overdue (the job does not report all well when it cannot tell)', async () => {
    const w = world([], { overdue: new Error('db down') });
    const r = await purgeDue(w.deps as never);
    expect(r.overdue).toBeGreaterThan(0);
  });

  it.each([
    [{ processed: 3, failures: 0, overdue: 0 }, 200, { processed: 3 }],
    [{ processed: 0, failures: 0, overdue: 0 }, 200, { processed: 0 }],
    [{ processed: 2, failures: 1, overdue: 0 }, 500, { error: 'purge_incomplete', processed: 2, failures: 1, overdue: 0 }],
    [{ processed: 0, failures: 0, overdue: 2 }, 500, { error: 'purge_incomplete', processed: 0, failures: 0, overdue: 2 }],
  ])('STORY-082 AC4, AC8 the answer for %j is %i %j (a red run for the owner to see, a body of whole numbers only)', (outcome, status, body) => {
    expect(purgeResult(outcome)).toEqual({ status, body });
  });
});

describe('STORY-082 AC4 nothing that identifies a document or a person leaves the module', () => {
  it('STORY-082 AC4 log events carry an event code and the allowed non-health fields only, never an id, a key, a hash or an error message', async () => {
    const w = world([doc(1), doc(2), doc(3)], { gone: (d) => d.id.endsWith('01') ? new TypeError('fetch failed for 11111111-1111-1111-1111-11111111aa01') : d.id.endsWith('02') ? false : true, purged: (id) => id.endsWith('03') ? new Error('Rahul Sharma LDL 187') : true });
    await purgeDue(w.deps as never);
    expect(w.logs.length).toBeGreaterThan(0);
    for (const l of w.logs) {
      expect(l.event).toMatch(/^[a-z][a-z0-9_.]{0,63}$/);
      for (const k of Object.keys(l.fields)) expect(LOG_FIELDS, `field ${k}`).toContain(k);
      if ('errorCode' in l.fields) expect(l.fields.errorCode).toMatch(/^[a-z0-9_]{1,64}$/);
    }
    const text = JSON.stringify(w.logs);
    for (const d of [doc(1), doc(2), doc(3)]) { expect(text).not.toContain(d.id); expect(text).not.toContain(d.object_key); }
    expect(text).not.toContain('Rahul');
    expect(text).not.toContain('fetch failed');
  });

  it('STORY-082 AC4 the failure count reaches the log as a count', async () => {
    const w = world([doc(1), doc(2)], { gone: () => false });
    await purgeDue(w.deps as never);
    expect(w.logs.some((l) => l.fields.count === 2 || l.fields.count === 1)).toBe(true);
    const counts = w.logs.map((l) => l.fields.count).filter((c) => typeof c === 'number');
    expect(counts).toContain(2);
  });

  it('STORY-082 AC4 the module prints nothing of its own', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    await purgeDue(world([doc(1), doc(2)], { gone: () => false }).deps as never);
    expect(spies.flatMap((s) => s.mock.calls)).toEqual([]);
  });

  it('STORY-082 AC4 an error thrown from the database or the provider does not escape with its message when it is a per-document failure', async () => {
    const w = world([doc(1)], { gone: () => new Error('Rahul Sharma LDL 187') });
    await expect(purgeDue(w.deps as never)).resolves.toEqual({ processed: 0, failures: 1, overdue: 0 });
  });
});
