// STORY-111, STORY-122: the install guide says "Calm", the name the choice has in the app since the shorter texts
// ("Calm (simple, large)" before). Only that quoted name changes; the sentence around it is asserted as before.
//   node docs/testing/s5-protected-amendments/amend-111-calm-name.mjs --check
//   node docs/testing/s5-protected-amendments/amend-111-calm-name.mjs
import fs from 'node:fs';

const FILE = 'ops/test/STORY-111.install-guide.test.ts';
const OLD = `'"Calm (simple, large)" has large writing and three big buttons.`;
const NEW = `'"Calm" has large writing and three big buttons.`;

const text = fs.readFileSync(FILE, 'utf8');
const found = text.split(OLD).length - 1;
if (found !== 1) { process.stderr.write(`${FILE}: expected the old text once, found ${found}\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: 1 old text found exactly once\n'); process.exit(0); }
fs.writeFileSync(FILE, text.replace(OLD, NEW));
process.stdout.write(`amended ${FILE}\n`);
