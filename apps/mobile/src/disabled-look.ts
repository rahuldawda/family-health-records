import type { ColorScheme } from '@fhr/ui';

/** STORY-103 AC11: a disabled control keeps opacity 1. A filled one takes the grey fill, filled and outlined the pale border; its words are drawn in `onSurfaceVariant`. The reason line stays with it. */
export const disabledBox = (c: ColorScheme, filled: boolean) => ({ backgroundColor: filled ? c.surfaceContainerHigh : 'transparent', borderColor: c.outlineVariant, borderWidth: 1.5 }) as const;
