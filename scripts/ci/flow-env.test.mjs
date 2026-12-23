// A Maestro flow reads ${NAME} from `maestro test -e NAME=value` (or the `env:` of the flow or of the runFlow that calls it). An exported shell variable does NOT reach a flow: it reads "undefined",
// which fails an assertion with a confusing message, or worse, makes an assertNotVisible pass (PR #125, job 158401073209: "undefined values to check"). This test reads the harness and fails when a
// call of a flow does not pass a name the flow uses. Run: node --test scripts/ci/flow-env.test.mjs
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { test } from 'node:test';

const ROOT = resolve(import.meta.dirname, '../..');
const MOBILE = 'e2e/mobile';
const FROM_RUN_FLOW = ['STANDIN_URL']; // run_flow passes it to every flow
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const code = (text) => text.split('\n').filter((l) => !l.trimStart().startsWith('#')).join('\n');

/** The names a flow uses that neither its own `env:` block nor a runFlow `env:` gives, subflows included. */
export function needs(path, load = read, given = new Set()) {
  const body = code(load(path));
  const own = new Set([...(/^env:\n((?:[ \t]+.*\n)+)/m.exec(body)?.[1] ?? '').matchAll(/^\s+([A-Z0-9_]+):/gm)].map((m) => m[1]));
  const known = new Set([...given, ...own]);
  const out = new Set([...body.matchAll(/\$\{([A-Z][A-Z0-9_]*)\}/g)].map((m) => m[1]).filter((n) => !known.has(n)));
  const lines = body.split('\n');
  lines.forEach((line, i) => {
    const sub = /^\s*(?:- runFlow:\s*|file:\s*)([\w./-]+\.yaml)\s*$/.exec(line);
    if (!sub) return;
    const passed = [];
    for (const next of lines.slice(i + 1, i + 12)) {
      if (next.trimStart().startsWith('- ')) break;
      const key = /^\s+([A-Z0-9_]+):/.exec(next);
      if (key) passed.push(key[1]);
    }
    for (const n of needs(posix.join(dirname(path), sub[1]), load, new Set([...known, ...passed]))) out.add(n);
  });
  return out;
}

/** Every call of a named flow in one shell file: { flow, passed }. */
export function calls(script) {
  const text = code(script).replace(/\\\n\s*/g, ' ');
  const envnames = /^ENVNAMES="([^"]*)"/m.exec(text)?.[1].split(/\s+/) ?? [];
  const names = (rest) => [...rest.matchAll(/-e "?([A-Z0-9_]+)=/g)].map((m) => m[1]);
  // arguments kept in a bash array (NAME=(-e ...), spread as "${NAME[@]}") count as passed by the call that spreads them
  const arrays = new Map([...text.matchAll(/\b([A-Z_][A-Z0-9_]*)=\((-e [^)]*)\)/g)].map((m) => [m[1], names(m[2])]));
  const spread = (rest) => [...rest.matchAll(/\$\{([A-Z_][A-Z0-9_]*)\[@\]\}/g)].flatMap((m) => arrays.get(m[1]) ?? []);
  const found = [];
  for (const line of text.split('\n')) {
    for (const m of line.matchAll(/\brun_flow "?([A-Za-z0-9-]+)"?(.*)/g)) found.push({ flow: m[1], passed: [...FROM_RUN_FLOW, ...names(m[2]), ...spread(m[2])] });
    for (const m of line.matchAll(/\bmaestro test\b(.*?)e2e\/mobile\/([A-Za-z0-9-]+)\.yaml(.*)/g)) found.push({ flow: m[2], passed: names(`${m[1]}${m[3]}`) });
    // e2e/mobile/STORY-011-suggestions.sh: its `flow <name> <file>` passes every name of ENVNAMES that is set
    if (envnames.length) for (const m of line.matchAll(/(?:^|;)\s*(?:seed [a-z-]+;\s*)?flow ([A-Z][A-Za-z0-9-]+)/g)) found.push({ flow: m[1], passed: envnames });
  }
  return found;
}

export function problems(scripts, load = read, exists = (p) => existsSync(join(ROOT, p))) {
  const out = [];
  for (const [file, text] of Object.entries(scripts)) {
    for (const { flow, passed } of calls(text)) {
      const path = `${MOBILE}/${flow}.yaml`;
      if (!exists(path)) continue;
      const missing = [...needs(path, load)].filter((n) => !passed.includes(n)).sort();
      if (missing.length) out.push(`${file}: ${flow} is run without ${missing.join(', ')}`);
    }
  }
  return out;
}

const shellFiles = [
  ...readdirSync(join(ROOT, 'scripts/ci')).filter((f) => f === 'run-maestro.sh' || /^s5a\d+-checks\.sh$/.test(f)).map((f) => `scripts/ci/${f}`),
  ...readdirSync(join(ROOT, MOBILE)).filter((f) => f.endsWith('.sh')).map((f) => `${MOBILE}/${f}`),
];
const scripts = Object.fromEntries(shellFiles.map((f) => [f, read(f)]));

test('every call of a flow passes every name the flow uses', () => {
  assert.deepEqual(problems(scripts), []);
});

test('every flow that uses a name has a call this test can see', () => {
  const seen = new Set(Object.values(scripts).flatMap((s) => calls(s).map((c) => c.flow)));
  const unseen = readdirSync(join(ROOT, MOBILE)).filter((f) => f.endsWith('.yaml')).map((f) => f.slice(0, -5))
    .filter((f) => !seen.has(f) && needs(`${MOBILE}/${f}.yaml`).size > 0);
  // run with a flow name held in a variable (design_screens), so not readable here
  assert.deepEqual(unseen.filter((f) => f !== 'design-screens'), []);
});

test('the check sees an exported value that is not passed, also one used in a subflow', () => {
  const flows = { 'e2e/mobile/a.yaml': '---\n- assertVisible: "${COUNT}"\n- runFlow:\n    file: sub.yaml\n    env:\n      WHO: owner\n', 'e2e/mobile/sub.yaml': '---\n- tapOn: ${WHO} ${ID}\n' };
  const run = (line) => problems({ 'x.sh': line }, (p) => flows[p], (p) => p in flows);
  assert.deepEqual(run('export COUNT=3; run_flow "a"'), ['x.sh: a is run without COUNT, ID']);
  assert.deepEqual(run('run_flow "a" -e "COUNT=${COUNT}" \\\n  -e "ID=${ID}"'), []);
  assert.deepEqual(run('ARGS=(-e "COUNT=${COUNT}" -e "ID=${ID}"\n  -e "X=1")\nrun_flow "a" "${ARGS[@]}"'), []);
  assert.deepEqual(run('ARGS=(-e "COUNT=${COUNT}")\nrun_flow "a" "${ARGS[@]}"'), ['x.sh: a is run without ID']);
});
