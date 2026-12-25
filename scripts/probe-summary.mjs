// probe only: counts the distinct measurement lines and puts them in annotations
import { readFileSync } from 'node:fs';
const lines = readFileSync(process.argv[2], 'utf8').split('\n');
const seen = new Map();
for (const line of lines) {
  const m = line.match(/PROBE (\S+) (\S+) rep=\d+ (.*)$/);
  if (!m) continue;
  const key = `${m[1]} ${m[2]} ${m[3]}`;
  seen.set(key, (seen.get(key) ?? 0) + 1);
}
const all = [...seen].sort().map(([k, n]) => `x${n} ${k}`);
const results = lines.filter((l) => /^\s+\d+ (passed|failed|flaky)|^\s+(Expected|Received):/.test(l));
const note = (title, text) => console.log(`::notice title=${title}::${text.join('%0A')}`);
note('results', results.slice(0, 30).map((l) => l.trim()));
for (let i = 0; i < all.length && i < 72; i += 8) note(`measurements ${i / 8 + 1}`, all.slice(i, i + 8));
if (all.length > 72) note('truncated', [`${all.length} distinct lines`]);
