import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '../../theme/index';
import { useAuthStore } from '../../store/auth.store';
import { usePresenceStore } from '../../store/presence.store';
import { useToast } from './Toast';
import { Avatar } from './Avatar';
import { AppRoutes } from '../../constants/routes';
import { ROLE_BADGE_META } from '../../constants/roles';
import { useSwipeTabs } from '../navigation/SwipeableTabs';
import type { UserRole } from '../../types/user.types';

interface StoryUserItem {
  userId: string;
  displayName: string;
  username: string;
  avatarKey?: string;
  role: string;
  isSelf: boolean;
}

export function ActiveNowStoryBar() {
  const { colors, typography, radius } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const { activeUsers } = usePresenceStore();
  const { setSwipeEnabled } = useSwipeTabs();

  // Story avatars list: current user first, followed by all active users
  const storyUsers = useMemo<StoryUserItem[]>(() => {
    const seen = new Set<string>();
    const list: StoryUserItem[] = [];

    if (user) {
      const myId = (user as any).userId || (user as any).id || (user as any)._id || 'self';
      seen.add(String(myId).toLowerCase());
      if (user.username) seen.add(user.username.toLowerCase());

      list.push({
        userId: String(myId),
        displayName: user.displayName || user.username || 'You',
        username: user.username || 'me',
        avatarKey: user.avatarKey,
        role: user.role || 'ADMIN',
        isSelf: true,
      });
    }

    if (Array.isArray(activeUsers)) {
      for (const u of activeUsers) {
        if (!u) continue;
        const uId = String(u.userId || (u as any).id || '').trim();
        const uName = (u.username || '').trim().toLowerCase();
        if (!uId && !uName) continue;

        if ((uId && seen.has(uId.toLowerCase())) || (uName && seen.has(uName))) {
          continue;
        }
        if (uId) seen.add(uId.toLowerCase());
        if (uName) seen.add(uName);

        list.push({
          userId: uId || `user-${list.length}`,
          displayName: u.displayName || u.username || 'User',
          username: u.username || 'user',
          avatarKey: u.avatarKey,
          role: u.role || 'CUSTOMER',
          isSelf: false,
        });
      }
    }

    return list;
  }, [user, activeUsers]);

  const handlePressUser = (item: StoryUserItem) => {
    if (item.isSelf) {
      toast.show({
        message: `You (@${item.username}) are active now`,
        type: 'info',
      });
      return;
    }

    // Direct redirection to 1-on-1 chat with active user
    router.push({
      pathname: AppRoutes.CONVERSATION as any,
      params: {
        userId: item.userId,
        userName: item.displayName || item.username,
        partnerRole: item.role,
      },
    });
  };

  return (
    <View
      style={styles.activeUsersSection}
      onTouchStart={() => setSwipeEnabled?.(false)}
      onTouchEnd={() => setSwipeEnabled?.(true)}
      onTouchCancel={() => setSwipeEnabled?.(true)}
    >
      <View style={styles.titleRow}>
        <View style={[styles.liveDot, { backgroundColor: colors.status.online }]} />
        <Text
          style={[
            styles.sectionSubtitle,
            { color: colors.text.muted, fontFamily: typography.fontFamily.semiBold },
          ]}
        >
          ACTIVE NOW {storyUsers.length > 0 ? `(${storyUsers.length})` : ''}
        </Text>
      </View>

      <ScrollView
        horizontal
        nestedScrollEnabled
        keyboardShouldPersistTaps="always"
        showsHorizontalScrollIndicator={false}
        bounces={false}
        alwaysBounceHorizontal={false}
        overScrollMode="never"
        contentContainerStyle={styles.storyScroll}
        onTouchStart={() => setSwipeEnabled?.(false)}
        onTouchEnd={() => setSwipeEnabled?.(true)}
        onTouchCancel={() => setSwipeEnabled?.(true)}
        onScrollBeginDrag={() => setSwipeEnabled?.(false)}
        onScrollEndDrag={() => setSwipeEnabled?.(true)}
        onMomentumScrollEnd={() => setSwipeEnabled?.(true)}
      >
        {storyUsers.length === 0 ? (
          <View style={styles.noActiveWrap}>
            <Ionicons name="radio-outline" size={13} color={colors.text.muted} />
            <Text
              style={[
                styles.noActiveText,
                { color: colors.text.muted, fontFamily: typography.fontFamily.regular },
              ]}
            >
              No active users online right now
            </Text>
          </View>
        ) : (
          storyUsers.map((item, idx) => {
            const rawRole = (item.role || 'CUSTOMER').toUpperCase() as UserRole;
            const roleMeta = ROLE_BADGE_META[rawRole] || ROLE_BADGE_META.CUSTOMER;
            const badgeColor = roleMeta?.primaryColor || colors.primary.default;
            const safeName = item.displayName || item.username || 'User';
            const firstName = item.isSelf ? 'You' : (safeName.split(' ')[0] || safeName);

            return (
              <Pressable
                key={item.userId || `story-user-${idx}`}
                onPress={() => handlePressUser(item)}
                style={styles.storyItem}
              >
                <View style={styles.storyAvatarWrap}>
                  <View
                    style={[
                      styles.avatarRing,
                      {
                        borderColor: item.isSelf ? colors.primary.default : colors.status.online,
                      },
                    ]}
                  >
                    <Avatar
                      avatarKey={item.avatarKey}
                      name={safeName}
                      size={46}
                      backgroundColor={badgeColor}
                      textColor={colors.text.inverse}
                      borderRadius={radius.full}
                    />
                  </View>
                  <View
                    style={[
                      styles.presenceDot,
                      {
                        backgroundColor: colors.status.online,
                        borderColor: colors.background.primary,
                      },
                    ]}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.storyName,
                    {
                      color: colors.text.primary,
                      fontFamily: item.isSelf
                        ? typography.fontFamily.bold
                        : typography.fontFamily.medium,
                    },
                  ]}
                >
                  {firstName}
                </Text>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  activeUsersSection: {
    paddingVertical: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sectionSubtitle: {
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  storyScroll: {
    paddingHorizontal: 18,
    gap: 14,
    alignItems: 'center',
  },
  noActiveWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  noActiveText: {
    fontSize: 12,
  },
  storyItem: {
    alignItems: 'center',
    width: 58,
  },
  storyAvatarWrap: {
    position: 'relative',
    marginBottom: 4,
  },
  avatarRing: {
    padding: 2,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  presenceDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  storyName: {
    fontSize: 11,
    textAlign: 'center',
    maxWidth: 58,
  },
});

