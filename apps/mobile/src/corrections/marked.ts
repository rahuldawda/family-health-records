import type { Point } from '@fhr/core';

/** STORY-134: a person added the value; the app did not read it. */
export const isTyped = (x: { id: string }): boolean => (x as { typed?: boolean }).typed === true;

/** STORY-114: the screen marks a point whose value was corrected; the point sentence of core reads the same field. */
export const isCorrected = (pt: Point): boolean => (pt as Point & { corrected?: boolean }).corrected === true;
