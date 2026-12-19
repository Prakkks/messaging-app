import { useFonts } from 'expo-font';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect, useState, useRef } from 'react';
import { View, Platform, Image, StyleSheet, Animated } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider, useTheme } from '../src/theme/index';
import { ToastProvider } from '../src/components/common/Toast';
import { useAuthStore } from '../src/store/auth.store';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootStackNavigation() {
  const { colors } = useTheme();

  return (
    <View style={{ flex: 1, backgroundColor: colors.background.primary }}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background.primary },
          animation: Platform.OS === 'android' ? 'slide_from_right' : 'default',
        }}
      >
        <Stack.Screen name="index"         options={{ headerShown: false }} />
        <Stack.Screen name="(auth)"        options={{ headerShown: false }} />
        <Stack.Screen name="(app)"         options={{ headerShown: false }} />
        <Stack.Screen name="(customer)"    options={{ headerShown: false }} />
        <Stack.Screen name="(admin)"       options={{ headerShown: false }} />
        <Stack.Screen name="(super-admin)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)"        options={{ headerShown: false }} />
        <Stack.Screen
          name="conversation"
          options={{
            headerShown: false,
            animation: Platform.OS === 'android' ? 'slide_from_right' : 'default',
            contentStyle: { backgroundColor: colors.background.primary },
          }}
        />
        <Stack.Screen name="notifications"       options={{ headerShown: false }} />
        <Stack.Screen name="broadcast-compose"   options={{ headerShown: false }} />
        <Stack.Screen name="broadcast-group"     options={{ headerShown: false }} />
        <Stack.Screen name="broadcast-history"   options={{ headerShown: false }} />
        <Stack.Screen name="bulk-points"         options={{ headerShown: false }} />
        <Stack.Screen name="modal"               options={{ presentation: 'modal' }} />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const restoreSession = useAuthStore((s) => s.restoreSession);
  const authStatus = useAuthStore((s) => s.status);

  const [showSplashOverlay, setShowSplashOverlay] = useState(true);
  const [minDelayPassed, setMinDelayPassed] = useState(false);
  const splashFadeAnim = useRef(new Animated.Value(1)).current;

  // Hide native OS launch screen immediately so our full-screen cover splash artwork renders edge-to-edge on Android & iOS
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    const minTimer = setTimeout(() => {
      setMinDelayPassed(true);
    }, 950);
    return () => clearTimeout(minTimer);
  }, []);

  useEffect(() => {
    if (loaded || error) {
      restoreSession().catch(() => {});
    }
  }, [loaded, error]);

  const isAppReady = Boolean((loaded || error) && authStatus !== 'loading' && minDelayPassed);

  useEffect(() => {
    if (!isAppReady || !showSplashOverlay) return;
    Animated.timing(splashFadeAnim, {
      toValue: 0,
      duration: 280,
      useNativeDriver: true,
    }).start(() => {
      setShowSplashOverlay(false);
    });
  }, [isAppReady, showSplashOverlay, splashFadeAnim]);

  return (
    <View style={{ flex: 1, backgroundColor: '#000000' }}>
      {(loaded || error) && (
        <SafeAreaProvider style={{ flex: 1 }}>
          <ThemeProvider>
            <ToastProvider>
              <RootStackNavigation />
            </ToastProvider>
          </ThemeProvider>
        </SafeAreaProvider>
      )}

      {showSplashOverlay && (
        <Animated.View
          pointerEvents={isAppReady ? 'none' : 'auto'}
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: '#000000',
              opacity: splashFadeAnim,
              zIndex: 99999,
            },
          ]}
        >
          <Image
            source={require('../assets/images/splash.png')}
            style={{ width: '100%', height: '100%' }}
            resizeMode="cover"
          />
        </Animated.View>
      )}
    </View>
  );
}
