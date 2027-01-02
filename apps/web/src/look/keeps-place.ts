/**
 * The `ref` of the words that stand first while a page reads ("Loading results..."): whoever has scrolled meanwhile stays there when the results come. React takes the words and the grey lines away before it puts the results
 * in, so within that one change the page is short. WebKit measures it just then (when the field of "Find a test" comes in) and moves it up to what is left of it; the results then stand below, and the place is lost (STORY-073).
 * React gives up this ref before it takes the words away: from there the page stays as high as it is scrolled until the results are in. The microtask runs after them and before anything is painted.
 */
export const keepsPlace = (_: HTMLElement | null) => (): void => {
  if (!(window.scrollY > 0)) return;
  const { body } = document;
  body.style.minHeight = `${Math.ceil(window.scrollY + window.innerHeight)}px`;
  queueMicrotask(() => { body.style.removeProperty('min-height'); });
};
