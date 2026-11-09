/**
 * NetworkStatusBar.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * WhatsApp / Facebook Messenger-style Top Connection Status Banner.
 *
 * Behaviors:
 *  - When offline: slides down with an amber banner ("Waiting for network...").
 *  - When restored: smoothly turns green ("Back online") for 2s before sliding away.
 *  - When online: completely collapses to 0 height with zero layout impact.
 */

import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';

export interface NetworkStatusBarProps {
  customMessage?: string;
}

export function NetworkStatusBar({ customMessage }: NetworkStatusBarProps) {
  const { typography, mode } = useTheme();
  const { isOffline, showConnectedBanner } = useNetworkStatus();
  const heightAnim = useRef(new Animated.Value(0)).current;
  const isDark = mode === 'dark';

  const shouldBeVisible = isOffline || showConnectedBanner;

  useEffect(() => {
    Animated.timing(heightAnim, {
      toValue: shouldBeVisible ? 32 : 0,
      duration: 220,
      useNativeDriver: false,
    }).start();
  }, [shouldBeVisible, heightAnim]);

  if (!shouldBeVisible) {
    return null;
  }

  const isGreen = !isOffline && showConnectedBanner;
  const backgroundColor = isGreen
    ? '#059669' // Emerald 600
    : isDark
    ? '#78350f' // Amber 900
    : '#d97706'; // Amber 600

  return (
    <Animated.View
      style={[
        styles.container,
        {
          height: heightAnim,
          backgroundColor,
          overflow: 'hidden',
        },
      ]}
    >
      <View style={styles.contentRow}>
        {isGreen ? (
          <Ionicons name="checkmark-circle" size={14} color="#FFFFFF" style={{ marginRight: 6 }} />
        ) : (
          <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 7, transform: [{ scale: 0.75 }] }} />
        )}

        <Text
          numberOfLines={1}
          style={[
            styles.text,
            {
              fontFamily: typography.fontFamily.medium,
            },
          ]}
        >
          {isGreen
            ? 'Back online'
            : customMessage || 'Waiting for network...'}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 99,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 12,
    letterSpacing: 0.2,
  },
});

