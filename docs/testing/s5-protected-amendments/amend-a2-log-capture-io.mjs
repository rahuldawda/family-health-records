#!/usr/bin/env node
// Amendment to a PROTECTED test (S5-A2 golden log capture, STORY-096 AC-3), on security's two Lows. Apply under a lift.
//  1. fetch and WebSocket are stubbed to throw during the run (any network I/O fails the test, and the attempt is counted, so a try/catch
//     inside the code under test cannot hide it).
//  2. a comment on the strict JSON-lines test: values under 4 characters (182) are caught only there, so it must never accept free-text lines.
//
//   node docs/testing/s5-protected-amendments/amend-a2-log-capture-io.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a2-log-capture-io.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'packages/core/test/golden/STORY-096.log-capture.test.ts';

const edits = [
  ['const spies: { mockRestore(): void }[] = [];\nlet ran = 0;\n',
   "const spies: { mockRestore(): void }[] = [];\nconst ioAttempts: string[] = [];\nlet ran = 0;\n"],
  ["  for (const fx of digitalFixtures()) {\n    const pages = await textLayer(fx);",
   "  // no network I/O during the run: any fetch or WebSocket use throws, and is also counted so that a catch in the code under test cannot hide it\n" +
   "  vi.stubGlobal('fetch', () => { ioAttempts.push('fetch'); throw new Error('network I/O in the golden run'); });\n" +
   "  vi.stubGlobal('WebSocket', class { constructor() { ioAttempts.push('WebSocket'); throw new Error('network I/O in the golden run'); } });\n" +
   "  for (const fx of digitalFixtures()) {\n    const pages = await textLayer(fx);"],
  ["afterAll(() => { for (const s of spies) s.mockRestore(); });",
   "afterAll(() => { for (const s of spies) s.mockRestore(); vi.unstubAllGlobals(); });"],
  ["  it('STORY-096 AC-3 nothing captured contains",
   "  it('STORY-096 AC-3 the run made no network call (fetch and WebSocket were stubbed to throw)', () => {\n    expect(ioAttempts).toEqual([]);\n  });\n\n  it('STORY-096 AC-3 nothing captured contains"],
  ["  it('STORY-096 AC-3 whatever was logged is an event code with the allowed fields only, one JSON line each (the logger of STORY-096 AC-2)', () => {\n",
   "  it('STORY-096 AC-3 whatever was logged is an event code with the allowed fields only, one JSON line each (the logger of STORY-096 AC-2)', () => {\n" +
   "    // KEEP THIS STRICT: the leak search above skips strings under 4 characters (a value such as 182), so this test is the only thing that catches them.\n" +
   "    // It must never be loosened to accept free-text lines: every captured line is a JSON event with the allowed fields, or the test fails.\n"],
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const [old] of edits) {
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${old.slice(0, 60)}. Nothing was changed.\n`); process.exit(1); }
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [old, neu] of edits) text = text.replace(old, () => neu);
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
