// STORY-122 (less text): two Android flows that CI run 53234645333 showed.
// 1. STORY-085: the page without an invite says "Ask your family for an invite link." with its full stop. Maestro matches the whole
//    text, so the old words are not found. Same check, new words.
// 2. STORY-025: the line "Showing all N reports." is no longer drawn, it is only spoken (row R11 of the approved list: "Keep it as a
//    spoken announcement"). `assertVisible` can't see a line that is not drawn. That it is there and what it says is now checked by
//    apps/mobile/test/STORY-058.dev-everyone-notice.test.ts (new test by the qa-lead). The flow still checks the title and "Go to year".
//   node docs/testing/s5-protected-amendments/amend-122-phone-flows.mjs --check
//   node docs/testing/s5-protected-amendments/amend-122-phone-flows.mjs
import fs from 'node:fs';

const EDITS = [
  ['e2e/mobile/STORY-085-google-signin.yaml', 'text: "Ask your family for an invite link"', 'text: "Ask your family for an invite link."'],
  ['e2e/mobile/STORY-085-google-signin.yaml', '- assertVisible: "Ask your family for an invite link"', '- assertVisible: "Ask your family for an invite link."'],
  ['e2e/mobile/STORY-025-timeline.yaml', '- assertVisible:\n    id: reports-count\n- tapOn:\n    id: reports-go-year\n', '- tapOn:\n    id: reports-go-year\n'],
];

const texts = new Map();
for (const [file, from, to] of EDITS) {
  const text = texts.get(file) ?? fs.readFileSync(file, 'utf8');
  const found = text.split(from).length - 1;
  if (found !== 1) { process.stderr.write(`${file}: expected the old text once, found ${found}: ${from.split('\n')[0]}\n`); process.exit(1); }
  texts.set(file, text.replace(from, to));
}
if (process.argv.includes('--check')) { process.stdout.write(`ok: ${EDITS.length} old texts, each found exactly once\n`); process.exit(0); }
for (const [file, text] of texts) { fs.writeFileSync(file, text); process.stdout.write(`amended ${file}\n`); }
