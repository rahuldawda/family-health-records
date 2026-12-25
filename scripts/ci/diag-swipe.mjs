// DIAGNOSIS ONLY (branch ci/diag-swipe-press, never merged). Swipes that start on a text field and beside it: does the screen move? adb only. Synthetic data only.
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';

process.stdout._handle?.setBlocking(true);
const { DIAG_PART: part, DIAG_SCALE: scale } = process.env;
const label = `${part}-font${scale}`;
const N = 10;
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64e6, timeout: 90_000 });
const sh = (cmd) => adb('shell', cmd);
const sleep = (s) => execFileSync('sleep', [String(s)]);
const out = (s) => process.stdout.write(`${s}\n`);

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/ ([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const box = (b) => { const m = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(b ?? ''); return m ? { l: +m[1], t: +m[2], r: +m[3], b: +m[4] } : null; };
function dump() {
  for (let i = 0; i < 4; i += 1) {
    try {
      sh('rm -f /sdcard/s.xml; uiautomator dump /sdcard/s.xml');
      const nodes = (sh('cat /sdcard/s.xml').match(/<node [^>]*>/g) ?? []).map(attrs).map((a) => ({ id: a['resource-id'], text: a.text, cls: (a.class ?? '').split('.').at(-1), focused: a.focused === 'true', box: box(a.bounds) }));
      if (nodes.length) return nodes;
    } catch { /* again */ }
    sleep(1);
  }
  throw new Error('uiautomator dump failed');
}
const find = (id, d = dump()) => d.find((n) => n.id === id);
const shown = () => sh('dumpsys input_method | grep -o "mInputShown=[a-z]*"').split('\n')[0] === 'mInputShown=true';
const swipe = (x, y1, y2, ms) => sh(`input swipe ${x} ${y1} ${x} ${y2} ${ms}`);
const tapAt = (x, y) => sh(`input tap ${x} ${y}`);
const at = (n) => (n ? `y${n.box.t}-${n.box.b}` : 'gone');

// brings the middle of the field near `target` with slow swipes in the page's margin (x=8), where there is no control
function place(id, target) {
  let last = null;
  for (let i = 0; i < 14; i += 1) {
    const n = find(id);
    const state = at(n);
    if (n) {
      const delta = Math.round((n.box.t + n.box.b) / 2 - target);
      if (Math.abs(delta) <= 15 || state === last) return n;
      const move = Math.max(-200, Math.min(200, delta + Math.sign(delta) * 8));
      const from = move > 0 ? 380 : 150;
      swipe(8, from, from - move, 900);
    } else if (i < 7) swipe(8, 380, 200, 600); else swipe(8, 150, 330, 600);
    last = state; sleep(0.8);
  }
  return find(id);
}

function setText(id, text, cursor) {
  let n = place(id, 300);
  if (!n) throw new Error(`${id} not found`);
  tapAt(Math.round((n.box.l + n.box.r) / 2), Math.round((n.box.t + n.box.b) / 2)); sleep(1);
  sh(`input keycombination 113 123; input keyevent ${Array(260).fill(67).join(' ')}`);
  if (text) sh(`input text '${text.replace(/ /g, '%s')}'`);
  sleep(1);
  sh(`input keycombination 113 ${cursor === 'start' ? 122 : 123}`);
  sleep(0.5);
  if (shown()) { sh('input keyevent 4'); sleep(1.5); }
  n = find(id);
  // a tap on plain page takes the focus away (the screen keeps taps it did not handle)
  if (n?.focused) { tapAt(8, Math.max(100, n.box.t - 10)); sleep(1); }
}

const results = [];
// what is under a point: the smallest element there, and any text field that holds the point
function under(x, y, d) {
  const hit = d.filter((n) => n.box && n.box.l <= x && x < n.box.r && n.box.t <= y && y < n.box.b);
  const size = (n) => (n.box.r - n.box.l) * (n.box.b - n.box.t);
  const name = (n) => `${n.cls}${n.id ? ` ${n.id}` : ''}${n.text ? ` (${n.text.length} chars)` : ''}${n.focused ? ' focused' : ''}`;
  const field = hit.find((n) => n.cls === 'EditText');
  return field ? name(field) : hit.length ? name(hit.sort((p, q) => size(p) - size(q))[0]) : 'nothing';
}
const focusedField = (d = dump()) => d.find((n) => n.cls === 'EditText' && n.focused);
// keyboard closed and no field focused: a tap on plain page drops the focus only while the keyboard is up
function unfocus() {
  for (let i = 0; i < 4; i += 1) {
    const f = focusedField(); const up = shown();
    if (!f && !up) return true;
    if (!f) { sh('input keyevent 4'); sleep(1.5); continue; }
    if (!up) { tapAt(Math.round((f.box.l + f.box.r) / 2), Math.round((f.box.t + f.box.b) / 2)); sleep(1.5); continue; }
    tapAt(8, Math.max(40, f.box.t - 12)); sleep(1.5);
  }
  return !focusedField() && !shown();
}

function swipes(name, id, target) {
  for (const where of ['on the field', 'beside it']) {
    for (const dir of ['down', 'up']) {
      let moved = 0; let done = 0; let opened = 0; let kept = 0; let compared = 0; let notMet = 0; const seen = []; const underSeen = {};
      for (let i = 1; i <= N; i += 1) {
        unfocus();
        const n = place(id, target);
        if (!n) break;
        const d = dump(); const f = focusedField(d);
        if (f || shown()) { notMet += 1; seen.push(`not-counted(keyboard ${shown() ? 'shown' : 'closed'}, focused ${f?.id ?? 'none'})`); continue; }
        const yc = Math.round((n.box.t + n.box.b) / 2);
        const x = where === 'on the field' ? Math.round((n.box.l + n.box.r) / 2) : 8;
        const u = under(x, yc, d); underSeen[u] = (underSeen[u] ?? 0) + 1;
        swipe(x, yc, dir === 'down' ? yc + 150 : yc - 150, 601); sleep(1.2);
        if (shown()) opened += 1;
        const after = find(id);
        if (after) { compared += 1; if (after.text === n.text) kept += 1; }
        const m = !after || Math.abs(after.box.t - n.box.t) >= 3 || Math.abs(after.box.b - n.box.b) >= 3;
        done += 1; if (m) moved += 1;
        seen.push(`${at(n)}>${at(after)}`);
        if (i === 1) out(`DIAG ${label} ${name}: ${where} ${dir}: field x${n.box.l}-${n.box.r} ${at(n)}, finger ${x},${yc}, under it: ${u}`);
      }
      results.push(`${name} | ${where} | swipe ${dir}, keyboard closed and nothing focused: moved ${moved}/${done}, did not move ${done - moved}/${done}, keyboard opened by the swipe ${opened}/${done}, value unchanged ${kept}/${compared}, not counted ${notMet}; under the finger ${Object.entries(underSeen).map(([k, v]) => `${v}x ${k}`).join(', ')}`);
      out(`DIAG RESULT ${label} ${results.at(-1)} [${seen.join(' ')}]`);
    }
  }
}

// the field being edited: keyboard open before the swipe
function editedSwipes(name, id) {
  for (const dir of ['down', 'up']) {
    let moved = 0; let done = 0; let kept = 0; let compared = 0; let notMet = 0; const seen = []; const underSeen = {};
    for (let i = 0; i < 10; i += 1) {
      unfocus();
      let n = place(id, 200); if (!n) break;
      tapAt(Math.round((n.box.l + n.box.r) / 2), Math.round((n.box.t + n.box.b) / 2)); sleep(2);
      const d = dump(); n = find(id, d);
      // a field whose middle is not on the page (behind the keyboard) is not swiped
      if (!n || !shown() || !n.focused || n.box.b - n.box.t < 20) { notMet += 1; seen.push(`not-counted(keyboard ${shown() ? 'shown' : 'closed'}, field ${at(n)})`); continue; }
      const x = Math.round((n.box.l + n.box.r) / 2); const y = Math.round((n.box.t + n.box.b) / 2);
      const u = under(x, y, d); underSeen[u] = (underSeen[u] ?? 0) + 1;
      swipe(x, y, dir === 'down' ? y + 150 : y - 150, 601); sleep(1.2);
      const after = find(id);
      const m = !after || Math.abs(after.box.t - n.box.t) >= 3;
      done += 1; if (m) moved += 1;
      if (after) { compared += 1; if (after.text === n.text) kept += 1; }
      seen.push(`${at(n)}>${at(after)}`);
    }
    results.push(`${name} | being edited, swipe ${dir} on the field: moved ${moved}/${done}, value unchanged ${kept}/${compared}, not counted ${notMet}; under the finger ${Object.entries(underSeen).map(([k, v]) => `${v}x ${k}`).join(', ')}`);
    out(`DIAG RESULT ${label} ${results.at(-1)} [${seen.join(' ')}]`);
  }
  unfocus();
}

// the nightly's way back: from the end of the page, swipes down that start in the middle of the screen (160,320)
function wayBack(name, id) {
  for (let trial = 1; trial <= 5; trial += 1) {
    const ready = unfocus();
    for (let i = 0; i < 6; i += 1) { swipe(8, 420, 150, 300); sleep(0.5); }
    sleep(1);
    const trail = []; let stuck = false; let before = '';
    for (let i = 0; i < 8; i += 1) {
      const start = dump(); const u = under(160, 320, start); const up = shown();
      swipe(160, 320, 576, 601); sleep(1.2);
      const d = dump(); const n = find(id, d); const title = find('upload-review-title', d);
      const state = n ? at(n) : 'gone';
      trail.push(`[under finger: ${u}; keyboard ${up ? 'SHOWN' : 'closed'}] doctor ${state}`);
      if (title && title.box.b - title.box.t > 20) break;
      if (state !== 'gone' && state === before) { stuck = true; break; }
      before = state;
    }
    let beside = '';
    if (stuck) { swipe(8, 320, 576, 601); sleep(1.2); beside = `; then the same swipe at x=8: doctor ${at(find(id))}`; }
    out(`DIAG WAYBACK ${label} ${name} trial ${trial} (start ${ready ? 'unfocused' : 'NOT unfocused'}): ${trail.join(' > ')}; ${stuck ? 'STUCK' : 'not stuck'}${beside}`);
    results.push(`${name} | way back ${trial}: ${stuck ? `STUCK with the field at ${before}` : 'reached the top'}`);
  }
}


// ---- behaviour of the fields (after-run only): what must still work on a field, and how many MOVE events a swipe delivers.
const centre = (n) => [Math.round((n.box.l + n.box.r) / 2), Math.round((n.box.t + n.box.b) / 2)];
const value = (id) => find(id)?.text ?? '';
const type = (text) => { sh(`input text '${text.replace(/ /g, '%s')}'`); sleep(0.8); };
const result = (s) => { results.push(s); out(`DIAG RESULT ${label} ${s}`); };
const blur = () => { unfocus(); };

function tapOpens(id) {
  let opened = 0; let done = 0;
  for (let i = 0; i < 10; i += 1) {
    blur(id);
    const n = place(id, 300); if (!n) break;
    tapAt(...centre(n)); sleep(1.5);
    done += 1; if (shown() && find(id)?.focused) opened += 1;
  }
  result(`tap on ${id}: keyboard shown and field focused ${opened}/${done}`);
  blur(id);
}

// a long press on the first word, then a typed letter: it replaces the word only when the word was selected
function longPress(id, focusedFirst) {
  let selected = 0; let toolbar = 0; let done = 0; const seen = [];
  for (let i = 0; i < 5; i += 1) {
    setText(id, 'alpha bravo charlie', 'end');
    let n = place(id, 250); if (!n) break;
    if (focusedFirst) { tapAt(n.box.r - 14, centre(n)[1]); sleep(1.5); n = find(id); }
    const x = n.box.l + 30; const y = id === 'reason-text' ? n.box.t + 22 : centre(n)[1];
    sh(`input swipe ${x} ${y} ${x} ${y} 900`); sleep(1.5);
    sh('rm -f /sdcard/w.xml; uiautomator dump --windows /sdcard/w.xml');
    if (/(text|content-desc)="(Copy|Cut)"/.test(sh('cat /sdcard/w.xml'))) toolbar += 1;
    type('Z');
    const after = value(id);
    done += 1; if (/(^| )Z /.test(after)) selected += 1;
    seen.push(after);
    blur(id);
  }
  result(`long press on ${focusedFirst ? 'a focused' : 'an unfocused'} ${id}: typed letter replaced one whole word ${selected}/${done}, Copy or Cut offered ${toolbar}/${done} [${seen.join(' | ')}]`);
}

// after a long press the finger is selecting: a move up or down must not scroll the page
function longPressThenDrag(id) {
  let still = 0; let done = 0;
  for (let i = 0; i < 6; i += 1) {
    setText(id, 'alpha bravo charlie', 'end');
    const n = place(id, 300); if (!n) break;
    const x = n.box.l + 30; const y = centre(n)[1]; const to = i % 2 ? y - 120 : y + 120;
    sh(`input motionevent DOWN ${x} ${y}; sleep 0.9; input motionevent MOVE ${x} ${Math.round((y + to) / 2)}; input motionevent MOVE ${x} ${to}; input motionevent UP ${x} ${to}`); sleep(1.5);
    const after = find(id);
    done += 1; if (after && Math.abs(after.box.t - n.box.t) < 3) still += 1;
    blur(id);
  }
  result(`long press then move up or down on ${id}: the page stayed still ${still}/${done}`);
}

// where in the text a tap at a fixed point of the field lands: type a letter there, read its index, delete it
function indexAt(id, x, y) {
  tapAt(x, y); sleep(1.2); type('Z');
  const at_ = value(id).indexOf('Z');
  sh('input keyevent 67'); sleep(0.8);
  return at_;
}

function sideways(id, text) {
  let moved = 0; let done = 0; const seen = [];
  for (let i = 0; i < 5; i += 1) {
    setText(id, text, 'end');
    let n = place(id, 200); if (!n) break;
    tapAt(n.box.r - 14, centre(n)[1]); sleep(1.5); sh('input keyevent 123'); sleep(0.8); n = find(id);
    const y = centre(n)[1]; const x = n.box.l + 16;
    const before = indexAt(id, x, y);
    sh('input keyevent 123'); sleep(1);
    sh(`input swipe ${n.box.l + 20} ${y} ${n.box.r - 20} ${y} 600`); sleep(1.2);
    const after = indexAt(id, x, y);
    done += 1; if (before >= 0 && after >= 0 && after < before) moved += 1;
    seen.push(`${before}>${after}`);
    blur(id);
  }
  result(`sideways drag in focused ${id}: earlier text came into view ${moved}/${done} (index of a letter typed at the left edge, without and after the drag: ${seen.join(' ')})`);
}

// A sideways drag in a field being edited, both finger directions, with the cursor at the end and at the start of a text
// wider than the box. The index is that of a letter typed at the field's left edge: it changes only when the text moved.
function sidewaysBoth(side, id, text) {
  for (const cursor of ['end', 'start']) {
    setText(id, text, cursor);
    for (const finger of ['right', 'left']) {
      let moved = 0; let done = 0; let still = 0; let editing = 0; const seen = [];
      for (let i = 0; i < 10; i += 1) {
        let n = place(id, 200); if (!n) break;
        if (!n.focused || !shown()) { tapAt(...centre(n)); sleep(1.5); n = find(id); }
        const key = `input keycombination 113 ${cursor === 'start' ? 122 : 123}`;
        sh(key); sleep(1); n = find(id);
        const y = centre(n)[1]; const x = n.box.l + 16;
        const before = indexAt(id, x, y);
        sh(key); sleep(1);
        const held = find(id); if (held.focused && shown()) editing += 1;
        sh(finger === 'right' ? `input swipe ${n.box.l + 20} ${y} 318 ${y} 600` : `input swipe ${n.box.r - 20} ${y} 2 ${y} 600`); sleep(1.5);
        const end = find(id);
        if (end && Math.abs(end.box.t - held.box.t) < 3) still += 1;
        const after = indexAt(id, x, y);
        done += 1; if (before >= 0 && after >= 0 && after !== before) moved += 1;
        seen.push(`${before}>${after}`);
      }
      result(`${side} sideways, cursor at ${cursor}, finger to the ${finger}: text moved ${moved}/${done}, page still ${still}/${done}, edited with keyboard open before the drag ${editing}/${done} (index at the left edge ${seen.join(' ')})`);
    }
    blur(id);
  }
}

function scrollsInside(id) {
  const words = Array.from({ length: 48 }, (_, i) => `w${String(i + 1).padStart(2, '0')}`).join(' ');
  let inside = 0; let still = 0; let done = 0; const seen = [];
  for (let i = 0; i < 5; i += 1) {
    setText(id, words, 'end');
    let n = place(id, 200); if (!n) break;
    tapAt(n.box.r - 14, n.box.b - 14); sleep(1.5); sh('input keyevent 123'); sleep(0.8); n = find(id);
    const x = n.box.l + 16; const y = n.box.t + 18;
    const before = indexAt(id, x, y);
    sh('input keyevent 123'); sleep(1);
    const start = find(id);
    const cx = centre(start)[0];
    for (let k = 0; k < 2; k += 1) { sh(`input swipe ${cx} ${start.box.t + 8} ${cx} ${start.box.b - 6} 500`); sleep(1); }
    const end = find(id);
    const after = indexAt(id, x, y);
    done += 1; if (before >= 0 && after >= 0 && after < before) inside += 1;
    if (end && Math.abs(end.box.t - start.box.t) < 3) still += 1;
    seen.push(`${before}>${after} ${at(start)}>${at(end)}`);
    blur(id);
  }
  result(`focused ${id} with more than 4 lines, two swipes down on it: earlier lines came into view ${inside}/${done}, the page stayed still ${still}/${done} (${seen.join('; ')})`);
}

// a field being edited (keyboard open) whose text cannot scroll up or down: the swipe still moves the page, the value stays
function focusedSwipes(id, text) {
  for (const dir of ['down', 'up']) {
    let moved = 0; let done = 0; let editing = 0; let kept = 0; let compared = 0; const seen = [];
    setText(id, text, 'end');
    for (let i = 0; i < 10; i += 1) {
      blur(id);
      let n = place(id, 200); if (!n) break;
      tapAt(...centre(n)); sleep(1.5);
      n = find(id); if (n.focused && shown()) editing += 1;
      const [x, y] = centre(n);
      swipe(x, y, dir === 'down' ? y + 150 : y - 150, 601); sleep(1.2);
      const after = find(id);
      const m = !after || Math.abs(after.box.t - n.box.t) >= 3;
      done += 1; if (m) moved += 1;
      if (after) { compared += 1; if (after.text === n.text) kept += 1; }
      let note = `${at(n)}>${at(after)}`;
      if (!m) { swipe(8, y, dir === 'down' ? y + 150 : y - 150, 601); sleep(1.2); note += ` then beside it ${at(find(id))}`; }
      seen.push(note);
    }
    result(`${id} being edited (keyboard open), swipe ${dir} on it: the page moved ${moved}/${done}, value unchanged ${kept}/${compared}, keyboard was open before the swipe ${editing}/${done} (${seen.join('; ')})`);
  }
  blur(id);
}

// the Doctor field with a long value, not being edited: what each swipe duration does (section 168)
function moves() {
  setText('upload-doctor', LONG_NAME, 'end');
  out(`DIAG ${label}: field holds ${value('upload-doctor').length} characters`);
  const one = (i, ms) => {
    unfocus();
    const n = place('upload-doctor', 300);
    if (!n || focusedField() || shown()) return null;
    const [x, y] = centre(n);
    swipe(x, y, i % 2 ? y - 150 : y + 150, ms); sleep(1.5);
    const opened = shown();
    const after = find('upload-doctor');
    return { moved: !after || Math.abs(after.box.t - n.box.t) >= 3, same: after ? after.text === n.text : null, opened };
  };
  for (const ms of [400, 100, 50, 30, 17, 8]) {
    const rows = Array.from({ length: 10 }, (_, i) => one(i, ms));
    const ok = rows.filter(Boolean); const read = ok.filter((r) => r.same !== null);
    result(`adb input swipe ${ms} ms on the long-value Doctor field, not being edited: the page moved ${ok.filter((r) => r.moved).length}/${ok.length}, value unchanged ${read.filter((r) => r.same).length}/${read.length} read, keyboard opened ${ok.filter((r) => r.opened).length}/${ok.length}, not counted ${rows.length - ok.length}`);
  }
}

// ---- design sections 166 and 167: a reason longer than the field shows, while it is edited (keyboard open).
function sec166() {
  const words = Array.from({ length: 48 }, (_, i) => `w${String(i + 1).padStart(2, '0')}`).join(' ');
  setText('reason-text', words, 'end');
  out(`DIAG ${label}: field holds ${value('reason-text').length} of ${words.length} characters`);
  const cursorTo = (where) => {
    sh(`input keycombination 113 ${where === 'end' ? 123 : 122}`);
    if (where === 'middle') sh('input keyevent 20 20 20 20 20');
    sleep(1);
  };
  const edit = (where) => {
    blur('reason-text');
    const n = place('reason-text', 200);
    if (!n) return null;
    tapAt(...centre(n)); sleep(1.5);
    cursorTo(where);
    return find('reason-text');
  };
  const vis = (id) => { const x = find(id); return x ? at(x) : 'gone'; };
  // the text is at the end the swipe goes past: the page must move
  for (const [name, where, dir] of [['text at its END, swipe up', 'end', -1], ['text at its START, swipe down', 'start', 1]]) {
    let moved = 0; let done = 0; let save = 0; let kept = 0; const seen = [];
    for (let i = 0; i < 10; i += 1) {
      const n = edit(where); if (!n) break;
      const [x, y] = centre(n);
      const savedBefore = vis('reason-save');
      swipe(x, y, y + dir * 110, 601); sleep(1.2);
      const after = find('reason-text');
      const m = !after || Math.abs(after.box.t - n.box.t) >= 3;
      done += 1; if (m) moved += 1;
      if (!after || after.text === n.text) kept += 1;
      let note = `${at(n)}>${at(after)} save ${savedBefore}>${vis('reason-save')}`;
      if (!m) { swipe(8, y, y + dir * 110, 601); sleep(1.2); note += ` then beside it ${at(find('reason-text'))}`; }
      else if (dir < 0) {
        for (let k = 0; k < 4 && !find('reason-save'); k += 1) { const f = find('reason-text'); if (!f) break; const [fx, fy] = centre(f); swipe(fx, fy, fy - 110, 601); sleep(1.2); }
        if (find('reason-save')) save += 1;
      }
      seen.push(note);
    }
    result(`edited reason-text, ${name} on the field: the page moved ${moved}/${done}, value unchanged ${kept}/${done}${dir < 0 ? `, Save on screen after swipes on the field ${save}/${done}` : ''} (${seen.join('; ')})`);
  }
  // the text is not at that end: the text moves, the page stays
  for (const [name, where, dir] of [['text in the MIDDLE, swipe up', 'middle', -1], ['text in the MIDDLE, swipe down', 'middle', 1], ['text at its START, swipe up', 'start', -1], ['text at its END, swipe down', 'end', 1]]) {
    let text = 0; let still = 0; let done = 0; const seen = [];
    for (let i = 0; i < 10; i += 1) {
      let n = edit(where); if (!n) break;
      const x = n.box.l + 16; const y = n.box.t + 18;
      const before = indexAt('reason-text', x, y);
      cursorTo(where);
      n = find('reason-text');
      const cx = centre(n)[0];
      if (dir < 0) swipe(cx, n.box.b - 8, n.box.t + 8, 601); else swipe(cx, n.box.t + 8, n.box.b - 8, 601);
      sleep(1.2);
      const after = find('reason-text');
      const page = after && Math.abs(after.box.t - n.box.t) < 3;
      const then = indexAt('reason-text', x, y);
      done += 1; if (page) still += 1;
      if (before >= 0 && then >= 0 && (dir < 0 ? then > before : then < before)) text += 1;
      seen.push(`${before}>${then} ${at(n)}>${at(after)}`);
    }
    result(`edited reason-text, ${name} on the field: the text moved ${text}/${done}, the page stayed still ${still}/${done} (${seen.join('; ')})`);
  }
}

const LONG_NAME = 'Doctor Alexandra Testperson Madeupname Of The Sample Diagnostic Clinic';
const LONG_TEXT = 'made up words '.repeat(16).trim();
out(`DIAG ${label}: screen ${sh('wm size').trim()}, density ${sh('wm density').trim()}, font_scale ${sh('settings get system font_scale').trim()}`);
try {
  if (part === 'sec166') {
    const step = (id) => { const n = place(id, 300); if (!n) throw new Error(`${id} not found`); tapAt(...centre(n)); sleep(1.5); };
    step('value-correct'); step('correct-field');
    sh('input keyevent 123; input keyevent 67 67 67 67 67 67 67 67; input text 39'); sleep(1);
    if (shown()) { sh('input keyevent 4'); sleep(1.5); }
    step('correct-next'); step('reason-option-other');
    sec166();
  } else if (part === 'moves') moves();
  else if (part === 'behaviour') {
    tapOpens('upload-doctor');
    longPress('upload-doctor', false); longPress('upload-doctor', true);
    longPressThenDrag('upload-doctor');
    sideways('upload-doctor', LONG_NAME);
    focusedSwipes('upload-doctor', LONG_NAME);
  } else if (part === 'behaviour-reason') {
    const step = (id) => { const n = place(id, 300); if (!n) throw new Error(`${id} not found`); tapAt(...centre(n)); sleep(1.5); };
    step('value-correct'); step('correct-field');
    sh('input keyevent 123; input keyevent 67 67 67 67 67 67 67 67; input text 39'); sleep(1);
    if (shown()) { sh('input keyevent 4'); sleep(1.5); }
    step('correct-next'); step('reason-option-other');
    tapOpens('reason-text');
    longPress('reason-text', false); longPress('reason-text', true);
    scrollsInside('reason-text');
    focusedSwipes('reason-text', 'Short words');
  } else if (part === 'sideways') {
    sidewaysBoth(process.env.DIAG_APK, 'upload-doctor', LONG_NAME);
  } else if (part === 'wayback') {
    out(`DIAG ${label}: apk ${process.env.DIAG_APK}`);
    wayBack(`${process.env.DIAG_APK} as suggested`, 'upload-doctor');
    setText('upload-doctor', 'Dr Test', 'end');
    wayBack(`${process.env.DIAG_APK} short text`, 'upload-doctor');
  } else if (part === 'doctor') {
    const untouched = place('upload-doctor', 300);
    out(`DIAG ${label}: the suggested Doctor text has ${untouched?.text?.length ?? 'no'} characters, field x${untouched?.box.l}-${untouched?.box.r} ${at(untouched)}`);
    swipes('as suggested, never touched', 'upload-doctor', 300);
    wayBack('as suggested', 'upload-doctor');
    for (const [name, text, cursor] of [['short text', 'Dr Test', 'end'], ['text wider than the box, cursor at end', LONG_NAME, 'end'], ['text wider than the box, cursor at start', LONG_NAME, 'start']]) {
      setText('upload-doctor', text, cursor);
      out(`DIAG ${label} ${name}: field holds ${find('upload-doctor')?.text?.length} characters`);
      swipes(name, 'upload-doctor', 300);
      wayBack(name, 'upload-doctor');
      if (name !== 'short text') editedSwipes(name, 'upload-doctor');
    }
  } else {
    // the value sheet is open: correct the value, then "Something else"
    const step = (id) => { const n = place(id, 300); if (!n) throw new Error(`${id} not found`); tapAt(Math.round((n.box.l + n.box.r) / 2), Math.round((n.box.t + n.box.b) / 2)); sleep(1.5); };
    step('value-correct'); step('correct-field');
    sh('input keyevent 123; input keyevent 67 67 67 67 67 67 67 67; input text 39'); sleep(1);
    if (shown()) { sh('input keyevent 4'); sleep(1.5); }
    step('correct-next'); step('reason-option-other');
    for (const [name, text, cursor] of [['text that fits', 'Short words', 'end'], ['text higher than 4 lines, cursor at end', LONG_TEXT, 'end'], ['text higher than 4 lines, cursor at start', LONG_TEXT, 'start']]) {
      setText('reason-text', text, cursor);
      const n = find('reason-text');
      out(`DIAG ${label} ${name}: field holds ${n?.text?.length} characters, ${at(n)}`);
      swipes(name, 'reason-text', 300);
    }
  }
} catch (e) {
  out(`DIAG ${label}: the driver stopped: ${e.message.split('\n')[0]}; screen ids: ${dump().map((n) => n.id).join(' ')}`);
  process.exitCode = 1;
}
for (const r of results) out(`DIAG SUMMARY ${label}: ${r}`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${label}\n\n${results.join('\n\n')}\n`);
