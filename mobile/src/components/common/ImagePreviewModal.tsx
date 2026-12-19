import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Dimensions,
  Animated,
  Platform,
  PanResponder,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, colors as themeColors } from '../../theme/index';
import { getInitials, resolveAvatarUrl, resolveHighResMediaUrl } from '../../utils/formatters';
import { savePhotoToDevice } from '../../utils/mediaSave';

export interface ImagePreviewModalProps {
  visible: boolean;
  avatarKey?: string | null;
  imageUrl?: string | null;
  name?: string;
  subtitle?: string;
  initials?: string;
  backgroundColor?: string;
  useModal?: boolean;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 5;

function getTouchDistance(touches: readonly any[]): number {
  if (!touches || touches.length < 2) return 0;
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.hypot(dx, dy);
}

export function ImagePreviewModal({
  visible,
  avatarKey,
  imageUrl,
  name,
  subtitle,
  initials,
  backgroundColor,
  useModal = true,
  onClose,
}: ImagePreviewModalProps) {
  const { typography } = useTheme();
  const insets = useSafeAreaInsets();

  const [imageError, setImageError] = useState(false);
  const [useFallbackStdUrl, setUseFallbackStdUrl] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const zoomAnim = useRef(new Animated.Value(1)).current;
  const panXAnim = useRef(new Animated.Value(0)).current;
  const panYAnim = useRef(new Animated.Value(0)).current;

  const currentScaleRef = useRef(1);
  const currentPanXRef = useRef(0);
  const currentPanYRef = useRef(0);

  const pinchStartDistRef = useRef(0);
  const pinchStartScaleRef = useRef(1);
  const dragStartPanXRef = useRef(0);
  const dragStartPanYRef = useRef(0);
  const isPinchingRef = useRef(false);
  const maxMoveDeltaRef = useRef(0);
  const lastTapTimeRef = useRef(0);

  const rawUrl = imageUrl || avatarKey;
  const stdUrl = resolveAvatarUrl(rawUrl || undefined);
  const hdUrl = resolveHighResMediaUrl(rawUrl || undefined);
  const activeDisplayUrl = useFallbackStdUrl ? stdUrl : hdUrl || stdUrl;

  const windowDim = Dimensions.get('window');
  const isLandscape = windowDim.width > windowDim.height;
  const imageWidth = windowDim.width;
  const imageHeight = isLandscape
    ? windowDim.height - 120
    : Math.min(windowDim.height * 0.76, windowDim.height - 160);

  const clampPan = useCallback(
    (x: number, y: number, scale: number) => {
      if (scale <= 1) return { x: 0, y: 0 };
      const maxX = ((scale - 1) * imageWidth) / 2;
      const maxY = ((scale - 1) * imageHeight) / 2;
      return {
        x: Math.max(-maxX, Math.min(maxX, x)),
        y: Math.max(-maxY, Math.min(maxY, y)),
      };
    },
    [imageWidth, imageHeight]
  );

  const animateToTransform = useCallback(
    (targetScale: number, targetX = 0, targetY = 0) => {
      const clampedScale = Number(
        Math.max(MIN_SCALE, Math.min(MAX_SCALE, targetScale)).toFixed(2)
      );
      const clampedPan = clampPan(targetX, targetY, clampedScale);

      currentScaleRef.current = clampedScale;
      currentPanXRef.current = clampedPan.x;
      currentPanYRef.current = clampedPan.y;
      setZoomScale(clampedScale);

      Animated.parallel([
        Animated.spring(zoomAnim, {
          toValue: clampedScale,
          useNativeDriver: true,
          friction: 7,
          tension: 65,
        }),
        Animated.spring(panXAnim, {
          toValue: clampedPan.x,
          useNativeDriver: true,
          friction: 7,
          tension: 65,
        }),
        Animated.spring(panYAnim, {
          toValue: clampedPan.y,
          useNativeDriver: true,
          friction: 7,
          tension: 65,
        }),
      ]).start();
    },
    [clampPan, zoomAnim, panXAnim, panYAnim]
  );

  useEffect(() => {
    if (visible) {
      setImageError(false);
      setUseFallbackStdUrl(false);
      setZoomScale(1);
      setSaveSuccess(false);

      currentScaleRef.current = 1;
      currentPanXRef.current = 0;
      currentPanYRef.current = 0;
      zoomAnim.setValue(1);
      panXAnim.setValue(0);
      panYAnim.setValue(0);

      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          damping: 24,
          mass: 0.8,
          stiffness: 260,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(0.9);
      opacityAnim.setValue(0);
      currentScaleRef.current = 1;
      currentPanXRef.current = 0;
      currentPanYRef.current = 0;
      setZoomScale(1);
      zoomAnim.setValue(1);
      panXAnim.setValue(0);
      panYAnim.setValue(0);
    }
  }, [visible, rawUrl, scaleAnim, opacityAnim, zoomAnim, panXAnim, panYAnim]);

  const handleZoomIn = () => {
    animateToTransform(
      currentScaleRef.current + 0.75,
      currentPanXRef.current,
      currentPanYRef.current
    );
  };

  const handleZoomOut = () => {
    const next = currentScaleRef.current - 0.75;
    if (next <= 1.05) {
      animateToTransform(1, 0, 0);
    } else {
      animateToTransform(next, currentPanXRef.current, currentPanYRef.current);
    }
  };

  const handleResetZoom = () => {
    animateToTransform(1, 0, 0);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) =>
        g.numberActiveTouches >= 2 ||
        (currentScaleRef.current > 1 && (Math.abs(g.dx) > 2 || Math.abs(g.dy) > 2)),
      onPanResponderGrant: (evt) => {
        maxMoveDeltaRef.current = 0;
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          isPinchingRef.current = true;
          pinchStartDistRef.current = getTouchDistance(touches);
          pinchStartScaleRef.current = currentScaleRef.current;
        } else {
          isPinchingRef.current = false;
          dragStartPanXRef.current = currentPanXRef.current;
          dragStartPanYRef.current = currentPanYRef.current;
        }
      },
      onPanResponderMove: (evt, g) => {
        const touches = evt.nativeEvent.touches;
        maxMoveDeltaRef.current = Math.max(
          maxMoveDeltaRef.current,
          Math.abs(g.dx),
          Math.abs(g.dy)
        );

        if (touches.length >= 2) {
          const dist = getTouchDistance(touches);
          if (!isPinchingRef.current || pinchStartDistRef.current <= 0) {
            isPinchingRef.current = true;
            pinchStartDistRef.current = dist;
            pinchStartScaleRef.current = currentScaleRef.current;
            return;
          }

          if (dist > 0) {
            const rawScale =
              pinchStartScaleRef.current * (dist / pinchStartDistRef.current);
            const nextScale = Math.max(0.85, Math.min(MAX_SCALE, rawScale));
            currentScaleRef.current = nextScale;
            zoomAnim.setValue(nextScale);
            setZoomScale(Number(Math.max(1, nextScale).toFixed(1)));

            if (nextScale <= 1) {
              currentPanXRef.current = 0;
              currentPanYRef.current = 0;
              panXAnim.setValue(0);
              panYAnim.setValue(0);
            }
          }
          return;
        }

        if (!isPinchingRef.current && currentScaleRef.current > 1) {
          const nextX = dragStartPanXRef.current + g.dx;
          const nextY = dragStartPanYRef.current + g.dy;
          const clamped = clampPan(nextX, nextY, currentScaleRef.current);
          currentPanXRef.current = clamped.x;
          currentPanYRef.current = clamped.y;
          panXAnim.setValue(clamped.x);
          panYAnim.setValue(clamped.y);
        }
      },
      onPanResponderRelease: () => {
        if (isPinchingRef.current) {
          isPinchingRef.current = false;
          if (currentScaleRef.current < 1.05) {
            animateToTransform(1, 0, 0);
          } else {
            animateToTransform(
              currentScaleRef.current,
              currentPanXRef.current,
              currentPanYRef.current
            );
          }
          return;
        }

        // Check for double-tap zoom toggle when user tapped without dragging
        if (maxMoveDeltaRef.current < 8) {
          const now = Date.now();
          if (now - lastTapTimeRef.current < 300) {
            lastTapTimeRef.current = 0;
            if (currentScaleRef.current > 1.05) {
              animateToTransform(1, 0, 0);
            } else {
              animateToTransform(2.5, 0, 0);
            }
            return;
          }
          lastTapTimeRef.current = now;
        }
      },
      onPanResponderTerminate: () => {
        isPinchingRef.current = false;
        if (currentScaleRef.current < 1.05) {
          animateToTransform(1, 0, 0);
        }
      },
    })
  ).current;

  // Save full-resolution HD photo to device gallery (falls back to standard URL if legacy upload lacks -hd)
  const handleSavePhoto = async () => {
    const primaryUrl = (!useFallbackStdUrl && hdUrl) ? hdUrl : stdUrl;
    if (!primaryUrl) return;
    setIsSaving(true);
    try {
      let result = await savePhotoToDevice(primaryUrl);
      if (!result.success && stdUrl && primaryUrl !== stdUrl) {
        result = await savePhotoToDevice(stdUrl);
      }
      if (result.success) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3500);
        Alert.alert('Photo Saved', result.message);
      } else {
        Alert.alert('Save Failed', result.message);
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not save photo.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!visible && !useModal) {
    return null;
  }

  const isFileName = Boolean(
    name &&
      (name.includes('.') ||
        name.startsWith('image_') ||
        name.startsWith('file_') ||
        name.startsWith('photo_'))
  );
  const displayTitle = isFileName || !name ? 'Photo' : name;
  const displayInitials =
    initials || (name && !isFileName ? getInitials(name) : '??');
  const showImage = Boolean(activeDisplayUrl && !imageError);

  const content = (
    <View style={[styles.backdrop, !useModal && styles.overlayBackdrop]}>
      {/* Tap background outside image to dismiss when unzoomed */}
      {zoomScale <= 1 && (
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      )}

      {/* Top Header Bar */}
      <View
        style={[
          styles.headerBar,
          {
            paddingTop:
              Math.max(insets.top, Platform.OS === 'android' ? 24 : 16) + 8,
          },
        ]}
      >
        <View style={styles.headerInfo}>
          <Text
            style={[
              styles.headerTitle,
              { fontFamily: typography.fontFamily.semiBold },
            ]}
          >
            {displayTitle}
          </Text>
          <Text
            style={[
              styles.headerSubtitle,
              { fontFamily: typography.fontFamily.regular },
            ]}
          >
            {subtitle || 'Pinch, double-tap, or use + / − to zoom'}
          </Text>
        </View>

        <Pressable
          onPress={onClose}
          hitSlop={14}
          style={styles.closeBtn}
          accessibilityLabel="Close photo viewer"
          accessibilityRole="button"
        >
          <Ionicons name="close" size={22} color={themeColors.white} />
        </Pressable>
      </View>

      {/* Center: Interactive Pinch + Drag + Double-Tap HD Image Stage */}
      <View style={styles.centerContainer} {...panResponder.panHandlers}>
        <Animated.View
          style={[
            styles.imageCard,
            {
              width: imageWidth,
              height: imageHeight,
              backgroundColor: backgroundColor || 'transparent',
              opacity: opacityAnim,
              transform: [
                { translateX: panXAnim },
                { translateY: panYAnim },
                { scale: scaleAnim },
                { scale: zoomAnim },
              ],
            },
          ]}
        >
          {showImage ? (
            <Image
              source={{ uri: activeDisplayUrl! }}
              style={styles.fullImage}
              resizeMode="contain"
              onError={() => {
                if (!useFallbackStdUrl && hdUrl && stdUrl && hdUrl !== stdUrl) {
                  setUseFallbackStdUrl(true);
                } else {
                  setImageError(true);
                }
              }}
            />
          ) : (
            <View style={styles.initialsContainer}>
              <Text
                style={[
                  styles.initialsText,
                  {
                    fontSize: Math.round(
                      Math.min(imageWidth, imageHeight) * 0.35
                    ),
                    fontFamily: typography.fontFamily.bold,
                  },
                ]}
              >
                {displayInitials}
              </Text>
            </View>
          )}
        </Animated.View>
      </View>

      {/* Bottom Floating Action Ribbon: Zoom Controls (- / 1x / +) & HD Save Button */}
      <Animated.View
        style={[
          styles.bottomControlsBar,
          {
            paddingBottom:
              Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 16) + 12,
            opacity: opacityAnim,
          },
        ]}
      >
        {showImage && (
          <View style={styles.zoomPill}>
            <Pressable
              onPress={handleZoomOut}
              disabled={zoomScale <= 1}
              hitSlop={8}
              style={[styles.zoomBtn, zoomScale <= 1 && styles.btnDisabled]}
              accessibilityLabel="Zoom out"
            >
              <Ionicons name="remove" size={18} color={themeColors.white} />
            </Pressable>

            <Pressable
              onPress={handleResetZoom}
              hitSlop={6}
              style={styles.zoomBadgeBtn}
              accessibilityLabel="Reset zoom"
            >
              <Text
                style={[
                  styles.zoomBadgeText,
                  { fontFamily: typography.fontFamily.semiBold },
                ]}
              >
                {Math.round(zoomScale * 100)}%
              </Text>
            </Pressable>

            <Pressable
              onPress={handleZoomIn}
              disabled={zoomScale >= MAX_SCALE}
              hitSlop={8}
              style={[
                styles.zoomBtn,
                zoomScale >= MAX_SCALE && styles.btnDisabled,
              ]}
              accessibilityLabel="Zoom in"
            >
              <Ionicons name="add" size={18} color={themeColors.white} />
            </Pressable>
          </View>
        )}

        {showImage && (
          <Pressable
            onPress={handleSavePhoto}
            disabled={isSaving}
            style={({ pressed }) => [
              styles.saveBtn,
              saveSuccess && styles.saveBtnSuccess,
              pressed && { opacity: 0.8 },
            ]}
          >
            {isSaving ? (
              <ActivityIndicator
                size="small"
                color={themeColors.white}
                style={{ marginRight: 6 }}
              />
            ) : (
              <Ionicons
                name={saveSuccess ? 'checkmark-circle' : 'download-outline'}
                size={18}
                color={themeColors.white}
                style={{ marginRight: 6 }}
              />
            )}
            <Text
              style={[
                styles.saveBtnText,
                { fontFamily: typography.fontFamily.bold },
              ]}
            >
              {saveSuccess
                ? 'Saved HD'
                : isSaving
                ? 'Saving...'
                : 'Save Photo'}
            </Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );

  if (!useModal) {
    return content;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.96)',
    justifyContent: 'space-between',
  },
  overlayBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    zIndex: 10,
  },
  headerInfo: {
    flex: 1,
    marginRight: 16,
  },
  headerTitle: {
    fontSize: 18,
    color: themeColors.white,
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontSize: 12,
    color: themeColors.slate[400],
    marginTop: 2,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  imageCard: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  initialsContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    color: themeColors.white,
    letterSpacing: -1,
  },
  bottomControlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 16,
    zIndex: 10,
  },
  zoomPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(30, 41, 59, 0.9)',
    borderRadius: 24,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  zoomBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.35,
  },
  zoomBadgeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  zoomBadgeText: {
    fontSize: 13,
    color: themeColors.slate[200],
    minWidth: 46,
    textAlign: 'center',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: themeColors.blue[600],
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 24,
    shadowColor: themeColors.blue[600],
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  saveBtnSuccess: {
    backgroundColor: themeColors.green[600],
  },
  saveBtnText: {
    color: themeColors.white,
    fontSize: 14,
  },
});
