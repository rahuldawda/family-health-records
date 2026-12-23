// THROWAWAY REFERENCE
import { readFileSync } from 'node:fs';
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
let r, e, t; try { r = JSON.parse(readFileSync(arg('--report'), 'utf8')); e = JSON.parse(readFileSync(arg('--expected'), 'utf8')); t = JSON.parse(readFileSync(arg('--thresholds'), 'utf8')); } catch { console.error('cannot read the inputs'); process.exit(1); }
for (const k of ['smoke', 'h1', 'fixtures', 'timing', 'memory', 'caps', 'runtime']) if (r[k] === undefined) { console.error(`report has no ${k}`); process.exit(1); }
const f = []; const bad = (g, m) => f.push(`${g}: ${m}`); const note = [];
if (!r.smoke.some((s) => s.abi === 'x86_64')) bad('smoke', 'no x86_64 result');
for (const s of r.smoke) if (!s.serviceStarted || !s.isolated || !(s.pageCount > 0) || !s.firstPageText || !s.rasterised) bad('smoke', `${s.abi} did not pass`);
if (r.runtime.engine !== 'hermes') bad('H1', 'not Hermes'); if (r.runtime.build !== 'release') bad('H1', 'not the release build');
if (!r.h1.loaded || r.h1.error) bad('H1', 'pdf-lib did not load');
for (const g of r.h1.missingGlobals) if (!(r.h1.shims.includes(g) && (t.allowedShims ?? []).includes(g))) bad('H1', `missing global ${g} without an allowed shim`);
for (const s of r.h1.shims) if (!(t.allowedShims ?? []).includes(s)) bad('H1', `shim ${s} is not allowed`);
for (const [name, exp] of Object.entries(e.fixtures)) {
  const x = r.fixtures.find((q) => q.name === name); if (!x) { bad('H2', `${name} is not in the report`); continue; }
  if (x.decision !== exp.decision) { bad('H2', `${name}: ${x.decision}, web says ${exp.decision}`); continue; }
  if (exp.decision === 'accept') { if (x.pageCount !== exp.pageCount) bad('H2', `${name} page count`); if (JSON.stringify(x.pageKeys) !== JSON.stringify(exp.pageKeys)) bad('H2', `${name} page keys`); if (x.forbiddenNames.length) bad('H2', `${name} forbidden names`); if (x.canaryPresent) bad('H2', `${name} canary present`); }
  else if (exp.reason && x.reason !== exp.reason) note.push(`${name}: reason ${x.reason}, web ${exp.reason}`);
}
const tm = r.timing; if (tm.fivePageMs > t.h3.fivePageMs) bad('H3', '5 pages'); if (tm.twoHundredPageMs > t.h3.twoHundredPageMs) bad('H3', '200 pages'); if (tm.capFiresMs > tm.twoHundredPageMs * 2) bad('H3', 'cap'); if (tm.anr) bad('H3', 'ANR');
if (r.memory.oom || r.memory.lowMemoryKill || r.memory.capFilePssIncreaseMb > t.h4.maxPssIncreaseMb) bad('H4', 'memory');
for (const need of ['flate-bomb', 'many-objects']) if (!r.caps.some((c) => c.name === need)) bad('H5', `${need} missing`);
for (const c of r.caps) if (!c.refused || !c.appAlive || c.stored || c.ms > t.h5.maxMs) bad('H5', c.name);
const c = t.confirmed ?? {}; const ok = c.h3 === true && c.h4 === true && c.by && /^\d{4}-\d{2}-\d{2}$/.test(c.on ?? '') && c.firstRun;
if (!ok) { if (process.argv.includes('--allow-provisional')) note.push('H3 and H4 are provisional (not confirmed)'); else bad('H3/H4', 'thresholds are not confirmed: confirm needed (by, on, firstRun)'); }
console.log(`numbers are from an ${r.runtime.device}`); for (const n of note) console.log(`note: ${n}`); for (const m of f) console.log(m); process.exit(f.length ? 1 : 0);
