/**
 * Spacing tokens — 4pt base grid.
 * Use spacing[n] everywhere for margins, paddings, and gaps.
 * spacing[4] = 16dp (base unit).
 */
export const spacing = {
  0:   0,
  0.5: 2,
  1:   4,
  1.5: 6,
  2:   8,
  3:   12,
  4:   16,
  5:   20,
  6:   24,
  7:   28,
  8:   32,
  9:   36,
  10:  40,
  12:  48,
  16:  64,
  20:  80,
  24:  96,
  32:  128,
} as const;

export type Spacing = typeof spacing;
export type SpacingKey = keyof Spacing;
