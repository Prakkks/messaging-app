import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Platform,
  Pressable,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/index';
import { colors as primitiveColors } from '../../theme/tokens/colors';
import { useAuthStore } from '../../store/auth.store';

export interface AppSplashLoaderProps {
  customMessage?: string;
  onRetry?: () => void;
}

export function AppSplashLoader({ customMessage, onRetry }: AppSplashLoaderProps) {
  const { colors, typography, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const isDark = mode === 'dark';

  const restoreSession = useAuthStore((s) => s.restoreSession);
  const companyName = useAuthStore((s) => s.initData?.appConfig?.companyName);

  // Dynamic progress message state
  const [statusMessage, setStatusMessage] = useState(customMessage || 'Starting up...');
  const [showRetry, setShowRetry] = useState(false);

  // Animation values
  const entranceAnim = useRef(new Animated.Value(0)).current;
  const pulseScale = useRef(new Animated.Value(1)).current;
  const glowOpacity = useRef(new Animated.Value(0.35)).current;
  const dot1Anim = useRef(new Animated.Value(0.3)).current;
  const dot2Anim = useRef(new Animated.Value(0.3)).current;
  const dot3Anim = useRef(new Animated.Value(0.3)).current;

  // Staggered status messages
  useEffect(() => {
    if (customMessage) {
      setStatusMessage(customMessage);
      return;
    }

    const t1 = setTimeout(() => {
      setStatusMessage('Securing connection...');
    }, 1400);

    const t2 = setTimeout(() => {
      setStatusMessage('Syncing workspace & channels...');
    }, 3200);

    const t3 = setTimeout(() => {
      setStatusMessage('Connecting to real-time services...');
      setShowRetry(true);
    }, 6500);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [customMessage]);

  // Entrance & breathing animation
  useEffect(() => {
    // 1. Entrance fade-in
    Animated.timing(entranceAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();

    // 2. Logo breathing scale
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseScale, {
          toValue: 1.05,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseScale, {
          toValue: 0.98,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    // 3. Aura glow pulse
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowOpacity, {
          toValue: 0.75,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(glowOpacity, {
          toValue: 0.35,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    glowLoop.start();

    // 4. Staggered loading dots
    const createDotLoop = (anim: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, {
            toValue: 1,
            duration: 400,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.25,
            duration: 400,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay(Math.max(0, 600 - delay)),
        ])
      );
    };

    const d1 = createDotLoop(dot1Anim, 0);
    const d2 = createDotLoop(dot2Anim, 200);
    const d3 = createDotLoop(dot3Anim, 400);

    d1.start();
    d2.start();
    d3.start();

    return () => {
      pulseLoop.stop();
      glowLoop.stop();
      d1.stop();
      d2.stop();
      d3.stop();
    };
  }, []);

  const handleManualRetry = () => {
    setShowRetry(false);
    setStatusMessage('Re-establishing connection...');
    if (onRetry) {
      onRetry();
    } else {
      void restoreSession().catch(() => {});
    }
  };

  // Background styling: deeply immersive dark background or pristine crisp light background
  const backgroundColor = isDark ? primitiveColors.brand.darkBg : primitiveColors.slate[50];

  return (
    <View style={[styles.root, { backgroundColor }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Ambient background glow for visual depth */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glowAura,
          {
            opacity: glowOpacity,
            transform: [{ scale: pulseScale }],
          },
        ]}
      >
        <LinearGradient
          colors={
            isDark
              ? ['rgba(37, 99, 235, 0.28)', 'rgba(79, 70, 229, 0.15)', 'rgba(0, 0, 0, 0)']
              : ['rgba(59, 130, 246, 0.18)', 'rgba(99, 102, 241, 0.08)', 'rgba(0, 0, 0, 0)']
          }
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.contentContainer,
          {
            opacity: entranceAnim,
            paddingTop: insets.top + 32,
            paddingBottom: insets.bottom + 24,
          },
        ]}
      >
        {/* Top spacer */}
        <View style={styles.flexSpacer} />

        {/* Center: Branded Emblem & Titles */}
        <View style={styles.centerBlock}>
          {/* Animated Logo Badge */}
          <Animated.View style={{ transform: [{ scale: pulseScale }] }}>
            <LinearGradient
              colors={[primitiveColors.blue[600], primitiveColors.indigo[600]]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logoBadge}
            >
              <Ionicons
                name="chatbubbles-sharp"
                size={40}
                color={primitiveColors.white}
                style={styles.logoIcon}
              />
            </LinearGradient>
          </Animated.View>

          {/* App Title */}
          <Text
            style={[
              styles.appTitle,
              {
                color: colors.text.primary,
                fontFamily: typography.fontFamily.bold,
              },
            ]}
          >
            Let's Talk
          </Text>

          {/* Tagline */}
          <Text
            style={[
              styles.appSubtitle,
              {
                color: colors.text.muted,
                fontFamily: typography.fontFamily.medium,
              },
            ]}
          >
            Company & Customer Communication
          </Text>

          {/* Wave Dots Loading Indicator */}
          <View style={styles.dotsRow}>
            <Animated.View
              style={[
                styles.dot,
                {
                  backgroundColor: primitiveColors.blue[500],
                  opacity: dot1Anim,
                  transform: [
                    {
                      scale: dot1Anim.interpolate({
                        inputRange: [0.25, 1],
                        outputRange: [0.8, 1.25],
                      }),
                    },
                  ],
                },
              ]}
            />
            <Animated.View
              style={[
                styles.dot,
                {
                  backgroundColor: primitiveColors.indigo[500],
                  opacity: dot2Anim,
                  transform: [
                    {
                      scale: dot2Anim.interpolate({
                        inputRange: [0.25, 1],
                        outputRange: [0.8, 1.25],
                      }),
                    },
                  ],
                },
              ]}
            />
            <Animated.View
              style={[
                styles.dot,
                {
                  backgroundColor: primitiveColors.sky[500],
                  opacity: dot3Anim,
                  transform: [
                    {
                      scale: dot3Anim.interpolate({
                        inputRange: [0.25, 1],
                        outputRange: [0.8, 1.25],
                      }),
                    },
                  ],
                },
              ]}
            />
          </View>

          {/* Dynamic Status Text */}
          <Text
            style={[
              styles.statusText,
              {
                color: colors.text.secondary,
                fontFamily: typography.fontFamily.regular,
              },
            ]}
          >
            {statusMessage}
          </Text>

          {/* Retry Button if network is slow */}
          {showRetry && (
            <Pressable
              onPress={handleManualRetry}
              style={({ pressed }) => [
                styles.retryButton,
                {
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.1)',
                  backgroundColor: pressed
                    ? isDark
                      ? 'rgba(255, 255, 255, 0.08)'
                      : 'rgba(0, 0, 0, 0.05)'
                    : 'transparent',
                },
              ]}
            >
              <Ionicons
                name="refresh"
                size={14}
                color={primitiveColors.blue[400]}
                style={{ marginRight: 6 }}
              />
              <Text
                style={[
                  styles.retryText,
                  {
                    color: primitiveColors.blue[400],
                    fontFamily: typography.fontFamily.medium,
                  },
                ]}
              >
                Reconnect now
              </Text>
            </Pressable>
          )}
        </View>

        {/* Bottom spacer */}
        <View style={styles.flexSpacer} />

        {/* Footer: Security & Company Attribution */}
        <View style={styles.footerBlock}>
          <View style={styles.securityBadge}>
            <Ionicons
              name="shield-checkmark"
              size={14}
              color={primitiveColors.green[500]}
              style={{ marginRight: 5 }}
            />
            <Text
              style={[
                styles.securityText,
                {
                  color: colors.text.muted,
                  fontFamily: typography.fontFamily.regular,
                },
              ]}
            >
              Secure & Encrypted Communication
            </Text>
          </View>

          {companyName ? (
            <Text
              style={[
                styles.companyBrandText,
                {
                  color: colors.text.muted,
                  fontFamily: typography.fontFamily.medium,
                },
              ]}
            >
              Powered by {companyName}
            </Text>
          ) : (
            <Text
              style={[
                styles.companyBrandText,
                {
                  color: colors.text.muted,
                  fontFamily: typography.fontFamily.regular,
                },
              ]}
            >
              Let's Talk Platform
            </Text>
          )}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  glowAura: {
    position: 'absolute',
    top: '25%',
    left: '10%',
    right: '10%',
    height: 320,
    borderRadius: 160,
    overflow: 'hidden',
  },
  contentContainer: {
    flex: 1,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  flexSpacer: {
    flex: 1,
  },
  centerBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  logoBadge: {
    width: 86,
    height: 86,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: primitiveColors.blue[600],
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  logoIcon: {
    marginLeft: 2,
  },
  appTitle: {
    fontSize: 28,
    letterSpacing: -0.4,
    marginTop: 20,
    textAlign: 'center',
  },
  appSubtitle: {
    fontSize: 14,
    marginTop: 6,
    textAlign: 'center',
    letterSpacing: 0.1,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 32,
    marginBottom: 14,
    height: 20,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginHorizontal: 5,
  },
  statusText: {
    fontSize: 13,
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  retryText: {
    fontSize: 12,
  },
  footerBlock: {
    alignItems: 'center',
  },
  securityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  securityText: {
    fontSize: 12,
    letterSpacing: 0.2,
  },
  companyBrandText: {
    fontSize: 11,
    letterSpacing: 0.4,
    opacity: 0.7,
  },
});

