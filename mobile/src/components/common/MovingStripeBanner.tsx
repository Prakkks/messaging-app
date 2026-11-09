import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Easing,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';

export interface StripeBannerItem {
  id: string;
  title: string;
  tag?: string;
}

export interface MovingStripeBannerProps {
  items: Array<string | StripeBannerItem>;
  onPressItem?: (item: string | StripeBannerItem) => void;
  badgeLabel?: string;
  badgeIcon?: keyof typeof Ionicons.glyphMap;
  durationMs?: number;
  style?: ViewStyle;
}

export function MovingStripeBanner({
  items,
  onPressItem,
  badgeLabel = 'UPDATES',
  badgeIcon = 'flash',
  durationMs = 42000,
  style,
}: MovingStripeBannerProps) {
  const { colors, typography, radius, mode } = useTheme();
  const isDark = mode === 'dark';

  const [contentWidth, setContentWidth] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const animatedX = useRef(new Animated.Value(0)).current;
  const loopAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  // Filter out empty items
  const validItems = useMemo(() => {
    if (!Array.isArray(items)) return [];
    return items.filter((item) => {
      if (!item) return false;
      if (typeof item === 'string') return item.trim().length > 0;
      return Boolean(item.title && item.title.trim().length > 0);
    });
  }, [items]);

  const itemsSignature = useMemo(() => {
    return validItems
      .map((i) => (typeof i === 'string' ? i : `${i.id || ''}:${i.title}`))
      .join('|');
  }, [validItems]);

  useEffect(() => {
    if (contentWidth <= 0 || isPaused || validItems.length === 0) {
      if (loopAnimRef.current) {
        loopAnimRef.current.stop();
        loopAnimRef.current = null;
      }
      return;
    }

    animatedX.setValue(0);
    const loop = Animated.loop(
      Animated.timing(animatedX, {
        toValue: -contentWidth,
        duration: durationMs,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loopAnimRef.current = loop;
    loop.start();

    return () => {
      loop.stop();
      loopAnimRef.current = null;
    };
  }, [contentWidth, isPaused, durationMs, itemsSignature, animatedX]);

  if (validItems.length === 0) {
    return null;
  }

  const renderItemContent = (item: string | StripeBannerItem, index: number) => {
    const text = typeof item === 'string' ? item : item.title;
    const tag = typeof item === 'object' ? item.tag : undefined;

    return (
      <Pressable
        key={`item-${index}`}
        onPress={() => onPressItem?.(item)}
        style={({ pressed }) => [styles.tickerItem, pressed && { opacity: 0.65 }]}
      >
        {/* {Boolean(tag) && (
          <View
            style={[
              styles.tagBadge,
              {
                backgroundColor: isDark
                  ? `${colors.palette.amber[500]}25`
                  : `${colors.palette.amber[600]}18`,
                borderColor: colors.palette.amber[500],
              },
            ]}
          >
            <Text
              style={[
                styles.tagText,
                {
                  color: isDark ? colors.palette.amber[400] : colors.palette.amber[600],
                  fontFamily: typography.fontFamily.bold,
                },
              ]}
            >
              {tag}
            </Text>
          </View>
        )} */}
        <Text
          style={[
            styles.tickerText,
            {
              color: isDark ? colors.palette.amber[100] : colors.palette.blue[950],
              fontFamily: typography.fontFamily.medium,
            },
          ]}
          numberOfLines={1}
        >
          {text}
        </Text>
        <Text
          style={[
            styles.separatorBullet,
            { color: isDark ? colors.palette.amber[400] : colors.palette.amber[600] },
          ]}
        >
          ✦
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={{ width: '100%', overflow: 'hidden' }}>
      {/* 
        COMPLETELY ISOLATED STATIC MEASUREMENT NODE:
        - Never animated
        - Measures exact unconstrained natural width of singleSet (with alignSelf: 'flex-start' so it is never clamped to screen width)
      */}
      <View
        pointerEvents="none"
        style={styles.hiddenMeasurementTrack}
      >
        <View
          style={styles.singleSet}
          onLayout={(e) => {
            const w = Math.round(e.nativeEvent.layout.width);
            if (w > 0 && Math.abs(w - contentWidth) > 1) {
              setContentWidth(w);
            }
          }}
        >
          {validItems.map((item, idx) => renderItemContent(item, idx))}
        </View>
      </View>

      {/* VISIBLE ACCENT TICKER BAR */}
      <Pressable
        onPressIn={() => setIsPaused(true)}
        onPressOut={() => setIsPaused(false)}
        style={[
          styles.container,
          {
            backgroundColor: isDark
              ? 'rgba(245, 158, 11, 0.10)'
              : colors.palette.amber[100],
            borderColor: isDark
              ? 'rgba(245, 158, 11, 0.35)'
              : `${colors.palette.amber[500]}60`,
            borderRadius: radius.full,
          },
          style,
        ]}
      >
        {/* 
          ANIMATED TRACK:
          - Pure native driver translation with zero layout events during loop
        */}
        <View style={styles.trackWindow}>
          <Animated.View style={[styles.trackRow, { transform: [{ translateX: animatedX }] }]}>
            <View style={styles.singleSet}>
              {validItems.map((item, idx) => renderItemContent(item, idx))}
            </View>
            <View style={styles.singleSet}>
              {validItems.map((item, idx) => renderItemContent(item, idx + validItems.length))}
            </View>
            {contentWidth > 0 && contentWidth < 500 && (
              <View style={styles.singleSet}>
                {validItems.map((item, idx) => renderItemContent(item, idx + validItems.length * 2))}
              </View>
            )}
          </Animated.View>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 28, // Ultra-compact height
    overflow: 'hidden',
    borderWidth: 1,
    paddingHorizontal: 5,
  },
  badgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginRight: 6,
    zIndex: 2,
  },
  badgeText: {
    fontSize: 9,
    letterSpacing: 0.5,
  },
  trackWindow: {
    flex: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
  },
  singleSet: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    flexWrap: 'nowrap',
    paddingRight: 28, // Clean breathing gap between cycle A and cycle B
  },
  tickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    marginRight: 4,
  },
  tagBadge: {
    borderWidth: 0.5,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    marginRight: 5,
  },
  tagText: {
    fontSize: 9,
    textTransform: 'uppercase',
  },
  tickerText: {
    fontSize: 11,
    flexShrink: 0,
  },
  separatorBullet: {
    fontSize: 9,
    marginHorizontal: 8,
    flexShrink: 0,
  },
  hiddenMeasurementTrack: {
    position: 'absolute',
    opacity: 0,
    top: 0,
    left: 0,
    alignSelf: 'flex-start', // Allows natural horizontal expansion beyond screen width
    zIndex: -999,
    flexDirection: 'row',
    flexWrap: 'nowrap',
  },
});
