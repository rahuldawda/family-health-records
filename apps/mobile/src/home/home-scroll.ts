// S5-B8 (STORY-028, contract section 3): Back from a trend returns Home to the card it was opened from. TalkBack focus alone does not move the page, so the card is also scrolled into view.
// The scroll view that holds Home (Standard Home, the Calm tab, or the Calm shell at large text) registers itself here; nothing else is kept.
import type { ComponentRef } from 'react';
import type { ScrollView, View } from 'react-native';

type Scroller = ComponentRef<typeof ScrollView>;
let scroller: Scroller | null = null;

/** The `ref` of a scroll view that holds Home. */
export const setHomeScroller = (s: Scroller | null): void => { scroller = s; };

/** Scrolls Home so that `card` starts `gap` below the top, then calls `then`. With no scroll view, or when the card cannot be measured, `then` is still called (focus never depends on the scroll). */
export function scrollHomeTo(card: ComponentRef<typeof View> | null, gap: number, then: () => void): void {
  const s = scroller;
  const content = s?.getInnerViewRef?.() ?? null;
  if (!s || !card || !content || typeof card.measureLayout !== 'function') { then(); return; }
  card.measureLayout(content, (_x, y) => { s.scrollTo({ y: Math.max(0, y - gap), animated: false }); then(); }, then);
}
