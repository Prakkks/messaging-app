import React, { createContext, useContext, useCallback, useRef, useState } from 'react';
import { View, Text, Animated, StyleSheet, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';

// ── Types ──────────────────────────────────────────────────────────────────

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  message: string;
  type?: ToastType;
  duration?: number; // ms, default 3000
}

interface ToastContextValue {
  show: (options: ToastOptions) => void;
  hide: () => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

// ── Provider ───────────────────────────────────────────────────────────────

interface ToastState extends ToastOptions {
  id: number;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-20)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { colors, spacing, radius, typography, animation, shadows } = useTheme();
  const insets = useSafeAreaInsets();

  const hide = useCallback(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: animation.duration.normal, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: -20, duration: animation.duration.normal, useNativeDriver: true }),
    ]).start(() => setToast(null));
  }, [opacity, translateY, animation.duration.normal]);

  const show = useCallback(
    ({ message, type = 'info', duration = 3000 }: ToastOptions) => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ message, type, duration, id: Date.now() });
      opacity.setValue(0);
      translateY.setValue(-20);

      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: animation.duration.normal, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: animation.duration.normal, easing: animation.easing.decelerate, useNativeDriver: true }),
      ]).start();

      timer.current = setTimeout(hide, duration);
    },
    [opacity, translateY, hide, animation],
  );

  const ICON_MAP: Record<ToastType, keyof typeof Ionicons.glyphMap> = {
    success: 'checkmark-circle',
    error:   'alert-circle',
    warning: 'warning',
    info:    'information-circle',
  };

  const BG_MAP: Record<ToastType, string> = {
    success: colors.status.success,
    error:   colors.status.error,
    warning: colors.status.warning,
    info:    colors.primary.default,
  };

  return (
    <ToastContext.Provider value={{ show, hide }}>
      {children}

      {toast ? (
        <Animated.View
          style={[
            styles.toast,
            {
              top: insets.top + spacing[2],
              marginHorizontal: spacing[4],
              backgroundColor: colors.background.card,
              borderRadius: radius.lg,
              padding: spacing[3],
              borderLeftWidth: 4,
              borderLeftColor: BG_MAP[toast.type ?? 'info'],
              ...shadows.lg,
              opacity,
              transform: [{ translateY }],
            },
          ]}
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          <Ionicons name={ICON_MAP[toast.type ?? 'info']} size={20} color={BG_MAP[toast.type ?? 'info']} />
          <Text
            style={{
              flex: 1,
              marginLeft: spacing[2],
              color: colors.text.primary,
              fontSize: typography.fontSize.sm,
              fontFamily: typography.fontFamily.medium,
            }}
          >
            {toast.message}
          </Text>
          <Pressable onPress={hide} hitSlop={8} accessibilityLabel="Dismiss" accessibilityRole="button">
            <Ionicons name="close" size={18} color={colors.text.muted} />
          </Pressable>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

// ── Hook ──────────────────────────────────────────────────────────────────

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within <ToastProvider>');
  return ctx;
}

const styles = StyleSheet.create({
  toast: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', zIndex: 9999 },
});
