import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme, colors as themeColors } from '../../theme/index';
import { AppRoutes } from '../../constants/routes';
import { socketService } from '../../services/socket.service';
import {
  fetchBroadcastGroupsApi,
  deleteBroadcastGroupApi,
  type BroadcastGroupItem,
} from '../../api/broadcast.api';

export function SuperAdminBroadcastView() {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isDark = mode === 'dark';
  const bottomBarPadding = Math.max(insets.bottom, 12) + 84;

  const [groups, setGroups] = useState<BroadcastGroupItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const grpRes = await fetchBroadcastGroupsApi();
      setGroups(grpRes || []);
    } catch {
      setGroups([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  useEffect(() => {
    const socket = socketService.getSocket();
    if (!socket) return;
    const handleBroadcastSent = () => {
      loadData();
    };
    socket.on('broadcast:sent', handleBroadcastSent);
    return () => {
      socket.off('broadcast:sent', handleBroadcastSent);
    };
  }, [loadData]);

  const onRefresh = async () => {
    setIsRefreshing(true);
    await loadData();
    setIsRefreshing(false);
  };

  const handleDeleteGroup = (group: BroadcastGroupItem) => {
    Alert.alert(
      'Delete Group',
      `Delete "${group.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteBroadcastGroupApi(group.id || (group as any)._id);
              loadData();
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Failed to delete group');
            }
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background.primary }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        {/* Clean Header Bar */}
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
            Broadcasts
          </Text>

          <View style={styles.headerActions}>
            {/* Archive / History Screen */}
            <Pressable
              onPress={() => router.push(AppRoutes.BROADCAST_HISTORY as any)}
              hitSlop={10}
              style={[
                styles.iconBtn,
                {
                  backgroundColor: colors.background.muted,
                  borderRadius: radius.full,
                },
              ]}
            >
              <Ionicons name="archive-outline" size={18} color={colors.text.secondary} />
            </Pressable>

            {/* Compose Button */}
            <Pressable
              onPress={() => router.push(AppRoutes.BROADCAST_COMPOSE as any)}
              style={[
                styles.newBtn,
                {
                  backgroundColor: colors.primary.default,
                  borderRadius: radius.full,
                },
              ]}
            >
              <Ionicons name="paper-plane" size={13} color={colors.text.inverse} style={{ marginRight: 5 }} />
              <Text style={[styles.newBtnText, { fontFamily: typography.fontFamily.semiBold }]}>
                New
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Content */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomBarPadding }]}
          keyboardShouldPersistTaps="always"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary.default}
            />
          }
        >
          {/* 1. Quick Action: Notification Pop / Offer */}
          <Pressable
            onPress={() =>
              router.push({
                pathname: AppRoutes.BROADCAST_COMPOSE as any,
                params: { channel: 'NOTIFICATION' },
              })
            }
            style={({ pressed }) => [
              styles.quickSendRow,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
                borderRadius: radius.lg,
                opacity: pressed ? 0.85 : 1,
                marginBottom: 10,
              },
            ]}
          >
            <View style={[styles.quickIconWrap, { backgroundColor: themeColors.amber[500] }]}>
              <Ionicons name="notifications" size={18} color={themeColors.white} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.quickRowTitle, { color: colors.text.primary, fontFamily: typography.fontFamily.semiBold }]}>
                Notification Pop / Offer
              </Text>
              <Text style={[styles.quickRowSub, { color: colors.text.muted }]}>
                Pop banner in Bell Hub & Push (clean, no chat clutter)
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.text.muted} />
          </Pressable>

          {/* 2. Quick Action: Chat Message Blast */}
          <Pressable
            onPress={() =>
              router.push({
                pathname: AppRoutes.BROADCAST_COMPOSE as any,
                params: { channel: 'MESSAGE' },
              })
            }
            style={({ pressed }) => [
              styles.quickSendRow,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
                borderRadius: radius.lg,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={[styles.quickIconWrap, { backgroundColor: colors.primary.default }]}>
              <Ionicons name="chatbubbles" size={18} color={colors.text.inverse} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.quickRowTitle, { color: colors.text.primary, fontFamily: typography.fontFamily.semiBold }]}>
                Chat Message Broadcast
              </Text>
              <Text style={[styles.quickRowSub, { color: colors.text.muted }]}>
                Send message directly into customer 1-on-1 support chat
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.text.muted} />
          </Pressable>

          {/* Groups Section Header */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text.secondary, fontFamily: typography.fontFamily.semiBold }]}>
              GROUPS ({groups.length})
            </Text>

            <Pressable
              onPress={() => router.push(AppRoutes.BROADCAST_GROUP as any)}
              style={styles.newGroupBtn}
            >
              <Ionicons name="add" size={16} color={colors.primary.default} style={{ marginRight: 2 }} />
              <Text style={[styles.newGroupBtnText, { color: colors.primary.default, fontFamily: typography.fontFamily.semiBold }]}>
                Create Group
              </Text>
            </Pressable>
          </View>

          {/* Groups List */}
          {isLoading && !isRefreshing ? (
            <ActivityIndicator size="small" color={colors.primary.default} style={{ marginVertical: 30 }} />
          ) : groups.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: colors.background.card, borderColor: colors.border.default, borderRadius: radius.lg }]}>
              <Ionicons name="layers-outline" size={36} color={colors.text.muted} />
              <Text style={[styles.emptyTitle, { color: colors.text.primary, fontFamily: typography.fontFamily.semiBold }]}>
                No Groups Created
              </Text>
              <Text style={[styles.emptySub, { color: colors.text.muted }]}>
                Create audience groups to message segments of customers together.
              </Text>
              <Pressable
                onPress={() => router.push(AppRoutes.BROADCAST_GROUP as any)}
                style={[styles.emptyCreateBtn, { backgroundColor: colors.primary.default, borderRadius: radius.full }]}
              >
                <Text style={[styles.emptyCreateBtnText, { fontFamily: typography.fontFamily.semiBold }]}>
                  Create First Group
                </Text>
              </Pressable>
            </View>
          ) : (
            groups.map((grp) => {
              const gId = grp.id || (grp as any)._id;
              const memberCount = grp.memberIds?.length || 0;
              return (
                <View
                  key={gId}
                  style={[
                    styles.groupItemCard,
                    {
                      backgroundColor: colors.background.card,
                      borderColor: colors.border.default,
                      borderRadius: radius.lg,
                    },
                  ]}
                >
                  <View style={styles.groupInfoRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.groupItemTitle, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
                        {grp.name}
                      </Text>
                      <Text style={[styles.groupItemCount, { color: colors.text.muted }]}>
                        {memberCount} customer{memberCount === 1 ? '' : 's'}
                      </Text>
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      {/* Edit group (name & add/remove people) */}
                      <Pressable
                        onPress={() => {
                          router.push({
                            pathname: AppRoutes.BROADCAST_GROUP as any,
                            params: { groupId: gId },
                          });
                        }}
                        hitSlop={8}
                        style={styles.deleteIconBtn}
                        accessibilityLabel="Edit group"
                      >
                        <Ionicons name="create-outline" size={17} color={colors.text.secondary} />
                      </Pressable>

                      {/* Delete action */}
                      <Pressable
                        onPress={() => handleDeleteGroup(grp)}
                        hitSlop={8}
                        style={styles.deleteIconBtn}
                        accessibilityLabel="Delete group"
                      >
                        <Ionicons name="trash-outline" size={16} color={colors.status.error} />
                      </Pressable>
                    </View>
                  </View>

                  {Boolean(grp.description) && (
                    <Text numberOfLines={2} style={[styles.groupItemDesc, { color: colors.text.secondary }]}>
                      {grp.description}
                    </Text>
                  )}

                  <Pressable
                    onPress={() => {
                      router.push({
                        pathname: AppRoutes.BROADCAST_COMPOSE as any,
                        params: { groupId: gId },
                      });
                    }}
                    style={[styles.groupSendBtn, { backgroundColor: colors.primary.default, borderRadius: radius.full }]}
                  >
                    <Ionicons name="paper-plane" size={12} color={colors.text.inverse} style={{ marginRight: 5 }} />
                    <Text style={styles.groupSendBtnText}>
                      Send to Group
                    </Text>
                  </Pressable>
                </View>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  title: {
    fontSize: 24,
    letterSpacing: -0.4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  newBtnText: {
    color: themeColors.white,
    fontSize: 13,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
    gap: 14,
  },
  quickSendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
  },
  quickIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickRowTitle: {
    fontSize: 14,
  },
  quickRowSub: {
    fontSize: 12,
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 12,
    letterSpacing: 0.5,
  },
  newGroupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  newGroupBtnText: {
    fontSize: 13,
  },
  emptyCard: {
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyCreateBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    marginTop: 6,
  },
  emptyCreateBtnText: {
    color: themeColors.white,
    fontSize: 13,
  },
  groupItemCard: {
    padding: 14,
    borderWidth: 1,
    gap: 10,
  },
  groupInfoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  groupItemTitle: {
    fontSize: 15,
  },
  groupItemCount: {
    fontSize: 12,
    marginTop: 2,
  },
  deleteIconBtn: {
    padding: 4,
  },
  groupItemDesc: {
    fontSize: 13,
    lineHeight: 18,
  },
  groupSendBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  groupSendBtnText: {
    color: themeColors.white,
    fontSize: 12,
    fontWeight: '600',
  },
});
