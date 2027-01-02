#!/usr/bin/env node
// STORY-108 AC4, STORY-122 AC6: the integration test of "the device on and the server off" looks for the line 'waiting' on "Saved". Since STORY-122 one line, 'allWaiting', stands in place of 'read' and 'waiting'
// when every value waits and the report has a date: "The app read 12 values. Check them to see them in Trends." It claims nothing about Trends, so it is the right line here.
// The assertion gets stronger: exactly that one line, with the number that is stored. Unchanged: every value is stored as waiting and listed in "Values to check", no chart reads one, no line says one is in Trends.
// The test is not on the protected list. It is changed by a script because the edit itself was refused to the developer's agent; the team lead applies it.
//
//   node docs/testing/s5-protected-amendments/amend-108-all-waiting.mjs --check
//   node docs/testing/s5-protected-amendments/amend-108-all-waiting.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'backend/supabase/functions/tests/STORY-108.server-off.int.test.ts';
const path = resolve(import.meta.dirname, '../../..', file);
const old = `    const kinds = valueLines({ kind: 'pdf', values: r.values }).map((l) => l.kind);
    expect(kinds).toContain('waiting');
`;
const next = `    const lines = valueLines({ kind: 'pdf', values: r.values });
    // one line says that all of them wait, with the number that is stored; it stands in place of "read" and "waiting" (STORY-122)
    expect(lines.filter((l) => ['allWaiting', 'waiting', 'read'].includes(l.kind))).toEqual([expect.objectContaining({ kind: 'allWaiting', count: stored.length })]);
    const kinds = lines.map((l) => l.kind);
`;
const text = readFileSync(path, 'utf8');
const found = text.split(old).length - 1;
if (found !== 1) { process.stderr.write(`${file}: expected the old text once, found ${found}. Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: 1 file, 1 edit, the old text is found once\n'); process.exit(0); }
writeFileSync(path, text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
