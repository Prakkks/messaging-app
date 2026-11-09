import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  TextInput,
  Pressable,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';
import { Avatar } from '../common/Avatar';
import { usePresenceStore } from '../../store/presence.store';
import { useAuthStore } from '../../store/auth.store';
import { fetchDirectoryUsersApi } from '../../api/user.api';
import type { CustomerItem, AdminItem } from '../../types/index';

export type DirectoryMember = CustomerItem | AdminItem;

interface NewChatModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectUser: (user: DirectoryMember) => void;
}

export function NewChatModal({ visible, onClose, onSelectUser }: NewChatModalProps) {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const currentUser = useAuthStore((s) => s.user);
  const isUserOnline = usePresenceStore((s) => s.isUserOnline);

  const [searchQuery, setSearchQuery] = useState('');
  const [users, setUsers] = useState<DirectoryMember[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const slideAnim = useRef(new Animated.Value(300)).current;

  // When not searching, fetch just initial 4 suggestions
  // When searching, fetch matches
  const loadMembers = useCallback(async (query: string) => {
    setIsLoading(true);
    try {
      const q = query.trim();
      const res = await fetchDirectoryUsersApi({
        limit: q ? 20 : 4,
        search: q || undefined,
      });
      setUsers(res.users || []);
    } catch {
      setUsers([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      Animated.spring(slideAnim, {
        toValue: 0,
        damping: 26,
        mass: 0.8,
        stiffness: 240,
        useNativeDriver: true,
      }).start();
      loadMembers(searchQuery);
    } else {
      slideAnim.setValue(300);
      setSearchQuery('');
    }
  }, [visible, searchQuery, loadMembers, slideAnim]);

  // Exclude self and take up to 4 if query is empty
  const displayList = useMemo(() => {
    const withoutSelf = users.filter((u) => u.id !== currentUser?.userId);
    if (!searchQuery.trim()) {
      return withoutSelf.slice(0, 4);
    }
    return withoutSelf;
  }, [users, currentUser, searchQuery]);

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalBackdrop}
      >
        <Pressable style={styles.backdropTouch} onPress={onClose} />

        <Animated.View
          style={[
            styles.modalContent,
            {
              backgroundColor: colors.background.card,
              borderColor: colors.border.default,
              paddingBottom: Math.max(insets.bottom, 16) + 10,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Top Sheet Drag Indicator */}
          <View style={styles.dragIndicatorWrap}>
            <View style={[styles.dragIndicator, { backgroundColor: colors.border.default }]} />
          </View>

          {/* Header */}
          <View style={styles.headerRow}>
            <Text
              style={[
                styles.title,
                { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
              ]}
            >
              Start Conversation
            </Text>

            <Pressable
              onPress={onClose}
              hitSlop={12}
              style={[
                styles.closeBtn,
                { backgroundColor: colors.border.default },
              ]}
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={20} color={colors.text.secondary} />
            </Pressable>
          </View>

          {/* Search Bar */}
          <View
            style={[
              styles.searchBar,
              {
                backgroundColor: colors.background.muted,
                borderColor: colors.border.default,
                borderRadius: radius.full,
              },
            ]}
          >
            <Ionicons name="search" size={17} color={colors.text.muted} style={{ marginRight: 8 }} />
            <TextInput
              style={[
                styles.searchInput,
                {
                  color: colors.text.primary,
                  fontFamily: typography.fontFamily.regular,
                },
              ]}
              placeholder="Search by name..."
              placeholderTextColor={colors.text.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="while-editing"
            />
            {Boolean(searchQuery) && (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={colors.text.muted} />
              </Pressable>
            )}
          </View>

          {/* Section Sub-header */}
          <Text
            style={[
              styles.sectionHint,
              { color: colors.text.muted, fontFamily: typography.fontFamily.medium },
            ]}
          >
            {searchQuery.trim() ? 'Search Results' : 'Recent Suggestions'}
          </Text>

          {/* Members List — Clean: Avatar + Name only */}
          {isLoading && displayList.length === 0 ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="small" color={colors.primary.default} />
            </View>
          ) : displayList.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="search-outline" size={32} color={colors.text.muted} />
              <Text style={[styles.emptyText, { color: colors.text.muted }]}>
                {searchQuery ? `No members found matching "${searchQuery}"` : 'Type a name to search members'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={displayList}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              contentContainerStyle={{ paddingVertical: 4 }}
              renderItem={({ item }) => {
                const isOnline = isUserOnline(item.id);
                const isSuperAdmin = item.role === 'SUPER_ADMIN';
                const isAdmin = item.role === 'ADMIN';

                return (
                  <Pressable
                    onPress={() => onSelectUser(item)}
                    style={({ pressed }) => [
                      styles.userRow,
                      {
                        backgroundColor: pressed ? colors.background.muted : 'transparent',
                        borderColor: colors.border.default,
                      },
                    ]}
                  >
                    {/* Rounded rectangular photo/avatar */}
                    <View
                      style={[
                        styles.avatarWrap,
                        (isSuperAdmin || isAdmin) && [
                          styles.adminAvatarBorder,
                          { borderColor: isSuperAdmin ? colors.badge.amber : colors.badge.purple },
                        ],
                      ]}
                    >
                      <Avatar
                        avatarKey={item.avatarKey}
                        name={item.displayName || item.username}
                        size={42}
                        borderRadius={13}
                      />
                      {isOnline && (
                        <View
                          style={[
                            styles.presenceDot,
                            {
                              backgroundColor: colors.status.online,
                              borderColor: colors.background.card,
                            },
                          ]}
                        />
                      )}
                    </View>

                    {/* Member Name Only */}
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.userName,
                        {
                          color: colors.text.primary,
                          fontFamily: typography.fontFamily.semiBold,
                        },
                      ]}
                    >
                      {item.displayName || item.username}
                    </Text>

                    {/* Simple Message Arrow / Icon */}
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={colors.text.muted}
                      style={{ marginLeft: 'auto' }}
                    />
                  </Pressable>
                );
              }}
            />
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  backdropTouch: {
    ...StyleSheet.absoluteFill,
  },
  modalContent: {
    maxHeight: '75%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  dragIndicatorWrap: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  dragIndicator: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  title: {
    fontSize: 17,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    marginTop: 4,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    padding: 0,
  },
  sectionHint: {
    fontSize: 11,
    letterSpacing: 0.5,
    marginVertical: 6,
    paddingHorizontal: 2,
  },
  loadingBox: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatarWrap: {
    position: 'relative',
    marginRight: 12,
  },
  adminAvatarBorder: {
    borderWidth: 1.5,
    borderRadius: 15,
    padding: 1,
  },
  presenceDot: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  userName: {
    fontSize: 14,
    flex: 1,
  },
});
