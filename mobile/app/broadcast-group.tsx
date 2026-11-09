import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTheme, colors as themeColors } from '../src/theme/index';
import { useToast } from '../src/components/common/Toast';
import { Avatar } from '../src/components/common/Avatar';
import { fetchDirectoryUsersApi } from '../src/api/user.api';
import {
  createBroadcastGroupApi,
  updateBroadcastGroupApi,
  fetchBroadcastGroupsApi,
} from '../src/api/broadcast.api';
import type { CustomerItem, AdminItem } from '../src/types/index';

type DirectoryMember = CustomerItem | AdminItem;

interface SelectedMemberSummary {
  id: string;
  displayName: string;
  username: string;
  avatarKey?: string;
  customerId?: string;
}

export default function BroadcastGroupScreen() {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const isDark = mode === 'dark';

  const params = useLocalSearchParams<{ groupId?: string }>();
  const editGroupId = params.groupId && params.groupId !== 'undefined' ? String(params.groupId) : '';
  const isEditMode = Boolean(editGroupId);

  const PAGE_LIMIT = 25;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'all' | 'selected'>('all');
  const [members, setMembers] = useState<DirectoryMember[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedMembersMap, setSelectedMembersMap] = useState<Record<string, SelectedMemberSummary>>({});
  const [isLoadingGroup, setIsLoadingGroup] = useState(isEditMode);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const getMemberId = (m: any) => (m?.id || m?._id || '').toString();

  // Load existing group details when editing
  useEffect(() => {
    if (!editGroupId) return;
    let isMounted = true;
    (async () => {
      setIsLoadingGroup(true);
      try {
        const groups = await fetchBroadcastGroupsApi();
        if (!isMounted) return;
        const target = (groups || []).find(
          (g) => String(g.id || (g as any)._id) === editGroupId,
        );
        if (target) {
          setName(target.name || '');
          setDescription(target.description || '');
          const ids = new Set<string>();
          const map: Record<string, SelectedMemberSummary> = {};
          for (const rawMember of target.memberIds || []) {
            const mId =
              typeof rawMember === 'string'
                ? rawMember
                : String(rawMember.id || (rawMember as any)._id || '');
            if (!mId) continue;
            ids.add(mId);
            if (typeof rawMember === 'object' && rawMember !== null) {
              map[mId] = {
                id: mId,
                displayName: rawMember.displayName || rawMember.username || 'Customer',
                username: rawMember.username || 'customer',
                avatarKey: rawMember.avatarKey,
                customerId: rawMember.customerId,
              };
            }
          }
          setSelectedIds(ids);
          setSelectedMembersMap(map);
        }
      } catch {
        // Non-blocking fallback
      } finally {
        if (isMounted) setIsLoadingGroup(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [editGroupId]);

  const loadMembers = useCallback(async (pageNum = 1) => {
    if (pageNum === 1) {
      setIsLoadingMembers(true);
    } else {
      setIsLoadingMore(true);
    }

    try {
      const res = await fetchDirectoryUsersApi({
        page: pageNum,
        limit: PAGE_LIMIT,
        role: 'customers',
        search: searchQuery.trim() || undefined,
      });

      const nextList = res.users || [];
      setTotalCount(res.total || 0);
      setHasMore(pageNum < (res.totalPages || 1));
      setPage(pageNum);

      // Hydrate selectedMembersMap with any loaded directory entries
      setSelectedMembersMap((prev) => {
        const next = { ...prev };
        for (const m of nextList) {
          const id = getMemberId(m);
          if (id) {
            next[id] = {
              id,
              displayName: m.displayName || m.username,
              username: m.username,
              avatarKey: m.avatarKey,
              customerId: (m as any).customerId,
            };
          }
        }
        return next;
      });

      setMembers((prev) => {
        if (pageNum === 1) return nextList;
        const existingIds = new Set(prev.map((m) => getMemberId(m)));
        const fresh = nextList.filter((m) => !existingIds.has(getMemberId(m)));
        return [...prev, ...fresh];
      });
    } catch {
      if (pageNum === 1) setMembers([]);
    } finally {
      setIsLoadingMembers(false);
      setIsLoadingMore(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMembers(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [loadMembers]);

  const handleEndReached = () => {
    if (!hasMore || isLoadingMembers || isLoadingMore) return;
    loadMembers(page + 1);
  };

  // Selected member objects for the horizontal chip strip & "In Group" view
  const selectedMembersList = useMemo(() => {
    return Array.from(selectedIds).map((id) => {
      const fromMap = selectedMembersMap[id];
      if (fromMap) return fromMap;
      const fromLoaded = members.find((m) => getMemberId(m) === id);
      return {
        id,
        displayName: fromLoaded?.displayName || fromLoaded?.username || 'Customer',
        username: fromLoaded?.username || 'customer',
        avatarKey: fromLoaded?.avatarKey,
        customerId: (fromLoaded as any)?.customerId,
      };
    });
  }, [selectedIds, selectedMembersMap, members]);

  // Filtered members (supports "All Directory" vs "In Group" filter)
  const filteredMembers = useMemo(() => {
    const baseList: any[] =
      viewMode === 'selected' ? selectedMembersList : members;
    if (!searchQuery.trim()) return baseList;
    const q = searchQuery.toLowerCase().trim();
    return baseList.filter(
      (m) =>
        (m.displayName || '').toLowerCase().includes(q) ||
        (m.username || '').toLowerCase().includes(q) ||
        ((m as any).customerId || '').toLowerCase().includes(q),
    );
  }, [members, selectedMembersList, viewMode, searchQuery]);

  // Toggle single member (add or subtract)
  const handleToggleMember = (id: string, memberObj?: any) => {
    if (memberObj) {
      setSelectedMembersMap((prev) => ({
        ...prev,
        [id]: {
          id,
          displayName: memberObj.displayName || memberObj.username || 'Customer',
          username: memberObj.username || 'customer',
          avatarKey: memberObj.avatarKey,
          customerId: memberObj.customerId,
        },
      }));
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Toggle Select All
  const isAllSelected =
    filteredMembers.length > 0 &&
    filteredMembers.every((m) => selectedIds.has(getMemberId(m)));

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      // Deselect filtered
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const m of filteredMembers) {
          next.delete(getMemberId(m));
        }
        return next;
      });
    } else {
      // Select all filtered
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const m of filteredMembers) {
          next.add(getMemberId(m));
        }
        return next;
      });
    }
  };

  const handleSaveGroup = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('Required', 'Please enter a name for this broadcast group.');
      return;
    }

    if (selectedIds.size === 0) {
      Alert.alert('No Members', 'Please select at least 1 member for this broadcast group.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (isEditMode) {
        await updateBroadcastGroupApi(editGroupId, {
          name: trimmedName,
          description: description.trim(),
          memberIds: Array.from(selectedIds),
        });
        toast.show({
          message: `Group "${trimmedName}" updated (${selectedIds.size} members).`,
          type: 'success',
        });
      } else {
        await createBroadcastGroupApi({
          name: trimmedName,
          description: description.trim() || undefined,
          memberIds: Array.from(selectedIds),
        });
        toast.show({
          message: `Group "${trimmedName}" created (${selectedIds.size} members).`,
          type: 'success',
        });
      }
      router.back();
    } catch (err: any) {
      toast.show({
        message: err?.message || `Failed to ${isEditMode ? 'update' : 'create'} broadcast group`,
        type: 'error',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.container, { backgroundColor: colors.background.primary }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Top Header Bar */}
      <View style={[styles.headerBar, { borderBottomColor: colors.border.default }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={[styles.backBtn, { backgroundColor: colors.background.muted }]}
        >
          <Ionicons name="arrow-back" size={20} color={colors.text.primary} />
        </Pressable>

        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[styles.headerTitle, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
            {isEditMode ? 'Edit Broadcast Group' : 'New Broadcast Group'}
          </Text>
          <Text style={[styles.headerSubtitle, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
            {isEditMode ? 'Rename group or add & remove people' : 'Create a custom audience list'}
          </Text>
        </View>

        <Pressable
          onPress={handleSaveGroup}
          disabled={isSubmitting}
          style={[
            styles.headerSaveBtn,
            {
              backgroundColor: colors.primary.default,
              borderRadius: radius.full,
              opacity: isSubmitting ? 0.6 : 1,
            },
          ]}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color={colors.text.inverse} />
          ) : (
            <>
              <Ionicons name="checkmark" size={16} color={colors.text.inverse} style={{ marginRight: 4 }} />
              <Text style={[styles.headerSaveText, { fontFamily: typography.fontFamily.semiBold }]}>
                Save
              </Text>
            </>
          )}
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        {/* Group Details Form (Fixed Top Section) */}
        <View style={[styles.formCard, { backgroundColor: colors.background.card, borderColor: colors.border.default }]}>
          <Text style={[styles.inputLabel, { color: colors.text.secondary, fontFamily: typography.fontFamily.semiBold }]}>
            GROUP NAME *
          </Text>
          <TextInput
            style={[
              styles.inputBox,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
                color: colors.text.primary,
                fontFamily: typography.fontFamily.regular,
              },
            ]}
            placeholder="e.g. VIP Customers, Enterprise Accounts..."
            placeholderTextColor={colors.text.muted}
            value={name}
            onChangeText={setName}
            maxLength={100}
          />

          <Text style={[styles.inputLabel, { color: colors.text.secondary, fontFamily: typography.fontFamily.semiBold, marginTop: 12 }]}>
            DESCRIPTION (OPTIONAL)
          </Text>
          <TextInput
            style={[
              styles.inputBox,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
                color: colors.text.primary,
                fontFamily: typography.fontFamily.regular,
              },
            ]}
            placeholder="What is this group for?..."
            placeholderTextColor={colors.text.muted}
            value={description}
            onChangeText={setDescription}
            maxLength={300}
          />
        </View>

        {/* Member Search & Select All Controls */}
        <View style={styles.memberControlsRow}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.background.muted,
                borderColor: colors.border.default,
                borderRadius: radius.full,
              },
            ]}
          >
            <Ionicons name="search" size={16} color={colors.text.muted} style={{ marginRight: 8 }} />
            <TextInput
              style={[
                styles.searchInput,
                {
                  color: colors.text.primary,
                  fontFamily: typography.fontFamily.regular,
                },
              ]}
              placeholder="Search member by name..."
              placeholderTextColor={colors.text.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {Boolean(searchQuery) && (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={colors.text.muted} />
              </Pressable>
            )}
          </View>

          {/* Select All Toggle Button */}
          <Pressable
            onPress={handleToggleSelectAll}
            style={[
              styles.selectAllBtn,
              {
                backgroundColor: isAllSelected ? colors.primary.subtle : 'transparent',
                borderColor: isAllSelected ? colors.primary.default : colors.border.default,
              },
            ]}
          >
            <Ionicons
              name={isAllSelected ? 'checkbox' : 'square-outline'}
              size={17}
              color={isAllSelected ? colors.primary.default : colors.text.secondary}
              style={{ marginRight: 5 }}
            />
            <Text
              style={[
                styles.selectAllText,
                {
                  color: isAllSelected ? colors.primary.default : colors.text.secondary,
                  fontFamily: typography.fontFamily.semiBold,
                },
              ]}
            >
              Select All
            </Text>
          </Pressable>
        </View>

        {/* Minimalistic Selected Members Chip Strip (One-tap subtract/remove) */}
        {selectedMembersList.length > 0 && (
          <View style={styles.selectedChipsWrap}>
            <ScrollView
              horizontal
              keyboardShouldPersistTaps="always"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.selectedChipsScroll}
            >
              {selectedMembersList.map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => handleToggleMember(m.id)}
                  style={({ pressed }) => [
                    styles.memberChip,
                    {
                      backgroundColor: colors.primary.subtle,
                      borderColor: colors.primary.default,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.memberChipName,
                      {
                        color: colors.primary.default,
                        fontFamily: typography.fontFamily.semiBold,
                      },
                    ]}
                  >
                    {m.displayName}
                  </Text>
                  <Ionicons
                    name="close-circle"
                    size={15}
                    color={colors.primary.default}
                    style={{ marginLeft: 5 }}
                  />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Counter Badge + Minimalistic Filter Toggle (All Directory vs In Group) */}
        <View style={styles.counterRow}>
          <Text style={[styles.counterText, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
            MEMBERS ({selectedIds.size} in group{totalCount > 0 ? ` • ${totalCount} total` : ''})
          </Text>

          <View style={styles.filterPillsRow}>
            <Pressable
              onPress={() => setViewMode('all')}
              style={[
                styles.miniFilterPill,
                {
                  backgroundColor: viewMode === 'all' ? colors.primary.default : colors.background.muted,
                },
              ]}
            >
              <Text
                style={[
                  styles.miniFilterText,
                  {
                    color: viewMode === 'all' ? colors.text.inverse : colors.text.secondary,
                    fontFamily: viewMode === 'all' ? typography.fontFamily.semiBold : typography.fontFamily.medium,
                  },
                ]}
              >
                All
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setViewMode('selected')}
              style={[
                styles.miniFilterPill,
                {
                  backgroundColor: viewMode === 'selected' ? colors.primary.default : colors.background.muted,
                },
              ]}
            >
              <Text
                style={[
                  styles.miniFilterText,
                  {
                    color: viewMode === 'selected' ? colors.text.inverse : colors.text.secondary,
                    fontFamily: viewMode === 'selected' ? typography.fontFamily.semiBold : typography.fontFamily.medium,
                  },
                ]}
              >
                In Group ({selectedIds.size})
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Members FlatList */}
        {isLoadingGroup || isLoadingMembers ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.primary.default} />
            <Text style={[styles.loadingText, { color: colors.text.muted }]}>Loading directory members...</Text>
          </View>
        ) : filteredMembers.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons name="people-outline" size={38} color={colors.text.muted} />
            <Text style={[styles.emptyText, { color: colors.text.muted }]}>
              {searchQuery ? `No members matching "${searchQuery}"` : 'No users available in directory'}
            </Text>
          </View>
        ) : (
          <FlatList
            data={filteredMembers}
            keyExtractor={(item) => getMemberId(item)}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            onEndReached={handleEndReached}
            onEndReachedThreshold={0.4}
            ListFooterComponent={
              isLoadingMore ? (
                <View style={{ paddingVertical: 14, alignItems: 'center' }}>
                  <ActivityIndicator size="small" color={colors.primary.default} />
                </View>
              ) : undefined
            }
            contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, 20) + 80 }]}
            renderItem={({ item }) => {
              const mId = getMemberId(item);
              const isSelected = selectedIds.has(mId);
              return (
                <Pressable
                  onPress={() => handleToggleMember(mId, item)}
                  style={({ pressed }) => [
                    styles.memberRow,
                    {
                      backgroundColor: isSelected
                        ? colors.primary.subtle
                        : colors.background.card,
                      borderColor: isSelected ? colors.primary.default : colors.border.default,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name={isSelected ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={isSelected ? colors.primary.default : colors.text.muted}
                    style={{ marginRight: 12 }}
                  />

                  <Avatar
                    avatarKey={item.avatarKey}
                    name={item.displayName || item.username}
                    size={40}
                    borderRadius={13}
                  />

                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.memberName,
                        {
                          color: colors.text.primary,
                          fontFamily: isSelected
                            ? typography.fontFamily.semiBold
                            : typography.fontFamily.regular,
                        },
                      ]}
                    >
                      {item.displayName || item.username}
                    </Text>
                    <Text style={[styles.memberHandle, { color: colors.text.muted }]}>
                      @{item.username}
                      {(item as any).customerId ? ` • ${(item as any).customerId}` : ''}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.addRemoveActionPill,
                      {
                        backgroundColor: isSelected
                          ? 'rgba(239, 68, 68, 0.10)'
                          : colors.background.muted,
                        borderColor: isSelected ? 'rgba(239, 68, 68, 0.30)' : colors.border.default,
                      },
                    ]}
                  >
                    <Ionicons
                      name={isSelected ? 'remove' : 'add'}
                      size={14}
                      color={isSelected ? colors.status.error : colors.primary.default}
                    />
                    <Text
                      style={[
                        styles.addRemoveActionText,
                        {
                          color: isSelected ? colors.status.error : colors.primary.default,
                          fontFamily: typography.fontFamily.semiBold,
                        },
                      ]}
                    >
                      {isSelected ? 'Remove' : 'Add'}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
          />
        )}

        {/* Bottom Save Bar */}
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: colors.background.card,
              borderTopColor: colors.border.default,
              paddingBottom: Math.max(insets.bottom, 14) + 6,
            },
          ]}
        >
          <Pressable
            onPress={handleSaveGroup}
            disabled={isSubmitting}
            style={[
              styles.bottomSaveBtn,
              {
                backgroundColor: colors.primary.default,
                borderRadius: radius.xl,
                opacity: isSubmitting ? 0.7 : 1,
              },
            ]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color={colors.text.inverse} />
            ) : (
              <>
                <Ionicons name="save-outline" size={18} color={colors.text.inverse} style={{ marginRight: 8 }} />
                <Text style={[styles.bottomSaveText, { fontFamily: typography.fontFamily.bold }]}>
                  {isEditMode
                    ? `Update Group (${selectedIds.size})`
                    : `Save Broadcast Group (${selectedIds.size})`}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
  },
  headerSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  headerSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  headerSaveText: {
    color: themeColors.white,
    fontSize: 13,
  },
  formCard: {
    marginHorizontal: 16,
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  inputLabel: {
    fontSize: 10,
    letterSpacing: 0.8,
    marginBottom: 5,
  },
  inputBox: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  memberControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 6,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 40,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 12,
    padding: 0,
  },
  selectAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
  },
  selectAllText: {
    fontSize: 12,
  },
  selectedChipsWrap: {
    marginTop: 4,
    marginBottom: 4,
  },
  selectedChipsScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 11,
    paddingRight: 8,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 160,
  },
  memberChipName: {
    fontSize: 12,
    flexShrink: 1,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginVertical: 6,
  },
  counterText: {
    fontSize: 10,
    letterSpacing: 0.8,
  },
  filterPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniFilterPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  miniFilterText: {
    fontSize: 11,
  },
  addRemoveActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginLeft: 8,
  },
  addRemoveActionText: {
    fontSize: 11,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  memberName: {
    fontSize: 14,
  },
  memberHandle: {
    fontSize: 11,
    marginTop: 1,
  },
  loadingWrap: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
  },
  emptyWrap: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bottomSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  bottomSaveText: {
    color: themeColors.white,
    fontSize: 15,
  },
});

