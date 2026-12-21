#!/usr/bin/env node
// Amendment to a PROTECTED test (backend/supabase/functions/tests/STORY-101.purge-undo-race.int.test.ts), qa-lead, 21 Dec 2026: the case "the one queued first wins" failed once in 427 runs. Cause: the test decided that a call
// was queued behind the held row by COUNTING every backend in the database that waits for a lock; another test's waiter, or the second call starting before the first had reached the queue, made the order wrong.
// Now each call is identified by its own backend pid (select pg_backend_pid() on its connection) and the test waits until THAT backend is reported as waiting for a lock (pg_stat_activity, wait_event_type 'Lock') before the
// next call is started, so the order in the lock queue is the order the test says, with no sleep deciding it. The assertions are unchanged.
//
//   node docs/testing/s4/amend-s4-10-race-deterministic.mjs --check
//   node docs/testing/s4/amend-s4-10-race-deterministic.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/functions/tests/STORY-101.purge-undo-race.int.test.ts';
const edits = [
  [`async function waiting(): Promise<number> {
  const r = await admin.query(\`select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and pid <> pg_backend_pid()\`);
  return r.rows[0].n as number;
}`,
  `/** The backend of this connection (its own pid), so the test can ask about THIS call and not about whoever else waits in the database. */
async function pidOf(c: pg.Client): Promise<number> { return (await c.query('select pg_backend_pid() as p')).rows[0].p as number; }
/** True while that backend is blocked on a lock. */
async function isWaiting(pid: number): Promise<boolean> {
  const r = await admin.query(\`select count(*)::int as n from pg_stat_activity where pid = $1 and wait_event_type = 'Lock'\`, [pid]);
  return (r.rows[0].n as number) === 1;
}`],
  ["  const holder = await connect(); const purger = await connect(); const undoer = await connect();\n  try {",
   "  const holder = await connect(); const purger = await connect(); const undoer = await connect();\n  const purgerPid = await pidOf(purger); const undoerPid = await pidOf(undoer);\n  try {"],
  [`      pP = purge(); await until(async () => (await waiting()) >= 1, 'the purge to wait for the row');
      pU = undo(); let done = false; void pU.then(() => { done = true; });
      await until(async () => done || (await waiting()) >= 2, 'the undo to wait for the row (or to finish: it takes no lock)');`,
   `      pP = purge(); await until(() => isWaiting(purgerPid), 'the purge to wait for the row');
      pU = undo(); let done = false; void pU.then(() => { done = true; });
      await until(async () => done || (await isWaiting(undoerPid)), 'the undo to wait for the row (or to finish: it takes no lock)');`],
  [`      pU = undo(); let done = false; void pU.then(() => { done = true; });
      await until(async () => done || (await waiting()) >= 1, 'the undo to wait for the row (or to finish: it takes no lock)');
      pP = purge(); await until(async () => (await waiting()) >= 1, 'the purge to wait for the row');`,
   `      pU = undo(); let done = false; void pU.then(() => { done = true; });
      await until(async () => done || (await isWaiting(undoerPid)), 'the undo to wait for the row (or to finish: it takes no lock)');
      pP = purge(); await until(() => isWaiting(purgerPid), 'the purge to wait for the row');`],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.filter(([old]) => text.split(old).length - 1 !== 1).map(([old]) => old.slice(0, 60));
if (problems.length) { process.stderr.write(`${file}: not found exactly once: ${problems.join(' | ')}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
let out = text;
for (const [old, neu] of edits) out = out.replace(old, () => neu);
writeFileSync(resolve(root, file), out);
process.stdout.write(`amended ${file}\n`);
