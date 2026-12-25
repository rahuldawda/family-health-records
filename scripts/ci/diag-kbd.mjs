// DIAGNOSIS ONLY (branch ci/diag-typed-words, never merged). Proof of fix/change-value-keyboard (design sections 162, 163), driven with adb alone while Maestro is not running.
// Starts on the review check screen. Each try: "No, change it", measure the keyboard, check what is in view, type, then either Back then Cancel (odd tries) or Cancel with the keyboard open (even tries). Synthetic data only.
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';

const dir = process.env.DIAG_DIR;
const tries = Number(process.env.DIAG_TRIES);
const scale = process.env.DIAG_SCALE;
const look = process.env.DIAG_LOOK;
const label = `fix-font${scale}-${look}`;
const SOFT_TRIES = 8;
const TYPED = '57';

const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64e6, timeout: 90_000 });
const sh = (cmd) => adb('shell', cmd);
const sleep = (s) => execFileSync('sleep', [String(s)]);
process.stdout._handle?.setBlocking(true);
const out = (s) => process.stdout.write(`${s}\n`);

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/ ([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const box = (b) => { const m = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(b ?? ''); return m ? { l: +m[1], t: +m[2], r: +m[3], b: +m[4], h: +m[4] - +m[2] } : null; };

// every window of the screen: the app's nodes, the keyboard's nodes, and where the keyboard's window starts
function dump() {
  let xml = '';
  for (let i = 0; i < 4 && !xml.includes('<window'); i += 1) {
    try { sh('rm -f /sdcard/k.xml; uiautomator dump --windows /sdcard/k.xml'); xml = sh('cat /sdcard/k.xml'); } catch { sleep(1); }
  }
  if (!xml.includes('<window')) throw new Error('uiautomator dump failed');
  const app = []; const ime = []; let kbdTop = null; let type = '';
  for (const tag of xml.match(/<window [^>]*>|<node [^>]*>/g) ?? []) {
    const a = attrs(tag);
    if (tag.startsWith('<window')) { type = a.type; if (type === 'TYPE_INPUT_METHOD') kbdTop = box(a.bounds)?.t ?? null; continue; }
    const n = { id: a['resource-id'], text: a.text, desc: a['content-desc'], box: box(a.bounds) };
    if (type === 'TYPE_INPUT_METHOD') ime.push(n); else if (a.package === 'dev.fhr.app') app.push(n);
  }
  return { app, ime, kbdTop };
}
const byId = (d, id) => d.app.find((n) => n.id === id);
const valueLabel = (d) => d.app.find((n) => n.text === 'Value');
const shown = () => sh('dumpsys input_method | grep -o "mInputShown=[a-z]*"').split('\n')[0] === 'mInputShown=true';
const tap = (n) => sh(`input tap ${Math.round((n.box.l + n.box.r) / 2)} ${Math.round((n.box.t + n.box.b) / 2)}`);
const swipe = (from, to) => { sh(`input swipe 160 ${from} 160 ${to} 400`); sleep(1); };

// scrolls the review screen until the button is whole on the screen: down first, then up
function findOnScreen(id) {
  for (let i = 0; i < 14; i += 1) {
    const d = dump(); const n = byId(d, id);
    if (n && n.box.h >= 40) return n;
    if (i < 7) swipe(420, 260); else swipe(260, 420);
  }
  return null;
}

let shots = 0;
function screenshot(name) {
  if (shots >= 5) return;
  shots += 1;
  const host = `${dir}/shots-${shots}`; mkdirSync(host, { recursive: true });
  let emu = Buffer.alloc(0);
  try { adb('emu', 'screenrecord', 'screenshot', host); sleep(1); emu = readFileSync(`${host}/${execFileSync('ls', [host], { encoding: 'utf8' }).trim().split('\n')[0]}`); } catch (e) { out(`DIAG SHOT ${name}: emulator screenshot failed: ${e.message.split('\n')[0]}`); }
  const cap = execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6 });
  for (const [kind, png] of [['emulator', emu], ['screencap', cap]]) out(`::group::DIAG SHOT ${label} ${name} ${kind} (base64 png, ${png.length} bytes)\n${png.toString('base64').replace(/.{200}/g, '$&\n')}\n::endgroup::`);
}

const evidenceOf = { hit: false, miss: 0 };
const TAGS = 'input_focus InputMethodManager InputMethodManagerService ImeTracker InsetsController WindowManager InputMethodService GoogleInputMethodService ImeBackDispatcher ReactEditText RemoteInputConnectionImpl';
function evidence(name, o) {
  const group = (n, text) => out(`::group::DIAG ${label} ${name}: ${n}\n${text}\n::endgroup::`);
  group('logcat, tap to 2 s later', o.window2s);
  group('device samples of mInputShown', o.raw);
  group('window focus', sh("dumpsys window | grep -E 'mCurrentFocus|mFocusedApp|mImeInputTarget|mImeLayeringTarget|mImeControlTarget|type=ime|InputMethod' || true"));
  group('dumpsys input_method', sh('dumpsys input_method'));
}

// One opening: tap "No, change it", then sample mInputShown on the device, and read the sheet's window focus and the keyboard's own events from logcat
function open(no) {
  sh('logcat -b all -c');
  const x = Math.round((no.box.l + no.box.r) / 2); const y = Math.round((no.box.t + no.box.b) / 2);
  const raw = sh(`date +%s.%N; input tap ${x} ${y}; i=0; while [ $i -lt 40 ]; do echo "S $(date +%s.%N) $(dumpsys input_method | grep -o 'mInputShown=[a-z]*' | tr '\\n' ' ')"; i=$((i+1)); done`).split('\n');
  const tapAt = Number(raw[0]);
  const samples = raw.filter((l) => l.startsWith('S ')).map((l) => { const [, t, s] = l.split(' '); return { t: Number(t), on: s === 'mInputShown=true' }; });
  sleep(1);
  const log = sh(`logcat -d -v epoch -b events,main,system -s ${TAGS}`).split('\n');
  const window2s = log.filter((l) => { const t = Number(/^\s*(\d+\.\d+)/.exec(l)?.[1]); return t >= tapAt - 0.1 && t <= tapAt + 2; }).join('\n');
  const at = (l) => Number(/^\s*(\d+\.\d+)/.exec(l)?.[1]);
  const focusLine = log.find((l) => /Focus entering \S+ dev\.fhr\.app/.test(l) && at(l) >= tapAt);
  const request = log.find((l) => /dev\.fhr\.app:\w+: onRequestShow/.test(l) && at(l) >= tapAt);
  const id = /dev\.fhr\.app:(\w+):/.exec(request ?? '')?.[1];
  const done = id ? log.find((l) => l.includes(`dev.fhr.app:${id}: onShown`)) : undefined;
  const first = samples.find((s) => s.on);
  const sheet = focusLine ? at(focusLine) : null;
  const ms = (t) => (t && sheet ? Math.round((t - sheet) * 1000) : null);
  const step = samples.length > 1 ? Math.round(((samples.at(-1).t - samples[0].t) / (samples.length - 1)) * 1000) : null;
  return { polledMs: ms(first?.t), onShownMs: ms(done ? at(done) : null), tapToSheetMs: sheet ? Math.round((sheet - tapAt) * 1000) : null, tapToShownMs: first ? Math.round((first.t - tapAt) * 1000) : null, step, lines: [focusLine, request, done].filter(Boolean), raw: raw.join('\n'), window2s: `tap at ${tapAt}\n${window2s}` };
}

const results = []; const ref = { label: 0, field: 0, test: 0 };
const fail = (r, what) => { r.fails.push(what); out(`DIAG KBD ${label} try ${r.n} FAIL: ${what}`); };
const note = (d) => Object.fromEntries([['label', valueLabel(d)], ['field', byId(d, 'review-change-value')], ['test', byId(d, 'review-change-test')], ['save', byId(d, 'review-change-save')]].map(([k, n]) => [k, n ? [n.box.t, n.box.b] : null]));

out(`DIAG KBD ${label}: screen ${sh('wm size').trim()}, ${sh('wm density').trim()}, font_scale ${sh('settings get system font_scale').trim()}, review-yes present ${Boolean(byId(dump(), 'review-yes'))}`);
for (let n = 1; n <= tries; n += 1) {
  const r = { n, fails: [], soft: n <= SOFT_TRIES, end: n % 2 ? 'back' : 'cancel' };
  results.push(r);
  try {
    const no = findOnScreen('review-no');
    if (!no) { fail(r, 'review-no not found'); break; }
    Object.assign(r, open(no));
    if (n === 1) { for (const l of r.lines) out(`DIAG KBD log: ${l.trim()}`); }
    r.open = shown();
    if (!r.open && evidenceOf.miss < 3) { evidenceOf.miss += 1; evidence(`try ${n} NO keyboard`, r); }
    else if (r.open && !evidenceOf.hit) { evidenceOf.hit = true; evidence(`try ${n} good, to compare`, r); }
    delete r.raw; delete r.window2s;
    if (!r.open) { fail(r, 'keyboard did not open by itself'); screenshot(`try${n}-no-keyboard`); }
    let d = dump();
    r.kbdTop = d.kbdTop; r.at = note(d);
    const vl = valueLabel(d); const field = byId(d, 'review-change-value'); const test = byId(d, 'review-change-test');
    const limit = d.kbdTop ?? 640;
    r.labelH = vl && vl.box.b <= limit ? vl.box.h : 0;
    r.fieldH = field && field.box.b <= limit ? field.box.h : 0;
    r.testH = test && test.box.b <= limit ? test.box.h : 0;
    let save = byId(d, 'review-change-save');
    r.save = save && save.box.b <= limit && save.box.h >= 40 ? 'in view' : null;
    if (n === 1) screenshot('try1-keyboard-open');
    // digits, before anything scrolls the sheet: soft keys of the number pad on the first tries, input text on the rest
    const before = field?.text ?? '';
    if (r.soft && r.open) {
      const keys = [...TYPED].map((c) => d.ime.find((k) => k.desc === c || k.text === c));
      if (n === 1) out(`DIAG KBD number pad keys: ${JSON.stringify(d.ime.filter((k) => /^\d$/.test(k.desc || k.text || '')).map((k) => [k.desc || k.text, k.box.l, k.box.t]))}`);
      if (keys.every(Boolean)) for (const k of keys) { tap(k); sleep(0.3); } else { fail(r, 'number pad keys not found'); r.soft = false; sh(`input text ${TYPED}`); }
    } else { r.soft = false; sh(`input text ${TYPED}`); }
    sleep(1.5);
    d = dump();
    const after = byId(d, 'review-change-value')?.text ?? '';
    r.typed = after.length === before.length + TYPED.length && after.includes(TYPED);
    if (!r.typed) fail(r, `typed digits: before "${before}" after "${after}"`);
    if (!r.save) {
      // reachable by scrolling: swipe inside the sheet, above the keyboard
      const top = byId(d, 'review-change')?.box.t ?? 40;
      for (let i = 0; i < 4 && !r.save; i += 1) {
        const bottom = Math.min(d.kbdTop ?? 640, 600) - 20;
        swipe(bottom, Math.max(top + 10, bottom - 160));
        d = dump(); save = byId(d, 'review-change-save');
        if (save && save.box.b <= (d.kbdTop ?? 640) && save.box.h >= 40) r.save = 'by scrolling';
      }
      if (!r.save) { fail(r, 'Save neither in view nor reachable'); screenshot(`try${n}-no-save`); }
    }
    if (r.end === 'back') {
      if (shown()) sh('input keyevent 4');
      sleep(3);
      r.staysClosed = !shown();
      d = dump();
      if (!r.staysClosed) fail(r, 'keyboard came back after Back');
      if (!byId(d, 'review-change')) fail(r, 'the sheet closed on one Back');
      else { // keyboard closed: the whole heights to compare with
        const l = valueLabel(d); const f = byId(d, 'review-change-value'); const t = byId(d, 'review-change-test');
        r.closed = { label: l?.box.h ?? 0, field: f?.box.h ?? 0, test: t?.box.h ?? 0 };
      }
    } else d = dump();
    let cancel = byId(d, 'review-change-cancel');
    for (let i = 0; i < 4 && !(cancel && cancel.box.h >= 40 && cancel.box.b <= (d.kbdTop ?? 640)); i += 1) {
      const bottom = Math.min(d.kbdTop ?? 640, 600) - 20;
      swipe(bottom, Math.max(60, bottom - 160));
      d = dump(); cancel = byId(d, 'review-change-cancel');
    }
    if (!cancel) { fail(r, 'Cancel not found'); sh('input keyevent 4'); sleep(1); sh('input keyevent 4'); } else tap(cancel);
    sleep(2);
    d = dump();
    if (byId(d, 'review-change')) fail(r, 'sheet still there after Cancel');
    r.goneAfterCancel = !shown();
    if (!r.goneAfterCancel) fail(r, 'keyboard still shown after Cancel');
  } catch (e) { fail(r, `driver: ${e.message.split('\n')[0]}`); screenshot(`try${n}-driver`); }
  out(`DIAG KBD ${label} try ${n}: ${JSON.stringify({ ...r, lines: undefined, n: undefined })}`);
}

// judge the heights against the whole ones (the largest seen, which includes the dumps with the keyboard closed)
for (const r of results) for (const k of ['label', 'field', 'test']) ref[k] = Math.max(ref[k], r[`${k}H`] ?? 0, r.closed?.[k] ?? 0);
for (const r of results) {
  if (r.labelH === undefined) continue;
  r.labelIn = r.labelH === ref.label; r.fieldIn = r.fieldH === ref.field; r.testIn = r.testH === ref.test;
  if (!r.labelIn || !r.fieldIn) r.fails.push(`label or field not wholly in view (label ${r.labelH}/${ref.label}, field ${r.fieldH}/${ref.field})`);
}
const count = (f) => results.filter(f).length;
const range = (k) => { const v = results.map((r) => r[k]).filter((x) => x !== null && x !== undefined).sort((a, b) => a - b); return v.length ? `${v[0]}/${v[Math.floor(v.length / 2)]}/${v.at(-1)} ms (n=${v.length})` : 'none'; };
const bad = results.filter((r) => r.fails.length);
const summary = [
  `DIAG SUMMARY ${label}: tries ${results.length}/${tries}, keyboard opened by itself ${count((r) => r.open)}, typed ok ${count((r) => r.typed)} (soft keys ${count((r) => r.soft && r.typed)}/${count((r) => r.soft)}), label in view ${count((r) => r.labelIn)}, field in view ${count((r) => r.fieldIn)}, test name in view ${count((r) => r.testIn)}`,
  `DIAG SUMMARY ${label}: Save in view ${count((r) => r.save === 'in view')}, by scrolling ${count((r) => r.save === 'by scrolling')}; stays closed after Back ${count((r) => r.staysClosed)}/${count((r) => r.end === 'back')}; gone after Cancel ${count((r) => r.goneAfterCancel)}; full heights ${JSON.stringify(ref)}`,
  `DIAG SUMMARY ${label}: sheet focus to mInputShown=true min/median/max ${range('polledMs')}, sample step ${range('step')}; to ImeTracker onShown ${range('onShownMs')}; tap to sheet focus ${range('tapToSheetMs')}; tap to mInputShown ${range('tapToShownMs')}; over 1000 ms: ${count((r) => r.polledMs > 1000)}`,
  `DIAG SUMMARY ${label}: tries with a failed check ${bad.length}${bad.length ? `: ${bad.map((r) => `${r.n} [${r.fails.join('; ')}]`).join(', ').slice(0, 900)}` : ''}`,
];
for (const s of summary) { out(s); out(`::notice title=DIAG SUMMARY ${label}::${s.replace(/^DIAG SUMMARY [^:]+: /, '')}`); }
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary.join('\n\n')}\n`);
process.exitCode = bad.length || results.length < tries ? 1 : 0;
