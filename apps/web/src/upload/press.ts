// STORY-010 (design): a field being typed in is not left by the press itself, or its check would start, and move what is under the pointer, between the button going down and up.
// Anywhere else the press is left alone, so the button takes the focus (STORY-009: it stays there if the save fails).
export function stay(e: { preventDefault: () => void }): void {
  if ((document.activeElement as { tagName?: string } | null)?.tagName === 'INPUT') e.preventDefault();
}

/** The press is through: the focus goes to the button, which leaves the field only now. Before the action, so that an action that moves the focus wins. */
export function take(e?: { currentTarget?: { focus?: () => void } }): void {
  e?.currentTarget?.focus?.();
}
