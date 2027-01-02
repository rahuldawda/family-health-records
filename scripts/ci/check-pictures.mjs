// STORY-126: the gate on the part `pictures` of the engines report (apps/mobile/modules/fhr-pdf/picture-check.ts): Android's picture code with a good, a damaged and a cancelled picture.
// Called by check-engines-report.mjs, which needs the part to be there. Returns one line a failure, and lines for the log. The expectations are those of docs/testing/STORY-126-android-picture-check.md.
const LIMITS = {
  /** A4 as the fixtures draw it, in points, and the floor of ADR-015. */
  page: [595, 842], ppi: 250,
  /** Largest difference between red, green and blue in a grey page. */
  colourSpread: 2,
  /** Largest shift of the average colour of a part of the page: the product's own limit for a tile (PictureWork.kt, MAX_TILE_SHIFT). */
  tileShift: 10,
  /** The answer after Cancel. */
  cancelMs: 2000,
  /** Looks at the processes without which "nothing is left" has not been seen. */
  looks: 3,
};
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const list = (v) => (Array.isArray(v) ? v : []);
const atFloor = (p) => p.toWidth / (LIMITS.page[0] / 72) >= LIMITS.ppi && p.toHeight / (LIMITS.page[1] / 72) >= LIMITS.ppi;
const rewritten = (p) => p.same === false && p.jpeg === true && atFloor(p) && num(p.toBytes) && p.toBytes > 0 && p.toBytes < p.bytes;

export function checkPictures(pictures, maxJsBlockMs) {
  const fail = []; const notes = []; const p = pictures ?? {};
  const f = (name, msg) => fail.push(`${name}: ${msg}`);
  /** A file with one scan that has to come out smaller. */
  const scan = (name, c) => {
    if (!c) { f(name, 'missing from the report'); return; }
    if (c.answer !== 'ok' || c.notOptimised !== false) { f(name, `the answer is ${c.answer}${c.notOptimised ? ', not optimised' : ''}, not a smaller file`); return; }
    if (c.pageCount !== 1) f(name, `${c.pageCount} pages, not 1`);
    if (!num(c.bytesAfter) || !num(c.bytesBefore) || !(c.bytesAfter > 0 && c.bytesAfter < c.bytesBefore / 2)) f(name, `${c.bytesAfter} bytes of ${c.bytesBefore}, not under half`);
    if (list(c.pictureMs).length !== 1 || !(c.pictureMs[0] > 0)) f(name, 'the service was not asked for its picture');
    if (list(c.pictures).length !== 1 || !rewritten(c.pictures[0])) f(name, `its picture is not a smaller JPEG of at least ${LIMITS.ppi} ppi`);
  };
  scan('good', p.good); scan('good after damaged', p.goodAfterDamaged); scan('large', p.slow); scan('good after cancelled', p.goodAfterCancelled);

  const look = p.good?.look;
  if (!look) f('good', 'the pages were not drawn and compared');
  else {
    if (look.isolated !== true) f('good', 'the pages were not drawn in the isolated process');
    if (!num(look.colourSpread) || look.colourSpread > LIMITS.colourSpread) f('good', `a grey page has colour: red, green and blue differ by ${look.colourSpread}, limit ${LIMITS.colourSpread}`);
    if (!num(look.tileShift) || look.tileShift > LIMITS.tileShift) f('good', `a part of the page changed by ${look.tileShift}, limit ${LIMITS.tileShift}`);
  }
  if (p.secondPass !== 'nothing_to_shrink') f('good', `a second pass answers ${p.secondPass}, not nothing_to_shrink`);

  const d = p.damaged;
  if (!d) f('damaged', 'missing from the report');
  else if (d.answer !== 'ok') f('damaged', `the answer is ${d.answer}: one damaged picture stopped the whole file`);
  else {
    if (d.pageCount !== 2) f('damaged', `${d.pageCount} pages, not 2`);
    const [bad] = list(d.pictures).filter((x) => x.grey === true); const [fine] = list(d.pictures).filter((x) => x.grey === false);
    if (list(d.pictures).length !== 2 || !bad || !fine) f('damaged', 'its two pictures are not both in the report');
    else {
      if (bad.same !== true && !rewritten(bad)) f('damaged', 'the damaged picture has neither its old bytes nor a proper new JPEG');
      if (!rewritten(fine)) f('damaged', 'the good picture beside it was not made smaller');
      notes.push(`the damaged picture ${bad.same ? 'kept its bytes' : 'was drawn again'}`);
    }
    if (!num(d.pictureMs?.[1])) f('damaged', 'the service was not asked for both pictures');
  }

  const c = p.cancelled; const w = p.processes;
  if (!c) f('cancelled', 'missing from the report');
  else {
    if (c.pictureStarted !== true) f('cancelled', 'the picture never started, so nothing was cancelled');
    if (c.finishedFirst !== false) f('cancelled', `the picture was finished before Cancel (after ${c.cancelledAfterMs} ms): this run has proven nothing`);
    if (c.answer !== 'timeout') f('cancelled', `the answer is ${c.answer}, not a stop`);
    if (c.picture !== 'timeout') f('cancelled', `the work on the picture was not stopped by Cancel, it ended as ${c.picture}`);
    if (!num(c.answerMs) || c.answerMs > LIMITS.cancelMs) f('cancelled', `the answer came ${c.answerMs} ms after Cancel, limit ${LIMITS.cancelMs} ms`);
  }
  if (!w) f('cancelled', 'the processes were not watched (pictures.processes)');
  else {
    // First that the watcher can see the service and its file at all; only then does seeing none mean something.
    if (!(w.serviceSeenWhileCancelling >= 1)) f('cancelled', `no isolated process was seen while the picture was worked on (${w.looksWhileCancelling} looks): the watcher is blind or the picture ran elsewhere`);
    if (!(w.filesWhileCancelling >= 1)) f('cancelled', 'no engine-* file was seen while the picture was worked on: the watcher looks in the wrong folder');
    if (!(w.looksAfterCancel >= LIMITS.looks)) f('cancelled', `only ${w.looksAfterCancel} looks at the processes after Cancel, at least ${LIMITS.looks} needed`);
    if (w.serviceLeftAfterCancel !== 0) f('cancelled', `${w.serviceLeftAfterCancel} isolated process(es) left a second after Cancel`);
    const rest = (p.slow?.pictureMs?.[0] ?? 0) - (c?.cancelledAfterMs ?? 0);
    if (!num(w.serviceLingeredMs) || w.serviceLingeredMs >= rest) f('cancelled', `the isolated process lived on for ${w.serviceLingeredMs} ms after Cancel, and the rest of the work takes ${rest} ms: it was not stopped, it finished`);
    if (w.filesLeftAfterCancel !== 0) f('cancelled', `${w.filesLeftAfterCancel} engine-* file(s) left in the cache folder`);
    notes.push(`the service process is called ${list(w.names).join(', ')}; its peak memory (resident) was ${w.peakMb?.good} MB for the scan at 300 ppi and ${w.peakMb?.slow} MB for the one at 600 ppi (no limit yet)`);
  }

  for (const [name, x] of [['good', p.good], ['damaged', d], ['large', p.slow], ['cancelled', c]]) if (x && (!num(maxJsBlockMs) || !num(x.longestJsBlockMs) || x.longestJsBlockMs > maxJsBlockMs)) f(name, `longest JS-thread block ${x.longestJsBlockMs} ms, limit ${maxJsBlockMs} ms (emulator): the app looks frozen`);
  notes.push(`times: scan ${p.good?.ms} ms (picture ${list(p.good?.pictureMs).join(', ')} ms), large ${p.slow?.ms} ms (picture ${list(p.slow?.pictureMs).join(', ')} ms), Cancel after ${c?.cancelledAfterMs} ms answered in ${c?.answerMs} ms, process last seen ${w?.serviceLingeredMs} ms after that`);
  return { fail, notes };
}
