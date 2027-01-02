/**
 * The `ref` of the words that stand first while a page reads ("Loading results..."): whoever has scrolled meanwhile stays there when the results come. React takes the words and the grey lines away before it puts the results
 * in, so within that one change the page is short. WebKit measures it just then (when the field of "Find a test" comes in) and moves it up to what is left of it; the results then stand below, and the place is lost (STORY-073).
 * React gives up this ref before it takes the words away: that is the place. The microtask runs when the results are in and before anything is painted; it goes back there, on the same page only.
 */
export const keepsPlace = (_: HTMLElement | null) => {
  const path = location.pathname;
  return (): void => {
    const y = window.scrollY;
    if (!(y > 0)) return;
    queueMicrotask(() => { if (location.pathname === path && window.scrollY < y) window.scrollTo(0, y); });
  };
};
