import { useFonts } from 'expo-font';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect } from 'react';
import { View, Text, Pressable, Platform, Image, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider, useTheme } from '../src/theme/index';
import { ToastProvider } from '../src/components/common/Toast';
import { useAuthStore } from '../src/store/auth.store';

export { ErrorBoundary } from 'expo-router';

// Initial route handling is managed by index.tsx and auth guards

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
        {/* Role-based floating tab navigators */}
        <Stack.Screen name="(customer)"    options={{ headerShown: false }} />
        <Stack.Screen name="(admin)"       options={{ headerShown: false }} />
        <Stack.Screen name="(super-admin)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)"        options={{ headerShown: false }} />
        {/* Full-screen dedicated conversation thread */}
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

  // Restore session from SecureStore on first mount
  const restoreSession = useAuthStore((s) => s.restoreSession);

  useEffect(() => {
    if (loaded || error) {
      restoreSession()
        .catch(() => {})
        .finally(() => {
          SplashScreen.hideAsync().catch(() => {});
        });
    }
  }, [loaded, error]);

  // Safety fallback: ensure splash screen always hides even if network hangs
  useEffect(() => {
    const fallbackTimer = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 3500);
    return () => clearTimeout(fallbackTimer);
  }, []);

  if (!loaded && !error) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        <Image
          source={require('../assets/images/splash.png')}
          style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
          resizeMode="cover"
        />
      </View>
    );
  }

  return (
    <SafeAreaProvider style={{ flex: 1 }}>
      <ThemeProvider>
        <ToastProvider>
          <RootStackNavigation />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
