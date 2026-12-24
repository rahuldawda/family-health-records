import type { Point } from '@fhr/core';

/** STORY-114: the screen marks a point whose value was corrected; the point sentence of core reads the same field. */
export const isCorrected = (pt: Point): boolean => (pt as Point & { corrected?: boolean }).corrected === true;
