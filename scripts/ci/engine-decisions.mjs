// S5-A5 gate 3 (D4a H2): what the WEB code decides for the fixtures the emulator self-test also runs. check-engines-report compares the emulator's answers to this file.
//   node scripts/ci/engine-decisions.mjs [--out <file>]     writes (or prints) { fixtures: { <name>: { decision, reason, pageCount, pageKeys } } }
// The web code is the SR-40 strip of @fhr/core in Node, with PDF.js as the engine, as in the product. `pageKeys` of an accepted file: the sorted union of the keys of the kept page dictionaries of the output (pdf-lib).
// Codes and numbers only; no text of any file. Same input, same output: no clock, no randomness.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripActiveContent } from '../../packages/core/src/pdf/index.ts';
import { view } from '../../packages/core/test/helpers/pdf-scan.ts';
import { FIXTURES } from './engine-fixtures.mjs';

const core = createRequire(new URL('../../packages/core/package.json', import.meta.url));
const { PDFDocument } = core('@cantoo/pdf-lib');

const inspect = async (bytes) => { const v = await view(bytes); return { pageCount: v.pageCount, pageTexts: v.pageTexts, hasJSActions: v.hasJSActions, attachments: v.attachments }; };

export async function pageKeysOf(bytes) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false });
  const keys = new Set();
  for (const page of doc.getPages()) for (const [k] of page.node.dict.entries()) keys.add(k.decodeText());
  return [...keys].sort();
}

export async function decisions() {
  const fixtures = {};
  for (const [name, f] of Object.entries(FIXTURES)) {
    const r = await stripActiveContent(f.make(), { inspect, keepPages: f.keepPages });
    fixtures[name] = r.ok
      ? { decision: 'accept', reason: null, pageCount: r.pageCount, pageKeys: await pageKeysOf(r.bytes) }
      : { decision: 'refuse', reason: r.reason, pageCount: 0, pageKeys: [] };
  }
  return { fixtures };
}

async function main(argv) {
  const i = argv.indexOf('--out'); const out = i >= 0 ? argv[i + 1] : undefined;
  const text = `${JSON.stringify(await decisions(), null, 2)}\n`;
  if (out) writeFileSync(resolve(out), text); else process.stdout.write(text);
  return 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
