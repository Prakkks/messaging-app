import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  PanResponder,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';
import { getCasinoPalette } from '../../theme/casino';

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
  pauseOnTouch?: boolean;
  variant?: 'default' | 'casino';
  style?: ViewStyle;
}

function wrapOffset(val: number, width: number): number {
  if (width <= 0) return 0;
  let wrapped = val % width;
  if (wrapped > 0) wrapped -= width;
  if (Object.is(wrapped, -0)) wrapped = 0;
  return wrapped;
}

export function MovingStripeBanner({
  items,
  onPressItem,
  durationMs = 42000,
  pauseOnTouch = true,
  variant = 'default',
  style,
}: MovingStripeBannerProps) {
  const { colors, typography, radius, mode } = useTheme();
  const isDark = mode === 'dark';
  const isCasino = variant === 'casino';
  const casino = useMemo(() => getCasinoPalette(isDark), [isDark]);

  const [contentWidth, setContentWidth] = useState(0);
  const [trackWidth, setTrackWidth] = useState(0);
  const [isPausedUI, setIsPausedUI] = useState(false);

  const animatedX = useRef(new Animated.Value(0)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);
  const mountedRef = useRef(true);
  const runIdRef = useRef(0);

  const contentWidthRef = useRef(0);
  contentWidthRef.current = contentWidth;

  const currentXRef = useRef(0);
  const dragStartOffsetRef = useRef(0);
  const cycleStartTimeRef = useRef(0);
  const cycleStartXRef = useRef(0);

  const isTouchingRef = useRef(false);
  const isTapPausedRef = useRef(false);
  const touchStartTimeRef = useRef(0);
  const touchLocationXRef = useRef(0);
  const maxDragRef = useRef(0);
  const itemBoundsRef = useRef<Array<{ x: number; width: number }>>([]);

  // Filter out empty items
  const validItems = useMemo(() => {
    if (!Array.isArray(items)) return [];
    return items.filter((item) => {
      if (!item) return false;
      if (typeof item === 'string') return item.trim().length > 0;
      return Boolean(item.title && item.title.trim().length > 0);
    });
  }, [items]);

  const validItemsRef = useRef(validItems);
  validItemsRef.current = validItems;

  const onPressItemRef = useRef(onPressItem);
  onPressItemRef.current = onPressItem;

  const pauseOnTouchRef = useRef(pauseOnTouch);
  pauseOnTouchRef.current = pauseOnTouch;

  const durationMsRef = useRef(durationMs);
  durationMsRef.current = durationMs;

  const itemsSignature = useMemo(() => {
    return validItems
      .map((i) => (typeof i === 'string' ? i : `${i.id || ''}:${i.title}`))
      .join('|');
  }, [validItems]);

  const computeEstimatedX = useCallback(() => {
    const width = contentWidthRef.current;
    const dur = durationMsRef.current;
    if (width <= 0 || dur <= 0 || cycleStartTimeRef.current <= 0) {
      return currentXRef.current;
    }
    const elapsed = Date.now() - cycleStartTimeRef.current;
    const delta = (elapsed / dur) * width;
    return wrapOffset(cycleStartXRef.current - delta, width);
  }, []);

  const stopMarquee = useCallback(() => {
    runIdRef.current += 1;
    const estX = computeEstimatedX();
    currentXRef.current = estX;
    dragStartOffsetRef.current = estX;

    if (animRef.current) {
      animRef.current.stop();
      animRef.current = null;
    }

    animatedX.stopAnimation((nativeVal) => {
      const width = contentWidthRef.current;
      if (!mountedRef.current || width <= 0) return;
      const resolved = Number.isFinite(nativeVal) ? wrapOffset(nativeVal, width) : estX;
      // Only snap if user hasn't already begun dragging horizontally
      if (maxDragRef.current < 3) {
        currentXRef.current = resolved;
        dragStartOffsetRef.current = resolved;
        animatedX.setValue(resolved);
      }
    });
  }, [animatedX, computeEstimatedX]);

  const startMarquee = useCallback(() => {
    const width = contentWidthRef.current;
    const dur = durationMsRef.current;
    if (!mountedRef.current || width <= 0 || validItemsRef.current.length === 0) return;
    if (isTouchingRef.current || isTapPausedRef.current) return;

    runIdRef.current += 1;
    const myRunId = runIdRef.current;

    if (animRef.current) {
      animRef.current.stop();
      animRef.current = null;
    }

    const startX = wrapOffset(currentXRef.current, width);
    currentXRef.current = startX;
    animatedX.setValue(startX);

    cycleStartXRef.current = startX;
    cycleStartTimeRef.current = Date.now();

    const remainingDist = width + startX; // always in (0, width]
    const remainingMs = Math.max(16, Math.round((remainingDist / width) * dur));

    const finishCycle = Animated.timing(animatedX, {
      toValue: -width,
      duration: remainingMs,
      easing: Easing.linear,
      useNativeDriver: true,
    });

    animRef.current = finishCycle;
    finishCycle.start(({ finished }) => {
      if (!finished || !mountedRef.current || runIdRef.current !== myRunId) return;
      if (isTouchingRef.current || isTapPausedRef.current) return;

      currentXRef.current = 0;
      animatedX.setValue(0);
      cycleStartXRef.current = 0;
      cycleStartTimeRef.current = Date.now();

      const loop = Animated.loop(
        Animated.timing(animatedX, {
          toValue: -width,
          duration: dur,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      animRef.current = loop;
      loop.start();
    });
  }, [animatedX]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runIdRef.current += 1;
      if (animRef.current) {
        animRef.current.stop();
        animRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    itemBoundsRef.current = [];
  }, [itemsSignature]);

  useEffect(() => {
    if (contentWidth <= 0 || validItems.length === 0) {
      if (animRef.current) {
        animRef.current.stop();
        animRef.current = null;
      }
      return;
    }

    currentXRef.current = 0;
    cycleStartXRef.current = 0;
    cycleStartTimeRef.current = 0;
    isTapPausedRef.current = false;
    setIsPausedUI(false);
    animatedX.setValue(0);
    startMarquee();

    return () => {
      runIdRef.current += 1;
      if (animRef.current) {
        animRef.current.stop();
        animRef.current = null;
      }
    };
  }, [contentWidth, durationMs, itemsSignature, validItems.length, animatedX, startMarquee]);

  const handleTap = useCallback((locationX: number) => {
    const pressHandler = onPressItemRef.current;
    const list = validItemsRef.current;
    const width = contentWidthRef.current;

    if (pressHandler && list.length > 0) {
      let matchedItem = list[0];
      if (width > 0 && itemBoundsRef.current.length > 0) {
        const contentPos = (((locationX - currentXRef.current) % width) + width) % width;
        const foundIdx = itemBoundsRef.current.findIndex(
          (b) => b && contentPos >= b.x && contentPos <= b.x + b.width
        );
        if (foundIdx >= 0 && list[foundIdx]) {
          matchedItem = list[foundIdx];
        }
      }
      if (!isTapPausedRef.current) {
        setIsPausedUI(false);
        startMarquee();
      }
      pressHandler(matchedItem);
      return;
    }

    // No item press handler: tapping toggles persistent pause/resume
    if (pauseOnTouchRef.current) {
      isTapPausedRef.current = !isTapPausedRef.current;
      setIsPausedUI(isTapPausedRef.current);
      if (!isTapPausedRef.current) {
        startMarquee();
      }
    }
  }, [startMarquee]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: (_, g) =>
        Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
      onPanResponderGrant: (evt) => {
        isTouchingRef.current = true;
        touchStartTimeRef.current = Date.now();
        touchLocationXRef.current = evt.nativeEvent.locationX ?? 0;
        maxDragRef.current = 0;

        if (pauseOnTouchRef.current) {
          setIsPausedUI(true);
          stopMarquee();
        }
      },
      onPanResponderMove: (_, g) => {
        maxDragRef.current = Math.max(maxDragRef.current, Math.abs(g.dx), Math.abs(g.dy));
        const width = contentWidthRef.current;
        if (pauseOnTouchRef.current && width > 0 && Math.abs(g.dx) > 3) {
          const nextX = wrapOffset(dragStartOffsetRef.current + g.dx, width);
          currentXRef.current = nextX;
          animatedX.setValue(nextX);
        }
      },
      onPanResponderRelease: (_, g) => {
        isTouchingRef.current = false;
        const elapsed = Date.now() - touchStartTimeRef.current;
        const isTap =
          elapsed < 260 &&
          maxDragRef.current < 6 &&
          Math.abs(g.dx) < 6 &&
          Math.abs(g.dy) < 6;

        if (isTap) {
          handleTap(touchLocationXRef.current);
          return;
        }

        if (!isTapPausedRef.current) {
          setIsPausedUI(false);
          startMarquee();
        }
      },
      onPanResponderTerminate: () => {
        isTouchingRef.current = false;
        if (!isTapPausedRef.current) {
          setIsPausedUI(false);
          startMarquee();
        }
      },
    })
  ).current;

  if (validItems.length === 0) {
    return null;
  }

  const repeatCount =
    contentWidth > 0
      ? Math.min(8, Math.max(2, Math.ceil((trackWidth || 420) / contentWidth) + 1))
      : 2;

  const renderItemContent = (
    item: string | StripeBannerItem,
    index: number,
    measureBounds = false
  ) => {
    const text = typeof item === 'string' ? item : item.title;

    return (
      <View
        key={`item-${index}`}
        onLayout={
          measureBounds
            ? (e) => {
                itemBoundsRef.current[index] = {
                  x: e.nativeEvent.layout.x,
                  width: e.nativeEvent.layout.width,
                };
              }
            : undefined
        }
        style={styles.tickerItem}
      >
        <Text
          style={[
            styles.tickerText,
            {
              color: isCasino
                ? isDark
                  ? '#F8ECD1'
                  : casino.textPrimary
                : isDark
                ? colors.palette.amber[100]
                : colors.palette.blue[950],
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
            {
              color: isCasino
                ? casino.goldPrimary
                : isDark
                ? colors.palette.amber[400]
                : colors.palette.amber[600],
            },
          ]}
        >
          ✦
        </Text>
      </View>
    );
  };

  return (
    <View style={{ width: '100%', overflow: 'hidden' }}>
      {/*
        COMPLETELY ISOLATED STATIC MEASUREMENT NODE:
        - Never animated
        - Measures exact unconstrained natural width of singleSet and per-item hit bounds
      */}
      <View pointerEvents="none" style={styles.hiddenMeasurementTrack}>
        <View
          style={styles.singleSet}
          onLayout={(e) => {
            const w = Math.round(e.nativeEvent.layout.width);
            if (w > 0 && Math.abs(w - contentWidth) > 1) {
              setContentWidth(w);
            }
          }}
        >
          {validItems.map((item, idx) => renderItemContent(item, idx, true))}
        </View>
      </View>

      {/* VISIBLE ACCENT TICKER BAR */}
      <View
        style={[
          styles.container,
          {
            backgroundColor: isCasino
              ? isDark
                ? 'rgba(18, 22, 32, 0.92)'
                : '#FFF9EC'
              : isDark
              ? 'rgba(245, 158, 11, 0.10)'
              : colors.palette.amber[100],
            borderColor: isCasino
              ? casino.cardGoldBorder
              : isDark
              ? 'rgba(245, 158, 11, 0.35)'
              : `${colors.palette.amber[500]}60`,
            borderRadius: radius.full,
          },
          style,
        ]}
      >
        {/*
          TOUCHABLE / SWIPEABLE ANIMATED TRACK:
          - pointerEvents="box-only" prevents inner Text views from blocking touch pause or altering locationX
          - Holding finger pauses in-place; dragging scrubs horizontally; releasing resumes smoothly
        */}
        <View
          style={styles.trackWindow}
          pointerEvents="box-only"
          onLayout={(e) => {
            const w = Math.round(e.nativeEvent.layout.width);
            if (w > 0 && Math.abs(w - trackWidth) > 1) {
              setTrackWidth(w);
            }
          }}
          {...panResponder.panHandlers}
        >
          <Animated.View style={[styles.trackRow, { transform: [{ translateX: animatedX }] }]}>
            {Array.from({ length: repeatCount }).map((_, copyIdx) => (
              <View key={`copy-${copyIdx}`} style={styles.singleSet}>
                {validItems.map((item, idx) =>
                  renderItemContent(item, idx + copyIdx * validItems.length, false)
                )}
              </View>
            ))}
          </Animated.View>
        </View>

        {/* Subtle Pause Indicator when touched or tap-paused */}
        {isPausedUI && (
          <View
            pointerEvents="none"
            style={[
              styles.pausePill,
              {
                backgroundColor: isDark
                  ? 'rgba(245, 158, 11, 0.25)'
                  : 'rgba(217, 119, 6, 0.18)',
              },
            ]}
          >
            <Ionicons
              name="pause"
              size={10}
              color={isDark ? colors.palette.amber[400] : colors.palette.amber[600]}
            />
          </View>
        )}
      </View>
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
    height: '100%',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  pausePill: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
    marginRight: 2,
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
