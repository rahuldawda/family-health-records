// STORY-102, STORY-132: puts back the line of main. The developer had added a third exception here directly, by mistake, and
// reported it. The exception itself is part of amend-s132-new-look, with the guard the qa-lead asked for.
//   node docs/testing/s5-protected-amendments/restore-102-screen-colours.mjs --check
//   node docs/testing/s5-protected-amendments/restore-102-screen-colours.mjs
import fs from 'node:fs';

const FILE = 'apps/mobile/test/STORY-102.dev-screen-colours.test.ts';
const OLD = String.raw`'appearance.tsx': [/useColorScheme/, /palettes\[provided\.palette\]/, /theme \? palettes\[theme\]\[resolved\]/],`;
const NEW = String.raw`'appearance.tsx': [/useColorScheme/, /palettes\[provided\.palette\]/],`;

const text = fs.readFileSync(FILE, 'utf8');
const found = text.split(OLD).length - 1;
if (found !== 1) { console.error(`${FILE}: expected the old text once, found ${found}`); process.exit(1); }
if (process.argv.includes('--check')) { console.log('ok: 1 old text found exactly once'); process.exit(0); }
fs.writeFileSync(FILE, text.replace(OLD, NEW));
console.log(`restored ${FILE}`);
