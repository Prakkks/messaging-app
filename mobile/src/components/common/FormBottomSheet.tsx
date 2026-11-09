import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  ActivityIndicator,
  Platform,
  ScrollView,
  Animated,
  Keyboard,
  Dimensions,
  Pressable,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, colors as themeColors } from '../../theme/index';

export interface FormBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: {
    name: keyof typeof Ionicons.glyphMap;
    color?: string;
  };
  onSubmit?: () => void | Promise<void>;
  submitLabel?: string;
  submitVariant?: 'primary' | 'destructive';
  isSubmitting?: boolean;
  submitDisabled?: boolean;
  cancelLabel?: string;
  errorMessage?: string | null;
  children: React.ReactNode;
  showFooter?: boolean;
  customFooter?: React.ReactNode;
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
}

export function FormBottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  icon,
  onSubmit,
  submitLabel = 'Submit',
  submitVariant = 'primary',
  isSubmitting = false,
  submitDisabled = false,
  cancelLabel = 'Cancel',
  errorMessage = null,
  children,
  showFooter = true,
  customFooter,
  keyboardShouldPersistTaps = 'always',
}: FormBottomSheetProps) {
  const { colors, typography, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const slideAnim = useRef(new Animated.Value(300)).current;
  const lastPressTime = useRef(0);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Track keyboard appearance to adjust bottom sheet max height and prevent overflowing top safe zone
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Slide-in spring animation when opening / resetting when closing
  useEffect(() => {
    if (visible) {
      Animated.spring(slideAnim, {
        toValue: 0,
        damping: 26,
        mass: 0.8,
        stiffness: 240,
        useNativeDriver: true,
      }).start();
    } else {
      slideAnim.setValue(300);
      setKeyboardHeight(0);
    }
  }, [visible, slideAnim]);

  const handleTriggerSubmit = () => {
    const now = Date.now();
    if (now - lastPressTime.current < 250) return;
    lastPressTime.current = now;
    onSubmit?.();
  };

  const handleTriggerClose = () => {
    const now = Date.now();
    if (now - lastPressTime.current < 250) return;
    lastPressTime.current = now;
    Keyboard.dismiss();
    onClose();
  };

  const screenHeight = Dimensions.get('window').height;

  // Safe area clearance:
  // Top safe zone guarantees the top header & close button stay fully visible below camera notch/island & status bar
  const topSafeZone = Math.max(insets.top, Platform.OS === 'android' ? 38 : 50) + 12;

  // Bottom safe area clearance: preserves safe area for Android nav bar & iOS home indicator
  const sheetBottomPadding = Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 16) + 8;

  // Available vertical height strictly bounded below top safe zone (and above keyboard when visible)
  const isKeyboardOpen = keyboardHeight > 0;
  const availableHeight = screenHeight - topSafeZone - (isKeyboardOpen ? keyboardHeight : 0);
  const currentMaxSheetHeight = Math.max(availableHeight, 260);

  // Dynamic vertical overhead inside sheet (handle bar + header + action footer + sheet paddings)
  const headerOverhead = 25 + 60 + 10; // handle bar (~25) + header row (~60) + paddingTop (10)
  const footerOverhead = (showFooter ? 65 : 0) + (isKeyboardOpen ? 12 : sheetBottomPadding);
  const errorOverhead = errorMessage ? 48 : 0;
  const totalOverhead = headerOverhead + footerOverhead + errorOverhead;

  // Calculate maximum scrollable content height so the sheet NEVER overflows beyond topSafeZone
  const maxScrollHeight = Math.max(currentMaxSheetHeight - totalOverhead, 120);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleTriggerClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.modalBackdrop,
          {
            paddingTop: topSafeZone,
            paddingBottom: Platform.OS === 'android' && isKeyboardOpen ? keyboardHeight : 0,
          },
        ]}
      >
        {/* Backdrop touch to dismiss */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleTriggerClose}
          accessibilityLabel="Dismiss modal backdrop"
        />

        <Animated.View
          style={[
            styles.modalSheet,
            {
              backgroundColor: colors.background.card,
              borderColor: colors.border.default,
              transform: [{ translateY: slideAnim }],
              maxHeight: currentMaxSheetHeight,
              paddingBottom: isKeyboardOpen ? 12 : sheetBottomPadding,
            },
          ]}
        >
          {/* Top Sheet Drag Indicator */}
          <View style={styles.handleBarWrap}>
            <View style={[styles.handleBar, { backgroundColor: colors.border.default }]} />
          </View>

          {/* Header: Fixed top row */}
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.titleRow}>
                {icon && (
                  <Ionicons
                    name={icon.name}
                    size={20}
                    color={icon.color || colors.primary.default}
                    style={{ marginRight: 8 }}
                  />
                )}
                <Text style={[styles.title, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
                  {title}
                </Text>
              </View>
              {subtitle ? (
                <Text style={[styles.subtitle, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
                  {subtitle}
                </Text>
              ) : null}
            </View>

            <Pressable
              onPress={handleTriggerClose}
              hitSlop={14}
              style={styles.closeBtn}
              accessibilityLabel="Close"
              accessibilityRole="button"
            >
              <Ionicons name="close" size={24} color={colors.text.muted} />
            </Pressable>
          </View>

          {/* General API Error Banner */}
          {errorMessage ? (
            <View style={[styles.errorBox, { backgroundColor: colors.status.errorSubtle, borderColor: colors.status.error }]}>
              <Ionicons name="alert-circle" size={16} color={colors.status.error} style={{ marginRight: 6 }} />
              <Text style={[styles.errorText, { color: colors.status.error, fontFamily: typography.fontFamily.medium }]}>
                {errorMessage}
              </Text>
            </View>
          ) : null}

          {/* Form ScrollView: Dedicated single scroll view dynamically capped so header & footer never overflow */}
          <ScrollView
            showsVerticalScrollIndicator={true}
            keyboardShouldPersistTaps={keyboardShouldPersistTaps}
            bounces={false}
            style={[styles.formScroll, { maxHeight: maxScrollHeight }]}
            contentContainerStyle={styles.scrollContent}
          >
            {children}
          </ScrollView>

          {/* Pinned Action Footer: Located OUTSIDE ScrollView so Submit and Cancel are ALWAYS visible */}
          {showFooter && (
            customFooter || (
              <View style={[styles.actionFooter, { borderTopColor: colors.border.default }]}>
                <Pressable
                  onPress={handleTriggerClose}
                  pressRetentionOffset={{ top: 16, bottom: 16, left: 16, right: 16 }}
                  style={[
                    styles.cancelBtn,
                    {
                      borderColor: colors.border.default,
                      borderRadius: radius.xl,
                    },
                  ]}
                >
                  <Text style={[styles.cancelBtnText, { color: colors.text.secondary, fontFamily: typography.fontFamily.medium }]}>
                    {cancelLabel}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleTriggerSubmit}
                  disabled={isSubmitting || submitDisabled}
                  pressRetentionOffset={{ top: 16, bottom: 16, left: 16, right: 16 }}
                  style={[
                    styles.submitBtn,
                    {
                      backgroundColor: submitVariant === 'destructive' ? colors.status.error : colors.primary.default,
                      borderRadius: radius.xl,
                      opacity: isSubmitting || submitDisabled ? 0.6 : 1,
                    },
                  ]}
                >
                  {isSubmitting ? (
                    <ActivityIndicator color={colors.text.inverse} size="small" />
                  ) : (
                    <Text style={[styles.submitBtnText, { fontFamily: typography.fontFamily.semiBold }]}>
                      {submitLabel}
                    </Text>
                  )}
                </Pressable>
              </View>
            )
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    width: '100%',
    paddingHorizontal: 22,
    paddingTop: 10,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  handleBarWrap: {
    alignItems: 'center',
    paddingVertical: 6,
    marginBottom: 8,
  },
  handleBar: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 4,
  },
  closeBtn: {
    padding: 4,
    marginLeft: 12,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    borderRadius: 8,
    marginBottom: 12,
  },
  errorText: {
    fontSize: 12,
    flex: 1,
  },
  formScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: 12,
  },
  actionFooter: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
    marginTop: 4,
    borderTopWidth: 1,
  },
  cancelBtn: {
    flex: 1,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  cancelBtnText: {
    fontSize: 14,
  },
  submitBtn: {
    flex: 1.5,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    color: themeColors.white,
    fontSize: 14,
  },
});
