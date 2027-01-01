#!/usr/bin/env node
// Amendment for STORY-089 (mobile unit): test isolation only, no assertion is changed or removed.
// On a busy machine the first import of the update check took longer than the 5 s of the test "on start and on return to the front". The abandoned test went on, and its late request was
// counted by the test "after a failed check only a change ..." ("2 to be 1"). Now the modules are read once before the tests, and a test that is over stops at its next step.
//
//   node docs/testing/s5-protected-amendments/amend-s089-own-requests.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s089-own-requests.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const FILE = 'apps/mobile/test/STORY-089.update-wiring.test.ts';
const EDITS = [
  ["import { beforeEach, describe, expect, it, vi } from 'vitest';", "import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';"],
  ["beforeEach(() => { native.version = '2.3.4'; native.missing = false; });\n", `// The first read of the modules is slow on a busy machine, so it does not count in a test's time; every test still gets modules of its own.
beforeAll(async () => { await import('../src/update/useUpdateCheck.ts'); vi.resetModules(); }, 60_000);
beforeEach(() => { native.version = '2.3.4'; native.missing = false; });
`],
  ["with one request a day, as the installed version', async () => {", "with one request a day, as the installed version', async ({ signal }) => {"],
  [`    const { updateStore } = await import('../src/update/store.ts');
    useUpdateCheck();
    const stop = native.effects.at(-1)!() as () => void;
    await vi.waitFor(`, `    const { updateStore } = await import('../src/update/store.ts');
    signal.throwIfAborted(); // out of time: a late request would be counted by another test
    useUpdateCheck();
    const stop = native.effects.at(-1)!() as () => void;
    await vi.waitFor(`],
  ["asks again, not every event', async () => {", "asks again, not every event', async ({ signal }) => {"],
  [`    const { useUpdateCheck } = await import('../src/update/useUpdateCheck.ts');
    useUpdateCheck();
    const stop = native.effects.at(-1)!() as () => void;
    const settle`, `    const { useUpdateCheck } = await import('../src/update/useUpdateCheck.ts');
    signal.throwIfAborted();
    useUpdateCheck();
    const stop = native.effects.at(-1)!() as () => void;
    const settle`],
];

let text = readFileSync(resolve(root, FILE), 'utf8');
if (text.includes('signal.throwIfAborted();')) { process.stdout.write('already applied\n'); process.exit(0); }
for (const [from, to] of EDITS) {
  const found = text.split(from).length - 1;
  if (found !== 1) { process.stderr.write(`${FILE}: expected once, found ${found} times: ${from.slice(0, 80)}\n`); process.exit(1); }
  text = text.replace(from, () => to);
}
if (!check) writeFileSync(resolve(root, FILE), text);
process.stdout.write(`${check ? 'would change' : 'changed'} ${FILE}\n`);
