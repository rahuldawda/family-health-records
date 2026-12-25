// DIAGNOSIS ONLY (never merged). Adds to the generated MainActivity a log line per gesture: how many MOVE events reached it. The event is passed on unchanged.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = 'apps/mobile/android/app/src/main/java';
const file = readdirSync(root, { recursive: true }).map(String).find((f) => f.endsWith('MainActivity.kt'));
const path = join(root, file);
const source = readFileSync(path, 'utf8');
if (source.includes('dispatchTouchEvent')) throw new Error('MainActivity already overrides dispatchTouchEvent');
const open = /class MainActivity[^{]*\{\n/.exec(source);
if (!open) throw new Error('MainActivity class line not found');
const code = `  private var diagMoves = 0
  private var diagSamples = 0

  override fun dispatchTouchEvent(ev: android.view.MotionEvent): Boolean {
    when (ev.actionMasked) {
      android.view.MotionEvent.ACTION_DOWN -> { diagMoves = 0; diagSamples = 0 }
      android.view.MotionEvent.ACTION_MOVE -> { diagMoves += 1; diagSamples += ev.historySize + 1 }
      android.view.MotionEvent.ACTION_UP, android.view.MotionEvent.ACTION_CANCEL ->
        android.util.Log.i("FHRDIAGSWIPE", "gesture moves=$diagMoves samples=$diagSamples ms=\${ev.eventTime - ev.downTime}")
    }
    return super.dispatchTouchEvent(ev)
  }

`;
const at = open.index + open[0].length;
writeFileSync(path, source.slice(0, at) + code + source.slice(at));
console.log(`patched ${path}`);
