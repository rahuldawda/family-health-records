/** A view's place on the screen (measureInWindow). */
export interface Box { y: number; height: number }

/** Where the form's scroll has to stand so that a field, its label and its message show; the label gives way when all three do not fit (EMERGENCY-FORM-END section 1). `offset` is where it stands now. */
export function scrollToShow(view: Box, offset: number, from: Box | undefined, field: Box, to: Box | undefined): number {
  const span = (boxes: (Box | undefined)[]) => {
    const there = boxes.filter((b): b is Box => !!b);
    return { top: Math.min(...there.map((b) => b.y)), bottom: Math.max(...there.map((b) => b.y + b.height)) };
  };
  const all = span([from, field, to]);
  const { top, bottom } = all.bottom - all.top <= view.height ? all : span([field, to]);
  const end = view.y + view.height;
  const by = top < view.y ? top - view.y : bottom > end ? Math.min(bottom - end, top - view.y) : 0;
  return Math.max(0, offset + by);
}
