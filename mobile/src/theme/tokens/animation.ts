import { Easing } from 'react-native';

/**
 * Animation tokens.
 * Durations in ms and reusable easing curves for Animated / Reanimated.
 */
export const animation = {
  duration: {
    instant: 0,
    fast:    150,
    normal:  250,
    slow:    400,
    slower:  600,
  },

  easing: {
    // Standard ease-in-out — most UI transitions
    ease:      Easing.inOut(Easing.quad),
    // Sharp deceleration — elements entering the screen
    decelerate: Easing.out(Easing.cubic),
    // Sharp acceleration — elements leaving the screen
    accelerate: Easing.in(Easing.cubic),
    // Linear — progress bars, loaders
    linear:    Easing.linear,
  },

  // Spring config for Reanimated withSpring()
  spring: {
    gentle: {
      damping:   18,
      stiffness: 120,
      mass:      1,
    },
    bouncy: {
      damping:   12,
      stiffness: 200,
      mass:      0.8,
    },
    snappy: {
      damping:   24,
      stiffness: 300,
      mass:      0.9,
    },
  },
} as const;

export type Animation = typeof animation;
