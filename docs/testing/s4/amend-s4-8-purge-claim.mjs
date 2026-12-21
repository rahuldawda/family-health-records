#!/usr/bin/env node
// Amendment to PROTECTED S4-8 tests (qa-lead, 20 Dec 2026): the purge claims a document before it deletes the object (security review of #44, L1 follow-up). New job order:
//   claim (public.claim_for_purge) -> delete the object -> purge_document, which now acts only on a `purging` row. A lost claim sends no DELETE; a failed delete or purge leaves the row `purging`,
//   listed and counted as overdue, and is retried the next night.
// 1. STORY-082.purge-sequence.int.test.ts: the fake gets a `claim` step; every call trace gains its `claim:NN`; the case "purge says false although the object was deleted ... neither" is replaced by
//    the cases of the review (claim lost, delete failed and retried, purge errored and retried) and one for a claim that throws.
// 2. STORY-082_purge.test.sql: the three purges that expect true are preceded by the claim the job makes (the claim function itself is tested in STORY-082_purge_claim.test.sql).
//
//   node docs/testing/s4/amend-s4-8-purge-claim.mjs --check
//   node docs/testing/s4/amend-s4-8-purge-claim.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const OLD_PURGE_FALSE = `  it('STORY-082 AC4 the purge says false although the object was deleted (restored in the last instant): not processed, not a failure', async () => {
    const w = world([doc(1)], { purged: () => false });
    expect(await purgeDue(w.deps as never)).toEqual({ processed: 0, failures: 0, overdue: 0 });
  });
`;
const NEW_CASES = `  it('STORY-082 AC4 the claim is lost (a restore won the row): no provider DELETE is sent, no purge is called, and the document counts as neither processed nor failed; the others go on', async () => {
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
`;

const jobs = [
  { file: 'backend/supabase/functions/tests/STORY-082.purge-sequence.int.test.ts', edits: [
    ["function world(due: Due[], o: { gone?: (d: Due) => boolean | Error; purged?: (id: string) => boolean | Error;",
     "function world(due: Due[], o: { claimed?: (id: string) => boolean | Error; gone?: (d: Due) => boolean | Error; purged?: (id: string) => boolean | Error;"],
    ["    deleteObject: async (provider: string, key: string) => {\n      const d = due.find",
     "    claim: async (id: string) => {\n      calls.push(`claim:${id.slice(-2)}`);\n      const r = o.claimed ? o.claimed(id) : true;\n      if (r instanceof Error) throw r;\n      return r;\n    },\n    deleteObject: async (provider: string, key: string) => {\n      const d = due.find"],
    ["['list', 'delete:r2:01', 'purge:01', 'delete:b2:02', 'purge:02', 'overdue']", "['list', 'claim:01', 'delete:r2:01', 'purge:01', 'claim:02', 'delete:b2:02', 'purge:02', 'overdue']"],
    ["['list', 'delete:r2:01', 'purge:01', 'delete:r2:02', 'delete:r2:03', 'purge:03', 'overdue']", "['list', 'claim:01', 'delete:r2:01', 'purge:01', 'claim:02', 'delete:r2:02', 'claim:03', 'delete:r2:03', 'purge:03', 'overdue']"],
    ["['list', 'delete:r2:01', 'delete:r2:02', 'purge:02', 'overdue']", "['list', 'claim:01', 'delete:r2:01', 'claim:02', 'delete:r2:02', 'purge:02', 'overdue']"],
    ["['list', 'delete:r2:01', 'purge:01', 'delete:r2:02', 'purge:02', 'overdue']", "['list', 'claim:01', 'delete:r2:01', 'purge:01', 'claim:02', 'delete:r2:02', 'purge:02', 'overdue']"],
    [OLD_PURGE_FALSE, NEW_CASES],
  ] },
  { file: 'backend/supabase/tests/STORY-082_purge.test.sql', edits: [
    ["create function pg_temp.exists_doc(p_doc text) returns int language sql as $f$ select count(*)::int from public.documents where id = pg_temp.id(p_doc) $f$;",
     "create function pg_temp.exists_doc(p_doc text) returns int language sql as $f$ select count(*)::int from public.documents where id = pg_temp.id(p_doc) $f$;\n"
     + "-- claims a document the way the job does before it deletes the object: the purge acts only on a claimed (purging) row. The claim itself is tested in STORY-082_purge_claim.test.sql.\n"
     + "create function pg_temp.claim_job(p_doc text) returns void language plpgsql as $f$ begin set local role service_role; perform public.claim_for_purge(pg_temp.id(p_doc)); reset role; perform set_config('request.jwt.claims', '', true); end $f$;"],
    ["select is(pg_temp.purge('d2'), 'true'", "select pg_temp.claim_job('d2');\nselect is(pg_temp.purge('d2'), 'true'"],
    ["select is(pg_temp.purge('d5'), 'true'", "select pg_temp.claim_job('d5');\nselect is(pg_temp.purge('d5'), 'true'"],
    ["select is(pg_temp.purge('d6'), 'true'", "select pg_temp.claim_job('d6');\nselect is(pg_temp.purge('d6'), 'true'"],
  ] },
];

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = text.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 70)}`); }
  return text;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.replace(old, () => neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
