// STORY-014 AC-2: the port of modules/fhr-keyboard-inset. The native view reports how many dp of its own area the keyboard covers (0 when closed, or when the system already resized the window).
export interface KeyboardOverlapEvent { height: number }
export function keyboardOverlap(event: unknown): number {
  const height = (event as Partial<KeyboardOverlapEvent> | null | undefined)?.height;
  return typeof height === 'number' && Number.isFinite(height) && height > 0 ? height : 0;
}
