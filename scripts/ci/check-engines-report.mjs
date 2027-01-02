// S5-A5 merge gate 3 (ADR-010 D3, D4, D4a): checks the report the engine self-test wrote on the CI emulator (release build, Hermes) against the decisions of the web code and the thresholds.
//   node scripts/ci/check-engines-report.mjs --report <engines-report.json> --expected <web-decisions.json> --thresholds <hermes-thresholds.json> [--allow-provisional]
// Exit 0 or 1. Every failure is printed with its gate: smoke, H1, H2, H3, H4, H5, pictures (STORY-126, check-pictures.mjs), confirm. H3 and H4 must be CONFIRMED in the thresholds file (by, on, firstRun) unless --allow-provisional is given.
// The output says the numbers are from an emulator. It prints fixture names, codes and numbers only: never a path, never content.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPictures } from './check-pictures.mjs';

const SECTIONS = ['smoke', 'h1', 'fixtures', 'timing', 'memory', 'caps', 'pictures'];
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const sameList = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);

export function checkReport(report, expected, thr, { allowProvisional = false } = {}) {
  const fail = []; const notes = [];
  const f = (gate, msg) => fail.push(`${gate}: ${msg}`);
  const rt = report.runtime ?? {};

  // smoke: the isolated service on the emulator
  if (!Array.isArray(report.smoke) || report.smoke.length === 0) f('smoke', 'no ABI was smoke tested');
  else {
    for (const s of report.smoke) {
      const t = `ABI ${s.abi}`;
      if (s.serviceStarted !== true) f('smoke', `${t}: the isolated service did not start`);
      if (s.isolated !== true) f('smoke', `${t}: the service did not run in an isolated process`);
      if (!(num(s.pageCount) && s.pageCount > 0)) f('smoke', `${t}: no page count`);
      if (s.firstPageText !== true) f('smoke', `${t}: no text from the first page`);
      if (s.rasterised !== true) f('smoke', `${t}: the first page was not rasterised`);
      if (s.freshProcessPerCall !== true) f('smoke', `${t}: fresh process per call not shown (missing, false or not a boolean) (ADR-010 D3.2: one process per call)`);
    }
    if (!report.smoke.some((s) => s.abi === 'x86_64')) f('smoke', 'x86_64 (the emulator ABI) is not among the smoke tested ABIs');
  }

  // H1: pdf-lib loads in Hermes, in the release build
  const h1 = report.h1 ?? {}; const allowed = Array.isArray(thr.allowedShims) ? thr.allowedShims : [];
  if (rt.engine !== 'hermes') f('H1', `the engine is ${JSON.stringify(rt.engine)}, not hermes`);
  if (rt.build !== 'release') f('H1', `the build is ${JSON.stringify(rt.build)}, not release`);
  if (h1.loaded !== true) f('H1', 'pdf-lib did not load');
  if (h1.error) f('H1', `error while loading: ${String(h1.error).slice(0, 120)}`);
  const shims = Array.isArray(h1.shims) ? h1.shims : []; const missing = Array.isArray(h1.missingGlobals) ? h1.missingGlobals : [];
  for (const g of missing) if (!shims.includes(g) || !allowed.includes(g)) f('H1', `global ${g} is missing and no allowed shim covers it`);
  for (const s of shims) if (!allowed.includes(s)) f('H1', `shim ${s} is not on the allowed list`);

  // H2: the same decisions as the web code
  const byName = new Map((report.fixtures ?? []).map((x) => [x.name, x]));
  for (const [name, want] of Object.entries(expected.fixtures ?? {})) {
    const got = byName.get(name);
    if (!got) { f('H2', `fixture ${name} is missing from the report`); continue; }
    if (got.decision !== want.decision) { f('H2', `fixture ${name}: ${got.decision} on Android, ${want.decision} on the web`); continue; }
    if (want.decision === 'refuse' && want.reason !== undefined && got.reason !== want.reason) { f('H2', `fixture ${name}: refused as ${got.reason} here and ${want.reason} on the web (the reason must be the web's)`); continue; }
    if (want.decision === 'accept') {
      if (want.pageCount !== undefined && got.pageCount !== want.pageCount) f('H2', `fixture ${name}: ${got.pageCount} pages, the web keeps ${want.pageCount}`);
      if (want.pageKeys !== undefined && !sameList(got.pageKeys, want.pageKeys)) f('H2', `fixture ${name}: page keys differ from the web's`);
    }
  }
  for (const x of report.fixtures ?? []) if (x.decision === 'accept') {
    if (Array.isArray(x.forbiddenNames) && x.forbiddenNames.length) f('H2', `fixture ${x.name}: the output holds forbidden name(s) ${x.forbiddenNames.join(', ')}`);
    if (x.canaryPresent !== false) f('H2', `fixture ${x.name}: the removed-page canary is present or was not checked`);
  }

  // H3, H4, H5 against the thresholds
  const t = report.timing ?? {}; const m = report.memory ?? {};
  if (!num(t.fivePageMs) || t.fivePageMs > thr.h3?.fivePageMs) f('H3', `5-page strip took ${t.fivePageMs} ms, limit ${thr.h3?.fivePageMs} ms (emulator)`);
  if (!num(t.twoHundredPageMs) || t.twoHundredPageMs > thr.h3?.twoHundredPageMs) f('H3', `200-page strip took ${t.twoHundredPageMs} ms, limit ${thr.h3?.twoHundredPageMs} ms (emulator)`);
  if (!num(t.capFiresMs) || !num(t.twoHundredPageMs) || t.capFiresMs > t.twoHundredPageMs * 2) f('H3', `the time cap fired after ${t.capFiresMs} ms, it must fire within twice the 200-page time (${t.twoHundredPageMs} ms)`);
  if (t.anr !== false) f('H3', 'an ANR or a watchdog kill happened, or was not recorded');
  const maxBlock = thr.h3?.maxJsBlockMs;
  if (!num(maxBlock)) f('H3', 'no longest JS-thread block limit (h3.maxJsBlockMs) in the thresholds');
  else {
    const tooLong = (v) => !num(v) || v > maxBlock;
    if (tooLong(t.longestJsBlockMs)) f('H3', `longest JS-thread block ${t.longestJsBlockMs} ms in the run, limit ${maxBlock} ms (emulator): the app looks frozen`);
    for (const x of report.fixtures ?? []) if (tooLong(x.longestJsBlockMs)) f('H3', `fixture ${x.name}: longest JS-thread block ${x.longestJsBlockMs} ms, limit ${maxBlock} ms (emulator): the app looks frozen`);
    for (const c of Array.isArray(report.caps) ? report.caps : []) if (tooLong(c.longestJsBlockMs)) f('H3', `cap case ${c.name}: longest JS-thread block ${c.longestJsBlockMs} ms, limit ${maxBlock} ms (emulator): the app looks frozen`);
  }
  if (m.oom !== false) f('H4', 'out of memory happened, or was not recorded');
  if (m.lowMemoryKill !== false) f('H4', 'a low-memory kill happened, or was not recorded');
  if (!num(m.capFilePssIncreaseMb) || m.capFilePssIncreaseMb > thr.h4?.maxPssIncreaseMb) f('H4', `PSS rose by ${m.capFilePssIncreaseMb} MB at the cap-size file, limit ${thr.h4?.maxPssIncreaseMb} MB (emulator)`);
  const runs = m.capFilePssRunsMb;
  if (!Array.isArray(runs) || runs.length !== 3 || !runs.every(num)) f('H4', 'the three settled PSS runs (memory.capFilePssRunsMb) are missing, not three, or not numbers');
  else if (m.capFilePssIncreaseMb !== [...runs].sort((a, b) => a - b)[1]) f('H4', `the reported PSS increase ${m.capFilePssIncreaseMb} MB is not the median of its three runs (${runs.join(', ')} MB)`);
  const caps = Array.isArray(report.caps) ? report.caps : [];
  for (const need of ['flate-bomb', 'many-objects']) if (!caps.some((c) => c.name === need)) f('H5', `cap case ${need} is missing from the report`);
  for (const c of caps) {
    if (c.refused !== true) f('H5', `cap case ${c.name}: not refused`);
    if (c.appAlive !== true) f('H5', `cap case ${c.name}: the app did not stay alive`);
    if (c.stored !== false) f('H5', `cap case ${c.name}: something was stored`);
    if (!num(c.ms) || c.ms > thr.h5?.maxMs) f('H5', `cap case ${c.name}: took ${c.ms} ms, limit ${thr.h5?.maxMs} ms`);
  }

  // STORY-126: a good, a damaged and a cancelled picture through Android's own decoder and encoder
  const pictures = checkPictures(report.pictures, thr.h3?.maxJsBlockMs);
  for (const m of pictures.fail) f('pictures', m);
  for (const m of pictures.notes) notes.push(`pictures: ${m}`);

  // the thresholds are confirmed from a CI run, with who, when and which run
  const c = thr.confirmed ?? {};
  const okText = (s) => typeof s === 'string' && s.trim() !== '';
  const okDate = typeof c.on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.on) && !Number.isNaN(Date.parse(c.on));
  const confirmed = c.h3 === true && c.h4 === true && okText(c.by) && okDate && okText(c.firstRun);
  if (!confirmed) {
    if (allowProvisional) notes.push('note: the H3 and H4 thresholds are provisional (not confirmed from a CI run); this run does not satisfy the merge gate');
    else f('confirm', 'the H3 and H4 thresholds are not confirmed (hermes-thresholds.json needs confirmed.h3 and confirmed.h4 true, and by, on, firstRun)');
  }
  return { fail, notes, device: rt.device ?? 'unknown', abi: rt.abi ?? 'unknown' };
}

function main(argv) {
  const o = {}; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--allow-provisional') o.allowProvisional = true; else if (a.startsWith('--')) { o[a.slice(2)] = argv[i + 1]; i++; } }
  if (!o.report || !o.expected || !o.thresholds) { console.error('usage: node scripts/ci/check-engines-report.mjs --report <file> --expected <file> --thresholds <file> [--allow-provisional]'); return 1; }
  const read = (p, what) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { console.error(`check-engines-report: the ${what} file cannot be read as JSON`); return null; } };
  const report = read(o.report, 'report'); const expected = read(o.expected, 'expected'); const thr = read(o.thresholds, 'thresholds');
  if (!report || !expected || !thr) return 1;
  for (const s of SECTIONS) if (report[s] === undefined || report[s] === null) { console.error(`check-engines-report: the report has no ${s} section`); return 1; }
  const r = checkReport(report, expected, thr, { allowProvisional: o.allowProvisional === true });
  for (const m of r.fail) console.error(`check-engines-report: ${m}`);
  for (const m of r.notes) console.log(`check-engines-report: ${m}`);
  console.log(`check-engines-report: ${r.fail.length === 0 ? 'passed' : `${r.fail.length} failure(s)`}; the numbers come from ${r.device === 'emulator' ? 'an emulator' : `a ${r.device} (not an emulator)`}, ABI ${r.abi}, and are not phone numbers`);
  return r.fail.length === 0 ? 0 : 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
