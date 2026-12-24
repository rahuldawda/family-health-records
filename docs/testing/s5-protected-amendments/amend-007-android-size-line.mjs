// Amendment (qa-lead): the STORY-007 Android page-removal flow, the size line.
// 6ddb5925 (STORY-006): when both sizes read the same, the review says "File size: N KB. It stays about the same." instead of "Made smaller: N KB to N KB.".
// The flow's fixture (fx18, 6188 bytes, one blank page removed) reads 6 KB before and after, so the flow's "upload-made-smaller" is stale. The exact line is pinned.
//   node docs/testing/s5-protected-amendments/amend-007-android-size-line.mjs --check   (says whether it applies)
//   ...         (applies)
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'e2e/mobile/STORY-007-page-removal.yaml';
const from = `# removing pages makes the file smaller: the review says so (the qa-lead's condition for the sizes expectation of STORY-006)
- assertVisible:
    id: upload-made-smaller
`;
const to = `# the sizes line (STORY-006): this small file reads 6 KB before and after the blank page goes, so the review says it stays about the same, never "Made smaller: 6 KB to 6 KB."
- assertVisible:
    id: upload-same-size
    text: "File size: 6 KB\\\\. It stays about the same\\\\."
- assertNotVisible:
    id: upload-made-smaller
- assertNotVisible:
    id: upload-not-optimised
`;

const text = readFileSync(file, 'utf8');
const found = text.split(from).length - 1;
if (found !== 1) {
  process.stderr.write(`${file}: expected 1 of the size assertion, found ${found}. Nothing was changed.\n`);
  process.exit(1);
}
if (process.argv.includes('--check')) process.stdout.write('OK: the amendment applies. Nothing was changed.\n');
else {
  writeFileSync(file, text.replace(from, () => to));
  process.stdout.write(`Wrote ${file}\n`);
}
