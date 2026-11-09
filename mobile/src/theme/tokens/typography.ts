/**
 * Typography tokens.
 * Font families, sizes, weights, and line-heights.
 * Use via theme.typography — never hardcode font values in components.
 */
export const typography = {
  // Font families (loaded via expo-font)
  fontFamily: {
    regular:  'Inter_400Regular',
    medium:   'Inter_500Medium',
    semiBold: 'Inter_600SemiBold',
    bold:     'Inter_700Bold',
  },

  // Type scale (px / dp)
  fontSize: {
    xs:   10,
    sm:   12,
    base: 14,
    md:   16,
    lg:   18,
    xl:   20,
    '2xl': 24,
    '3xl': 30,
    '4xl': 36,
    '5xl': 48,
  },

  // Font weights (as string — React Native requires string for fontWeight)
  fontWeight: {
    regular:  '400' as const,
    medium:   '500' as const,
    semiBold: '600' as const,
    bold:     '700' as const,
  },

  // Line heights (multiplier of fontSize — apply manually per component)
  lineHeight: {
    tight:   1.25,
    snug:    1.375,
    normal:  1.5,
    relaxed: 1.625,
    loose:   2,
  },

  // Letter spacing
  letterSpacing: {
    tight:  -0.5,
    normal: 0,
    wide:   0.5,
    wider:  1,
    widest: 2,
  },
} as const;

export type Typography = typeof typography;
