import React, { useState, useEffect, useRef } from 'react';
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
  ScrollView,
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
  const { colors, typography, radius } = useTheme();
  const insets = useSafeAreaInsets();

  const [imageError, setImageError] = useState(false);
  const [hdFailed, setHdFailed] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Zoom animation for smooth scaling transitions
  const zoomAnim = useRef(new Animated.Value(1)).current;
  const scaleAnim = useRef(new Animated.Value(0.85)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const lastTapRef = useRef<number>(0);
  const scrollViewRef = useRef<any>(null);

  const rawUrl = imageUrl || avatarKey;
  const resolvedUrl = resolveAvatarUrl(rawUrl || undefined);
  const hdUrl = resolveHighResMediaUrl(rawUrl || undefined);
  // Show lightweight standard image initially; upgrade to HD when zoomed in
  const activeDisplayUrl = zoomScale > 1 && hdUrl && !hdFailed ? hdUrl : resolvedUrl;

  useEffect(() => {
    if (visible) {
      setImageError(false);
      setHdFailed(false);
      setZoomScale(1);
      setSaveSuccess(false);
      zoomAnim.setValue(1);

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
      scaleAnim.setValue(0.85);
      opacityAnim.setValue(0);
      setZoomScale(1);
      zoomAnim.setValue(1);
    }
  }, [visible, resolvedUrl, scaleAnim, opacityAnim, zoomAnim]);

  // Animate zoom scale changes smoothly
  const applyZoom = (newScale: number) => {
    const clamped = Math.max(1, Math.min(newScale, 3.5));
    setZoomScale(clamped);
    Animated.spring(zoomAnim, {
      toValue: clamped,
      useNativeDriver: true,
      friction: 7,
      tension: 50,
    }).start();
  };

  const handleZoomIn = () => {
    applyZoom(zoomScale + 0.5);
  };

  const handleZoomOut = () => {
    applyZoom(zoomScale - 0.5);
  };

  const handleResetZoom = () => {
    applyZoom(1);
  };

  // Double-tap on image toggles between 1x and 2x
  const handleDoubleTap = () => {
    const now = Date.now();
    const DOUBLE_TAP_DELAY = 300;
    if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
      if (zoomScale > 1) {
        applyZoom(1);
      } else {
        applyZoom(2);
      }
    }
    lastTapRef.current = now;
  };

  // Save photo to device gallery (prefers HD version if available, falls back to standard)
  const handleSavePhoto = async () => {
    if (!resolvedUrl) return;
    setIsSaving(true);
    try {
      const targetUrl = hdUrl && !hdFailed ? hdUrl : resolvedUrl;
      let result = await savePhotoToDevice(targetUrl);
      if (!result.success && targetUrl !== resolvedUrl) {
        result = await savePhotoToDevice(resolvedUrl);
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

  const isFileName = Boolean(name && (name.includes('.') || name.startsWith('image_') || name.startsWith('file_') || name.startsWith('photo_')));
  const displayTitle = isFileName || !name ? 'Photo' : name;
  const displayInitials = initials || (name && !isFileName ? getInitials(name) : '??');
  const showImage = Boolean(resolvedUrl && !imageError);

  const windowDim = Dimensions.get('window');
  const isLandscape = windowDim.width > windowDim.height;
  const imageSize = Math.min(windowDim.width - 32, isLandscape ? windowDim.height - 180 : 380);

  const content = (
    <View style={[styles.backdrop, !useModal && styles.overlayBackdrop]}>
      {/* Tap background to dismiss (only when not zoomed in) */}
      {zoomScale === 1 && (
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      )}

      {/* Top Header Bar */}
      <View
        style={[
          styles.headerBar,
          {
            paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 24 : 16) + 8,
          },
        ]}
      >
        <View style={styles.headerInfo}>
          <Text style={[styles.headerTitle, { fontFamily: typography.fontFamily.semiBold }]}>
            {displayTitle}
          </Text>
          {subtitle ? (
            <Text style={[styles.headerSubtitle, { fontFamily: typography.fontFamily.regular }]}>
              {subtitle}
            </Text>
          ) : (
            <Text style={[styles.headerSubtitle, { fontFamily: typography.fontFamily.regular }]}>
              Double tap to zoom • Pinch or use controls
            </Text>
          )}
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

      {/* Center: Interactive Zoomable Image Preview */}
      <View style={styles.centerContainer} pointerEvents="box-none">
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.scrollContent}
          maximumZoomScale={4}
          minimumZoomScale={1}
          centerContent
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          bouncesZoom
        >
          <Pressable onPress={handleDoubleTap}>
            <Animated.View
              style={[
                styles.imageCard,
                {
                  width: imageSize,
                  height: imageSize,
                  borderRadius: 20,
                  backgroundColor: backgroundColor || 'transparent',
                  transform: [
                    { scale: scaleAnim },
                    { scale: zoomAnim },
                  ],
                  opacity: opacityAnim,
                },
              ]}
            >
              {showImage ? (
                <Image
                  source={{ uri: activeDisplayUrl! }}
                  style={[styles.fullImage, { borderRadius: 20 }]}
                  resizeMode="contain"
                  onError={() => {
                    if (activeDisplayUrl === hdUrl && hdUrl !== resolvedUrl) {
                      setHdFailed(true);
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
                        fontSize: Math.round(imageSize * 0.35),
                        fontFamily: typography.fontFamily.bold,
                      },
                    ]}
                  >
                    {displayInitials}
                  </Text>
                </View>
              )}
            </Animated.View>
          </Pressable>
        </ScrollView>
      </View>

      {/* Bottom Floating Action Ribbon: Zoom Controls & Save Button */}
      <Animated.View
        style={[
          styles.bottomControlsBar,
          {
            paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 16) + 12,
            opacity: opacityAnim,
          },
        ]}
      >
      

        {/* Save Photo to Device Gallery Button */}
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
              <ActivityIndicator size="small" color={themeColors.white} style={{ marginRight: 6 }} />
            ) : (
              <Ionicons
                name={saveSuccess ? 'checkmark-circle' : 'download-outline'}
                size={18}
                color={themeColors.white}
                style={{ marginRight: 6 }}
              />
            )}
            <Text style={[styles.saveBtnText, { fontFamily: typography.fontFamily.bold }]}>
              {saveSuccess ? 'Saved to Photos' : isSaving ? 'Saving...' : 'Save Photo'}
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
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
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
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
  },
  imageCard: {
    overflow: 'hidden',
    shadowColor: themeColors.black,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.6,
    shadowRadius: 28,
    elevation: 20,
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
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    borderRadius: 24,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  zoomBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.4,
  },
  zoomBadgeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  zoomBadgeText: {
    fontSize: 13,
    color: themeColors.slate[200],
    minWidth: 42,
    textAlign: 'center',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: themeColors.blue[600],
    paddingHorizontal: 18,
    paddingVertical: 10,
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
