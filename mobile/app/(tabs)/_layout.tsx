import { Tabs, Redirect } from 'expo-router';
import { View, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/theme/index';
import { useAuthStore } from '../../src/store/auth.store';
import { AppRoutes } from '../../src/constants/routes';

type IoniconsName = keyof typeof Ionicons.glyphMap;

interface TabIconProps {
  name: IoniconsName;
  color: string;
  focused: boolean;
  size: number;
}

function TabIcon({ name, color, focused, size }: TabIconProps) {
  const { colors, radius } = useTheme();
  return (
    <View
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        width: 44,
        height: 30,
        borderRadius: radius.full,
        backgroundColor: focused ? colors.primary.subtle : 'transparent',
      }}
    >
      <Ionicons name={name} size={size} color={color} />
    </View>
  );
}

export default function TabLayout() {
  const { colors, typography, shadows } = useTheme();
  const { status } = useAuthStore();

  // Defense-in-depth: redirect if somehow reached without auth
  if (status === 'unauthenticated') {
    return <Redirect href={AppRoutes.AUTH.LOGIN as any} />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary.default,
        tabBarInactiveTintColor: colors.text.muted,
        tabBarLabelStyle: {
          fontFamily: typography.fontFamily.medium,
          fontSize: 11,
          marginBottom: Platform.OS === 'ios' ? 0 : 4,
        },
        tabBarStyle: {
          backgroundColor: colors.background.card,
          borderTopColor: colors.border.default,
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 82 : 62,
          paddingTop: 8,
          ...shadows.md,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Components',
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon name={focused ? 'grid' : 'grid-outline'} color={color as string} focused={focused} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="two"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon name={focused ? 'settings' : 'settings-outline'} color={color as string} focused={focused} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
