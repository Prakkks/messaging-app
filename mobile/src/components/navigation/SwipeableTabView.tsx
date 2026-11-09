/**
 * SwipeableTabView.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Clean, lightweight screen wrapper that eliminates gesture lag and prevents
 * views from getting stuck during navigation.
 */

import React from 'react';
import {
  View,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

interface SwipeableTabViewProps {
  children: React.ReactNode;
  /** Ordered array of route names e.g. ['inbox', 'directory', 'broadcast', 'profile'] */
  tabs?: string[];
  /** Active tab name matching one of the items in tabs */
  activeTab?: string;
  /** Base route prefix e.g. '/(admin)' or '/(super-admin)' or '/(customer)' */
  basePath?: string;
  style?: StyleProp<ViewStyle>;
  /** Optional vertical range to ignore */
  ignoreYRange?: { min: number; max: number };
}

export function SwipeableTabView({ children, style }: SwipeableTabViewProps) {
  return <View style={[styles.container, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
