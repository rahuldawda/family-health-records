// The engine self-test of the CI emulator (S5-A5, ADR-010 D4a H1 to H5). E2E build only: the app requires this file from the CI-only link screen behind the E2E flag, so Metro prunes it from every other
// build, and scripts/ci/check-no-standin-in-artefacts.ts fails an artefact that still has it. It runs the isolated PDFium service and the Hermes strip over the synthetic fixtures and writes
// files/engines-report.json: codes, names and numbers only, never text of a file. The shape is documented in scripts/ci/check-engines-report.test.mjs. Every figure is an emulator figure.
import type { AndroidEngines, PrepareResult } from './index.ts';
import { bigFile, manyObjects } from './many-objects.ts';
import { decodeBase64, encodeBase64, encodeBase64Async } from './base64.ts';
import { createNativeEngines, native, nativeDeps, nativeService } from './native.ts';
import { runPictureCheck, type PicturesReport } from './picture-check.ts';
import { timedPrepare } from './timed-prepare.ts';

type Fixture = { b64: string; keepPages?: number[] };
interface FixtureEntry { name: string; decision: 'accept' | 'refuse'; reason: string | null; pageCount: number; pageKeys: string[]; forbiddenNames: string[]; canaryPresent: boolean; longestJsBlockMs: number }
export interface EnginesReport {
  runtime: { engine: string; build: string; device: string; abi: string };
  smoke: { abi: string; serviceStarted: boolean; isolated: boolean; pageCount: number; firstPageText: boolean; rasterised: boolean; freshProcessPerCall: boolean }[];
  h1: { loaded: boolean; error: string | null; missingGlobals: string[]; shims: string[] };
  fixtures: FixtureEntry[];
  timing: { fivePageMs: number | null; twoHundredPageMs: number | null; capFiresMs: number | null; longestJsBlockMs: number; anr: boolean };
  memory: { capFilePssIncreaseMb: number | null; capFilePssRunsMb: number[]; oom: boolean; lowMemoryKill: boolean };
  caps: { name: string; refused: boolean; ms: number; appAlive: boolean; stored: boolean; longestJsBlockMs: number }[];
  /** STORY-126. The CI step adds `processes`, what it saw of the service's process from outside (scripts/ci/picture-processes.mjs). */
  pictures: PicturesReport;
}

const FORBIDDEN = ['JS', 'JavaScript', 'Launch', 'OpenAction', 'EmbeddedFile', 'EmbeddedFiles', 'FileAttachment', 'Filespec', 'AA', 'RichMedia', 'SubmitForm', 'ImportData', 'GoToR', 'Metadata'];
const CANARY = 'CANARY-REMOVED-PAGE';
const latin1 = (b: Uint8Array): string => { const parts: string[] = []; for (let i = 0; i < b.length; i += 16384) parts.push(String.fromCharCode(...b.subarray(i, Math.min(b.length, i + 16384)))); return parts.join(''); };
const decodeNames = (s: string): string => s.replace(/#([0-9a-fA-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
const settle = (ms: number): Promise<void> => new Promise<void>((r) => setTimeout(r, ms));
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// pdf-lib is the strip's own library; the self-test loads it on its own to read the page keys and to report whether it loads at all (H1).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const loadPdfLib = (): { PDFDocument: { load(b: Uint8Array): Promise<{ getPages(): { node: { dict: { entries(): [{ decodeText(): string }, unknown][] } } }[] }> } } => require('@cantoo/pdf-lib');

async function pageKeysOf(bytes: Uint8Array): Promise<string[]> {
  const doc = await loadPdfLib().PDFDocument.load(bytes);
  const keys = new Set<string>();
  for (const page of doc.getPages()) for (const [k] of page.node.dict.entries()) keys.add(k.decodeText());
  return [...keys].sort();
}

/** Longest stretch the JavaScript thread did not run a 50 ms timer: how long a strip blocks it. `lap()` gives the longest since the previous lap (one figure per fixture); `stop()` the longest of the whole run. */
function meterJsBlocks(): { lap(): number; stop(): number } {
  let lapLongest = 0; let all = 0; let last = now();
  const id = setInterval(() => { const t = now(); const gap = Math.max(0, t - last - 50); lapLongest = Math.max(lapLongest, gap); all = Math.max(all, gap); last = t; }, 50);
  return { lap: () => { const v = lapLongest; lapLongest = 0; return Math.round(v); }, stop: () => { clearInterval(id); return Math.round(all); } };
}

/** Where the run is, written to the report file as it goes: if a stage hangs, the CI step prints this file and the stage is known. Stage names and numbers only. */
const mark = (stage: string): Promise<void> => native().writeReport(JSON.stringify({ stage, atMs: Math.round(now()) })).catch(() => undefined);

export async function runSelfTest(): Promise<EnginesReport> {
  await mark('start');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { FIXTURES_B64 } = require('./selftest-fixtures.generated.ts') as { FIXTURES_B64: Record<string, Fixture> };
  const info = await native().deviceInfo();
  await mark('device info read');
  const engines: AndroidEngines = createNativeEngines(60_000);
  // The block that counts is the one while the engines work (each prepare call, and the cap-size file): building a test file or encoding it for the bridge is the test's own setup, not what a person waits for.
  const meter = meterJsBlocks(); const blocksMs: Record<string, number> = {};

  const withFile = async <T>(bytes: Uint8Array, fn: (path: string) => Promise<T>): Promise<T> => {
    const path = await native().createTemp(encodeBase64(bytes));
    try { return await fn(path); } finally { await native().removeTemp(path); }
  };
  const bytesOf = (name: string): Uint8Array => decodeBase64(FIXTURES_B64[name]!.b64);

  await mark('h1');
  // H1: pdf-lib loads in this runtime (the release build, Hermes). A missing global is reported only when the load or a run hit it.
  const h1: EnginesReport['h1'] = { loaded: false, error: null, missingGlobals: [], shims: [] };
  try { const { PDFDocument } = loadPdfLib(); await PDFDocument.load(bytesOf('clean-3')); h1.loaded = true; }
  catch (e) {
    const text = String((e as { message?: unknown } | null)?.message ?? e); h1.error = text.slice(0, 160);
    const m = /([A-Za-z_$][\w$]*) is not defined/.exec(text); if (m) h1.missingGlobals.push(m[1]!);
  }

  await mark('smoke');
  // smoke: the isolated service on this device: starts, is isolated, gives pages and text, renders.
  const smoke: EnginesReport['smoke'][number] = { abi: info.abi, serviceStarted: false, isolated: false, pageCount: 0, firstPageText: false, rasterised: false, freshProcessPerCall: false };
  await withFile(bytesOf('clean-3'), async (path) => {
    try {
      const r = await nativeService().inspect(path); smoke.serviceStarted = true; smoke.pageCount = r.pageCount; smoke.firstPageText = (r.pages[0]?.chars.length ?? 0) > 0;
      const raw = await native().inspect(path); smoke.isolated = raw.isolated;
      // D3.2: one call is one process, because the service ends itself after its reply; measured here with three calls (security review of #74, L-74-4).
      const again = await native().inspect(path); const third = await native().inspect(path);
      smoke.freshProcessPerCall = new Set([raw.pid, again.pid, third.pid]).size === 3 && raw.pid > 0; // the service ends itself after each reply (PdfiumService), so three calls give three processes
      const png = await native().render(path, 0, 600); smoke.rasterised = png.nonBlank && png.width > 0; smoke.isolated = smoke.isolated && png.isolated;
      await native().removeTemp(png.path);
    } catch { /* the entry stays false and the gate says which part */ }
  });

  // H2: the decision of the engines for every fixture of engine-decisions.mjs, with what the output holds.
  const fixtures: FixtureEntry[] = [];
  const run = async (name: string, bytes: Uint8Array, keepPages?: number[], limits?: { timeoutMs?: number }): Promise<{ r: PrepareResult; ms: number }> => {
    const file = { write: (b64: string) => native().createTemp(b64), remove: (path: string) => native().removeTemp(path) };
    const { r, ms, blockMs } = await timedPrepare(meter, file, bytes, (path) => engines.prepare(path, { keepPages, limits }));
    blocksMs[name] = Math.max(blocksMs[name] ?? 0, blockMs); return { r, ms };
  };
  // Test files that are built here are built first and the thread is given a pause, so the gate times only the engines, not the test's own setup (many-objects took 2423 ms with its build inside the timed call).
  const manyObjectsBytes = manyObjects(100_500);
  await settle(300);
  const names = [...Object.keys(FIXTURES_B64).filter((n) => !n.startsWith('timing-') && !n.startsWith('picture-')), 'many-objects'];
  for (const name of names) {
    await mark(`fixture ${name}`);
    const bytes = name === 'many-objects' ? manyObjectsBytes : bytesOf(name);
    const { r } = await run(name, bytes, FIXTURES_B64[name]?.keepPages);
    if (!r.ok) { fixtures.push({ name, decision: 'refuse', reason: r.reason, pageCount: 0, pageKeys: [], forbiddenNames: [], canaryPresent: false, longestJsBlockMs: blocksMs[name] ?? 0 }); continue; }
    const text = decodeNames(latin1(r.bytes));
    const pageKeys = await pageKeysOf(r.bytes).catch(() => ['unreadable_output']);
    fixtures.push({ name, decision: 'accept', reason: null, pageCount: r.pageCount, pageKeys, forbiddenNames: FORBIDDEN.filter((n) => new RegExp(`/${n}(?![A-Za-z0-9_.\\-])`).test(text)), canaryPresent: text.includes(CANARY), longestJsBlockMs: blocksMs[name] ?? 0 });
  }

  await mark('timing');
  // H3: times (the first run is the one reported here; the median of five is for the ADR addendum). The cap is shown by a run whose time limit is a quarter of the 200-page time.
  const five = await run('timing-5', bytesOf('timing-5'));
  const two = await run('timing-200', bytesOf('timing-200'));
  const warm = await run('timing-200', bytesOf('timing-200')); // a second, warm run: the first CI run showed that a limit taken from the cold run can be longer than the warm run, which then simply finishes
  const capLimit = Math.max(50, Math.floor(warm.ms / 4));
  const capRun = await run('timing-200', bytesOf('timing-200'), undefined, { timeoutMs: capLimit });
  const fivePageMs = five.r.ok ? five.ms : null; const twoHundredPageMs = two.r.ok ? two.ms : null;
  const capFiresMs = !capRun.r.ok && capRun.r.reason === 'timeout' ? capRun.ms : null;

  await mark('caps');
  // H5: the cap cases.
  const caps: EnginesReport['caps'] = [];
  for (const name of ['flate-bomb', 'many-objects']) {
    const { r, ms } = await run(name, name === 'many-objects' ? manyObjectsBytes : bytesOf(name));
    caps.push({ name, refused: !r.ok, ms, appAlive: true, stored: r.ok, longestJsBlockMs: blocksMs[name] ?? 0 });
  }

  await mark('memory');
  // H4: peak memory of this process while the cap-size file (24 MB) goes through the strip. The file is built and written before sampling starts; reading it back is part of what is measured.
  const capPath = await native().createTemp(await encodeBase64Async(bigFile(24)));
  await settle(300);
  // H4 on the 24 MB file, repeated three times after a settle each, and the MEDIAN of the three increases is the figure: one run's peak swings with when Hermes collects garbage (+58 to +322 MB on the same code, runs 50741969596 and 50780433472).
  // The three values are in the report too. Each run starts from a quiet process (a pause first), with its own baseline.
  const pssRuns: number[] = []; let oom = false;
  for (let n = 0; n < 3; n++) {
    await settle(1000);
    await native().startMemorySampling();
    meter.lap();
    oom = await engines.prepare(capPath).then((r) => oom || (!r.ok && r.reason === 'too_large'), () => true);
    blocksMs['cap-size-24mb'] = Math.max(blocksMs['cap-size-24mb'] ?? 0, meter.lap());
    const m = await native().stopMemorySampling();
    pssRuns.push(Math.round((m.peakMb - m.baseMb) * 10) / 10);
  }
  const median = [...pssRuns].sort((a, b) => a - b)[1]!;
  await native().removeTemp(capPath);

  // STORY-126: a good, a damaged and a cancelled picture. Last, so the figures above are measured as they always were. It marks its own stages.
  const pictures = await runPictureCheck({
    native: nativeDeps(), bytesOf, meter, mark,
    render: (pdf, width) => withFile(pdf, async (path) => {
      const r = await native().render(path, 0, width);
      try { return { isolated: r.isolated, png: decodeBase64(await native().readFile(r.path)) }; } finally { await native().removeTemp(r.path); }
    }),
  });
  const health = await native().processHealth();

  const report: EnginesReport = {
    runtime: { engine: (globalThis as { HermesInternal?: unknown }).HermesInternal !== undefined ? 'hermes' : 'other', build: __DEV__ ? 'debug' : 'release', device: info.emulator ? 'emulator' : 'device', abi: info.abi },
    smoke: [smoke], h1, fixtures,
    timing: { fivePageMs, twoHundredPageMs, capFiresMs, longestJsBlockMs: (meter.stop(), Math.max(0, ...Object.values(blocksMs))), anr: health.anr },
    memory: { capFilePssIncreaseMb: median, capFilePssRunsMb: pssRuns, oom, lowMemoryKill: health.lowMemory },
    caps, pictures,
  };
  await native().writeReport(JSON.stringify(report));
  return report;
}
