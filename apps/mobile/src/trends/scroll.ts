// STORY-026: the list and the trend screens are drawn in one scroll area (the page's own, or the Calm shell's at large text), so each step has to move it: a new screen opens at its top, and Back returns to what was pressed.
import { useContext, useEffect, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, type ScrollView, type View } from 'react-native';
import { space } from '@fhr/ui';
import { InShellScroll, ShellScrollRef } from '../CalmShell.tsx';
import { useTopWhenStopped } from '../top-on-change.ts';
import { focusNode } from '../upload/focus.ts';

/** Gives a pressable row or button of the list its `focusRef`, by testID. */
export type RowRef = (id: string) => (node: unknown) => void;

/** `top` after a step forward; `back` to the pressed element after a step back. Nothing is pending on the Trends tab as it first appears. */
type Pending = { top: true } | { back: string } | null;

/** `step` names the screen being drawn: after a step forward it is scrolled to its top. */
/** `onGone`: what was pressed is no longer in the list on Back (a value corrected to another test). */
export function useTrendsScroll(step: string, startsOnTrend: boolean, onGone: () => void) {
  const inShell = useContext(InShellScroll);
  const shell = useContext(ShellScrollRef);
  const own = useRef<ComponentRef<typeof ScrollView>>(null);
  useTopWhenStopped(own, !inShell);
  const viewHeight = useRef<number | null>(null); // of the page's own scroll area
  const pageTop = useRef<number | null>(null); // where the page starts in the shell's content
  const nodes = useRef(new Map<string, unknown>());
  const pending = useRef<Pending>(startsOnTrend ? { top: true } : null);
  const scroller = () => (inShell ? shell?.current : own.current);

  const toTop = () => {
    const y = inShell ? pageTop.current : 0;
    if (pending.current === null || !('top' in pending.current) || y === null) return;
    pending.current = null;
    scroller()?.scrollTo({ y, animated: false });
  };
  const toPressed = () => {
    if (pending.current === null || !('back' in pending.current)) return;
    const id = pending.current.back;
    const node = nodes.current.get(id) as ComponentRef<typeof View> | undefined;
    const s = scroller();
    const content = s?.getInnerViewRef?.() ?? null;
    if (!s || !content) return;
    // gone after the list's first layout: the page's top, and nothing is left waiting for it to come back
    const gone = () => { pending.current = { top: true }; toTop(); onGone(); };
    if (!node || typeof node.measureLayout !== 'function') { gone(); return; }
    node.measureLayout(content, (_x, y, _w, height) => {
      pending.current = null;
      // an element that is already on the first screen leaves the title in view
      const first = !inShell && viewHeight.current !== null && y + height <= viewHeight.current;
      s.scrollTo({ y: first ? 0 : Math.max(0, y - space[2]), animated: false });
      setTimeout(() => focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, node), 100);
    }, gone);
  };

  useEffect(() => { toTop(); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  const rowRef: RowRef = (id) => (node) => { if (node) nodes.current.set(id, node); else nodes.current.delete(id); };
  return {
    inShell,
    own,
    rowRef,
    opened: () => { pending.current = { top: true }; },
    closed: (from: string | undefined) => { pending.current = from ? { back: from } : null; },
    onViewLayout: (e: { nativeEvent: { layout: { height: number } } }) => { viewHeight.current = e.nativeEvent.layout.height; },
    onPageLayout: (e: { nativeEvent: { layout: { y: number } } }) => { pageTop.current = e.nativeEvent.layout.y; toTop(); },
    /** The list is measured: now the pressed element has a position. */
    onListLayout: toPressed,
  };
}
