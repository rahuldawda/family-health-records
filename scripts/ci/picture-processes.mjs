// STORY-126: what the watcher on the emulator (watch-picture-process.sh) saw of the isolated service, put into the engines report as `pictures.processes`, where check-pictures.mjs reads it.
//   node scripts/ci/picture-processes.mjs --log <watcher lines> --report <engines-report.json>
// An isolated process has a user of its own kind, `u0_i<n>`; the app itself is `u0_a<n>`. Numbers and process names only.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ISOLATED = /^u\d+_a?i\d+$/;

export function summarise(text) {
  const looks = [];
  for (const line of text.replaceAll('\r', '').split('\n')) {
    const m = /^(pictures [a-z]+)\|([\d.]+)\|(\d+)\|(.*)$/.exec(line); if (!m) continue;
    const service = m[4].split(';').filter(Boolean).map((p) => p.split(' ')).filter(([user]) => ISOLATED.test(user)).map(([, pid, peak, ...name]) => ({ pid: Number(pid), peakKb: Number(peak), name: name.join(' ') }));
    looks.push({ stage: m[1], atMs: Math.round(Number(m[2]) * 1000), files: Number(m[3]), service });
  }
  const during = (stage) => looks.filter((l) => l.stage === stage); const most = (list) => list.reduce((a, b) => Math.max(a, b), 0);
  const peakMb = (stage) => Math.round(most(during(stage).flatMap((l) => l.service.map((s) => s.peakKb))) / 102.4) / 10;
  const gone = during('pictures gone'); const cancel = during('pictures cancel');
  const after = during('pictures wait'); const still = after.filter((l) => l.service.length > 0);
  return {
    looksWhileCancelling: cancel.length, serviceSeenWhileCancelling: cancel.filter((l) => l.service.length > 0).length, filesWhileCancelling: most(cancel.map((l) => l.files)),
    looksAfterCancel: gone.length, serviceLeftAfterCancel: most(gone.map((l) => l.service.length)), filesLeftAfterCancel: most(gone.map((l) => l.files)),
    /** From the first look after the answer to Cancel to the last one that still saw the process. */
    serviceLingeredMs: still.length ? still.at(-1).atMs - after[0].atMs : 0,
    names: [...new Set(looks.flatMap((l) => l.service.map((s) => s.name)))].sort(), processes: new Set(looks.flatMap((l) => l.service.map((s) => s.pid))).size,
    peakMb: { good: peakMb('pictures good'), slow: peakMb('pictures slow') },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const log = arg('--log'); const file = arg('--report');
  if (!log || !file) { console.error('usage: node scripts/ci/picture-processes.mjs --log <file> --report <file>'); process.exit(1); }
  const report = JSON.parse(readFileSync(file, 'utf8'));
  if (!report.pictures) { console.error('picture-processes: the report has no pictures part'); process.exit(1); }
  report.pictures.processes = summarise(readFileSync(log, 'utf8'));
  writeFileSync(file, JSON.stringify(report)); console.log(`picture-processes: ${JSON.stringify(report.pictures.processes)}`);
}
