

import { colors } from './colors';

/**
 * Shadow/elevation tokens.
 * Cross-platform: iOS uses shadow props, Android uses elevation.
 */

interface ShadowStyle {
  shadowColor: string;
  shadowOffset: { width: number; height: number };
  shadowOpacity: number;
  shadowRadius: number;
  elevation: number;
}

const makeShadow = (
  offsetY: number,
  blur: number,
  opacity: number,
  elevation: number,
): ShadowStyle => ({
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: offsetY },
  shadowOpacity: opacity,
  shadowRadius: blur,
  elevation,
});

export const shadows = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  xs:  makeShadow(1,  2,  0.05, 1),
  sm:  makeShadow(1,  3,  0.10, 2),
  md:  makeShadow(2,  6,  0.12, 4),
  lg:  makeShadow(4,  10, 0.15, 8),
  xl:  makeShadow(8,  16, 0.18, 12),
  '2xl': makeShadow(12, 24, 0.22, 20),
} as const;

export type Shadows = typeof shadows;
export type ShadowKey = keyof Shadows;
