/** Scrolls to the top of a page that has just been opened: the window's top or, where the Calm shell's rows stand above the page (large text, a short window), the page's own top. The rows stay above, to scroll or tab back to. */
export function scrollToPageTop(): void {
  const tabs = globalThis.document?.querySelector?.('.calm-tabs');
  const page = tabs && globalThis.getComputedStyle?.(tabs).position === 'static' ? document.querySelector('.calm-offline') ?? document.querySelector('.calm-main') : null;
  globalThis.window?.scrollTo?.(0, page ? page.getBoundingClientRect().top + window.scrollY : 0);
}
