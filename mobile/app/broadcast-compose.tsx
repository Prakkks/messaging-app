import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useTheme, colors as themeColors } from '../src/theme/index';
import { AppRoutes } from '../src/constants/routes';
import { Avatar } from '../src/components/common/Avatar';
import { useToast } from '../src/components/common/Toast';
import {
  fetchBroadcastGroupsApi,
  sendBroadcastMessageApi,
  type BroadcastGroupItem,
} from '../src/api/broadcast.api';
import { fetchDirectoryUsersApi } from '../src/api/user.api';
import {
  CUSTOMER_POINT_BRACKETS,
  type CustomerPointBracketKey,
} from '../src/constants/points';
import type { CustomerItem, AdminItem } from '../src/types/index';

type AudienceMode = 'ALL' | 'TIER' | 'GROUP' | 'INDIVIDUAL';
type TimingMode = 'NOW' | 'SCHEDULE';
type BroadcastChannel = 'NOTIFICATION' | 'MESSAGE' | 'BOTH';
type DirectoryMember = CustomerItem | AdminItem;

export default function BroadcastComposeScreen() {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const isDark = mode === 'dark';

  const params = useLocalSearchParams<{
    groupId?: string;
    title?: string;
    content?: string;
    channel?: BroadcastChannel;
    targetTier?: string;
    recipientIds?: string;
  }>();

  const resolvePointBracketKey = (rawTier?: string): CustomerPointBracketKey => {
    if (!rawTier) return 'GT_50';
    if (rawTier === 'GT_50' || rawTier === 'GT_40' || rawTier === 'GT_10' || rawTier === 'LT_10') {
      return rawTier;
    }
    // Map legacy tiers cleanly to point brackets
    if (rawTier === 'DIAMOND' || rawTier === 'PLATINUM' || rawTier === 'GOLD') return 'GT_50';
    if (rawTier === 'SILVER') return 'GT_40';
    return 'LT_10';
  };

  // Campaign Inputs — pre-filled if using a template
  const [title, setTitle] = useState(params.title ? String(params.title) : '');
  const [content, setContent] = useState(params.content ? String(params.content) : '');

  // Broadcast Delivery Channel (Notification Hub vs Direct Chat Message)
  const [channel, setChannel] = useState<BroadcastChannel>(
    params.channel ? (String(params.channel) as BroadcastChannel) : 'NOTIFICATION',
  );

  // Audience Mode
  const [audienceMode, setAudienceMode] = useState<AudienceMode>(() => {
    if (params.groupId) return 'GROUP';
    if (params.targetTier) return 'TIER';
    if (params.recipientIds) return 'INDIVIDUAL';
    return 'ALL';
  });
  const [selectedTier, setSelectedTier] = useState<CustomerPointBracketKey>(() =>
    resolvePointBracketKey(params.targetTier ? String(params.targetTier) : undefined),
  );

  // Delivery Timing & Scheduling
  const [timingMode, setTimingMode] = useState<TimingMode>('NOW');
  const [scheduledDelayMins, setScheduledDelayMins] = useState<number>(60);
  const scheduledDate = useMemo(() => {
    return new Date(Date.now() + scheduledDelayMins * 60 * 1000);
  }, [scheduledDelayMins]);

  // Group Target State
  const [groups, setGroups] = useState<BroadcastGroupItem[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>(
    params.groupId ? String(params.groupId) : '',
  );
  const [isLoadingGroups, setIsLoadingGroups] = useState(false);

  // Individual Customer Picker State (Modal to prevent screen overflow)
  const PAGE_LIMIT = 25;
  const [customers, setCustomers] = useState<DirectoryMember[]>([]);
  const [customerPage, setCustomerPage] = useState(1);
  const [totalCustomersCount, setTotalCustomersCount] = useState(0);
  const [customerHasMore, setCustomerHasMore] = useState(false);
  const [isLoadingMoreCustomers, setIsLoadingMoreCustomers] = useState(false);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<Set<string>>(() => {
    if (params.recipientIds) {
      const ids = String(params.recipientIds)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return new Set(ids);
    }
    return new Set();
  });
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustomerPicker, setShowCustomerPicker] = useState(false);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);

  const [isSending, setIsSending] = useState(false);

  // Load Groups
  const loadGroups = useCallback(async () => {
    setIsLoadingGroups(true);
    try {
      const res = await fetchBroadcastGroupsApi();
      setGroups(res || []);
      if (!selectedGroupId && res && res.length > 0) {
        setSelectedGroupId(res[0].id || (res[0] as any)._id);
      }
    } catch {
      setGroups([]);
    } finally {
      setIsLoadingGroups(false);
    }
  }, [selectedGroupId]);

  // Load Customers with 25-item auto-fetching pagination
  const loadCustomers = useCallback(async (pageNum = 1) => {
    if (pageNum === 1) {
      setIsLoadingCustomers(true);
    } else {
      setIsLoadingMoreCustomers(true);
    }

    try {
      const res = await fetchDirectoryUsersApi({
        page: pageNum,
        limit: PAGE_LIMIT,
        role: 'customers',
        search: customerSearch.trim() || undefined,
      });

      const nextList = res.users || [];
      setTotalCustomersCount(res.total || 0);
      setCustomerHasMore(pageNum < (res.totalPages || 1));
      setCustomerPage(pageNum);

      setCustomers((prev) => {
        if (pageNum === 1) return nextList;
        const seenIds = new Set(prev.map((c) => getMemberId(c)));
        const fresh = nextList.filter((c) => !seenIds.has(getMemberId(c)));
        return [...prev, ...fresh];
      });
    } catch {
      if (pageNum === 1) setCustomers([]);
    } finally {
      setIsLoadingCustomers(false);
      setIsLoadingMoreCustomers(false);
    }
  }, [customerSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCustomers(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [loadCustomers]);

  const handleEndReached = () => {
    if (!customerHasMore || isLoadingCustomers || isLoadingMoreCustomers) return;
    loadCustomers(customerPage + 1);
  };

  useFocusEffect(
    useCallback(() => {
      loadGroups();
    }, [loadGroups])
  );

  // Sync route params (when Reusing a broadcast from History or selecting a Group)
  useEffect(() => {
    if (params.title) setTitle(String(params.title));
    if (params.content) setContent(String(params.content));
    if (params.channel) {
      const ch = String(params.channel).toUpperCase();
      if (ch === 'NOTIFICATION' || ch === 'MESSAGE' || ch === 'BOTH') {
        setChannel(ch);
      }
    }
    if (params.groupId) {
      setAudienceMode('GROUP');
      setSelectedGroupId(String(params.groupId));
    } else if (params.targetTier) {
      setAudienceMode('TIER');
      setSelectedTier(resolvePointBracketKey(String(params.targetTier)));
    } else if (params.recipientIds) {
      const ids = String(params.recipientIds)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (ids.length > 0) {
        setAudienceMode('INDIVIDUAL');
        setSelectedCustomerIds(new Set(ids));
      }
    }
  }, [params.title, params.content, params.channel, params.groupId, params.targetTier, params.recipientIds]);

  const getMemberId = (m: any) => (m.id || m._id || '').toString();

  // Filtered customers for the modal picker
  const filteredCustomers = useMemo(() => {
    if (!customerSearch.trim()) return customers;
    const q = customerSearch.toLowerCase().trim();
    return customers.filter(
      (c) =>
        (c.displayName || '').toLowerCase().includes(q) ||
        (c.username || '').toLowerCase().includes(q) ||
        ((c as any).customerId || '').toLowerCase().includes(q),
    );
  }, [customers, customerSearch]);

  const handleToggleCustomer = (id: string) => {
    setSelectedCustomerIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const isAllFilteredSelected =
    filteredCustomers.length > 0 &&
    filteredCustomers.every((c) => selectedCustomerIds.has(getMemberId(c)));

  const handleToggleSelectAll = () => {
    if (isAllFilteredSelected) {
      setSelectedCustomerIds((prev) => {
        const next = new Set(prev);
        for (const c of filteredCustomers) {
          next.delete(getMemberId(c));
        }
        return next;
      });
    } else {
      setSelectedCustomerIds((prev) => {
        const next = new Set(prev);
        for (const c of filteredCustomers) {
          next.add(getMemberId(c));
        }
        return next;
      });
    }
  };

  const selectedGroupObj = groups.find(
    (g) => (g.id || (g as any)._id) === selectedGroupId,
  );

  const handleSend = async () => {
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();

    if (!trimmedTitle) {
      Alert.alert('Title Required', 'Please enter a title or subject.');
      return;
    }

    if (!trimmedContent) {
      Alert.alert('Message Required', 'Please write your broadcast message.');
      return;
    }

    let payload: any = {
      title: trimmedTitle,
      content: trimmedContent,
      channel,
      actionType: channel === 'NOTIFICATION' ? 'CHAT_SUPPORT' : 'INFO_NOTICE',
    };

    if (timingMode === 'SCHEDULE') {
      payload.scheduledAt = scheduledDate.toISOString();
    }

    let targetSummary = '';

    if (audienceMode === 'ALL') {
      targetSummary = 'All active customers';
      payload.isAllCustomers = true;
    } else if (audienceMode === 'TIER') {
      const bracketObj = CUSTOMER_POINT_BRACKETS.find((b) => b.key === selectedTier);
      targetSummary = `Points Bracket: ${bracketObj?.label || selectedTier}`;
      payload.targetTier = selectedTier;
    } else if (audienceMode === 'GROUP') {
      if (!selectedGroupId) {
        Alert.alert('Select Group', 'Please select a broadcast group.');
        return;
      }
      targetSummary = `Group: ${selectedGroupObj?.name || 'Selected Group'} (${selectedGroupObj?.memberIds?.length || 0} members)`;
      payload.groupId = selectedGroupId;
    } else {
      if (selectedCustomerIds.size === 0) {
        Alert.alert('Select Recipients', 'Please select at least 1 customer.');
        return;
      }
      targetSummary = `${selectedCustomerIds.size} selected customer(s)`;
      payload.recipientIds = Array.from(selectedCustomerIds);
    }

    const channelSummary =
      channel === 'NOTIFICATION'
        ? '🔔 Notification Hub (Clean, no chat clutter)'
        : channel === 'MESSAGE'
        ? '💬 Direct Support Chat'
        : '🔔💬 Both Notification & Chat';

    const confirmTitle = timingMode === 'SCHEDULE' ? 'Schedule Broadcast' : 'Send Broadcast';
    const confirmMessage = timingMode === 'SCHEDULE'
      ? `Schedule this campaign via ${channelSummary} for ${scheduledDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} to ${targetSummary}?`
      : `Ready to dispatch via ${channelSummary} to ${targetSummary}?`;

    Alert.alert(
      confirmTitle,
      confirmMessage,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: timingMode === 'SCHEDULE' ? 'Schedule' : 'Send',
          style: 'default',
          onPress: async () => {
            setIsSending(true);
            try {
              const res = await sendBroadcastMessageApi(payload);
              toast.show({
                message:
                  timingMode === 'SCHEDULE'
                    ? `Campaign scheduled for ${scheduledDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
                    : (res as any)?.status === 'SENDING'
                    ? `Broadcast queued for ${res.totalTargeted || res.deliveredCount} recipients in background.`
                    : `Broadcast delivered to ${res.deliveredCount} recipient(s).`,
                type: 'success',
              });
              router.back();
            } catch (err: any) {
              toast.show({
                message: err?.message || 'Failed to dispatch broadcast.',
                type: 'error',
              });
            } finally {
              setIsSending(false);
            }
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background.primary }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Clean Top Header (Permanently pinned safely below the notch / status bar) */}
      <View
        style={[
          styles.headerBar,
          {
            paddingTop: insets.top + (Platform.OS === 'android' ? 8 : 4),
            paddingBottom: 12,
            borderBottomColor: colors.border.default,
            backgroundColor: colors.background.primary,
          },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={[styles.backBtn, { backgroundColor: colors.background.muted }]}
        >
          <Ionicons name="arrow-back" size={20} color={colors.text.primary} />
        </Pressable>

        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[styles.headerTitle, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
            New Broadcast
          </Text>
        </View>

        {/* Sent Archive Quick Link */}
        <Pressable
          onPress={() => router.push(AppRoutes.BROADCAST_HISTORY as any)}
          hitSlop={10}
          style={[styles.iconLinkBtn, { backgroundColor: colors.background.muted, marginRight: 8 }]}
        >
          <Ionicons name="archive-outline" size={17} color={colors.text.secondary} />
        </Pressable>

        {/* Primary Send Button */}
        <Pressable
          onPress={handleSend}
          disabled={isSending}
          style={[
            styles.headerSendBtn,
            {
              backgroundColor: colors.primary.default,
              borderRadius: radius.full,
              opacity: isSending ? 0.6 : 1,
            },
          ]}
        >
          {isSending ? (
            <ActivityIndicator size="small" color={colors.text.inverse} />
          ) : (
            <>
              <Ionicons
                name={timingMode === 'SCHEDULE' ? 'time-outline' : 'paper-plane'}
                size={13}
                color={colors.text.inverse}
                style={{ marginRight: 5 }}
              />
              <Text style={[styles.headerSendText, { fontFamily: typography.fontFamily.semiBold }]}>
                {timingMode === 'SCHEDULE' ? 'Schedule' : 'Send'}
              </Text>
            </>
          )}
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={[styles.contentWrap, { paddingBottom: Math.max(insets.bottom, 20) + 40 }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Delivery Channel Selector: Notification Hub vs Chat Message */}
          <View style={styles.recipientSection}>
            <Text style={[styles.fieldLabel, { color: colors.text.secondary, fontFamily: typography.fontFamily.semiBold }]}>
              Channel:
            </Text>
            <View style={styles.pillsRow}>
              {(
                [
                  { key: 'NOTIFICATION', label: '🔔 Notification Hub' },
                  { key: 'MESSAGE', label: '💬 Support Chat' },
                  { key: 'BOTH', label: '🔔💬 Both' },
                ] as const
              ).map((item) => {
                const isSelected = channel === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => setChannel(item.key)}
                    style={[
                      styles.pillBtn,
                      {
                        backgroundColor: isSelected ? colors.primary.default : colors.background.muted,
                        borderRadius: radius.full,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillBtnText,
                        {
                          color: isSelected ? colors.text.inverse : colors.text.secondary,
                          fontFamily: isSelected ? typography.fontFamily.bold : typography.fontFamily.medium,
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Channel Explanatory Hint */}
            <View
              style={[
                styles.channelHintBox,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                  borderColor: colors.border.default,
                  borderRadius: radius.md,
                },
              ]}
            >
              <Ionicons
                name={channel === 'NOTIFICATION' ? 'information-circle-outline' : channel === 'MESSAGE' ? 'chatbubble-ellipses-outline' : 'megaphone-outline'}
                size={15}
                color={colors.primary.default}
                style={{ marginRight: 6, marginTop: 1 }}
              />
              <Text style={[styles.channelHintText, { color: colors.text.secondary, fontFamily: typography.fontFamily.regular }]}>
                {channel === 'NOTIFICATION'
                  ? 'Delivered as a notification.'
                  : channel === 'MESSAGE'
                  ? 'Delivered directly into chat as an active message.'
                  : 'Delivered to both the Notification and the direct chat.'}
              </Text>
            </View>
          </View>

          {/* 1. Sleek Audience Selector */}
          <View style={styles.recipientSection}>
            <Text style={[styles.fieldLabel, { color: colors.text.secondary, fontFamily: typography.fontFamily.semiBold }]}>
              To:
            </Text>

            <View style={styles.pillsRow}>
              {/* Pill 1: All */}
              <Pressable
                onPress={() => setAudienceMode('ALL')}
                style={[
                  styles.pillBtn,
                  {
                    backgroundColor: audienceMode === 'ALL' ? colors.primary.default : colors.background.muted,
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pillBtnText,
                    {
                      color: audienceMode === 'ALL' ? colors.text.inverse : colors.text.secondary,
                      fontFamily: audienceMode === 'ALL' ? typography.fontFamily.bold : typography.fontFamily.medium,
                    },
                  ]}
                >
                  All Customers
                </Text>
              </Pressable>

              {/* Pill 2: Customer Points Bracket */}
              <Pressable
                onPress={() => setAudienceMode('TIER')}
                style={[
                  styles.pillBtn,
                  {
                    backgroundColor: audienceMode === 'TIER' ? colors.primary.default : colors.background.muted,
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pillBtnText,
                    {
                      color: audienceMode === 'TIER' ? colors.text.inverse : colors.text.secondary,
                      fontFamily: audienceMode === 'TIER' ? typography.fontFamily.bold : typography.fontFamily.medium,
                    },
                  ]}
                >
                  Points ⭐
                </Text>
              </Pressable>

              {/* Pill 3: Group */}
              <Pressable
                onPress={() => setAudienceMode('GROUP')}
                style={[
                  styles.pillBtn,
                  {
                    backgroundColor: audienceMode === 'GROUP' ? colors.primary.default : colors.background.muted,
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pillBtnText,
                    {
                      color: audienceMode === 'GROUP' ? colors.text.inverse : colors.text.secondary,
                      fontFamily: audienceMode === 'GROUP' ? typography.fontFamily.bold : typography.fontFamily.medium,
                    },
                  ]}
                >
                  Group
                </Text>
              </Pressable>

              {/* Pill 3: Specific People */}
              <Pressable
                onPress={() => {
                  setAudienceMode('INDIVIDUAL');
                  setShowCustomerPicker(true);
                }}
                style={[
                  styles.pillBtn,
                  {
                    backgroundColor: audienceMode === 'INDIVIDUAL' ? colors.primary.default : colors.background.muted,
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pillBtnText,
                    {
                      color: audienceMode === 'INDIVIDUAL' ? colors.text.inverse : colors.text.secondary,
                      fontFamily: audienceMode === 'INDIVIDUAL' ? typography.fontFamily.bold : typography.fontFamily.medium,
                    },
                  ]}
                >
                  Specific People {selectedCustomerIds.size > 0 ? `(${selectedCustomerIds.size})` : ''}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Points Bracket Selector Sub-row if in TIER mode */}
          {audienceMode === 'TIER' && (
            <View style={styles.groupChipsContainer}>
              <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {CUSTOMER_POINT_BRACKETS.map((b) => {
                  const isSelected = selectedTier === b.key;
                  const bracketColors = isDark ? b.dark : b.light;
                  return (
                    <Pressable
                      key={b.key}
                      onPress={() => setSelectedTier(b.key)}
                      style={[
                        styles.groupChip,
                        {
                          backgroundColor: isSelected ? colors.primary.default : bracketColors.bgColor,
                          borderColor: isSelected ? colors.primary.default : bracketColors.borderColor,
                        },
                      ]}
                    >
                      <Ionicons
                        name="star"
                        size={12}
                        color={isSelected ? colors.text.inverse : bracketColors.color}
                        style={{ marginRight: 5 }}
                      />
                      <Text
                        style={[
                          styles.groupChipText,
                          {
                            color: isSelected ? colors.text.inverse : bracketColors.color,
                            fontFamily: isSelected ? typography.fontFamily.bold : typography.fontFamily.semiBold,
                          },
                        ]}
                      >
                        {b.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Group Selector Sub-row if in GROUP mode */}
          {audienceMode === 'GROUP' && (
            <View style={styles.groupChipsContainer}>
              {isLoadingGroups ? (
                <ActivityIndicator size="small" color={colors.primary.default} style={{ marginVertical: 8 }} />
              ) : groups.length === 0 ? (
                <Pressable
                  onPress={() => router.push(AppRoutes.BROADCAST_GROUP as any)}
                  style={[styles.addGroupLink, { borderColor: colors.primary.default }]}
                >
                  <Ionicons name="add" size={15} color={colors.primary.default} style={{ marginRight: 4 }} />
                  <Text style={[styles.addGroupLinkText, { color: colors.primary.default, fontFamily: typography.fontFamily.semiBold }]}>
                    Create Broadcast Group
                  </Text>
                </Pressable>
              ) : (
                <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {groups.map((grp) => {
                    const gId = grp.id || (grp as any)._id;
                    const isSelected = selectedGroupId === gId;
                    return (
                      <View key={gId} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Pressable
                          onPress={() => setSelectedGroupId(gId)}
                          style={[
                            styles.groupChip,
                            {
                              backgroundColor: isSelected ? colors.primary.subtle : colors.background.card,
                              borderColor: isSelected ? colors.primary.default : colors.border.default,
                              borderRadius: radius.full,
                            },
                          ]}
                        >
                          <Ionicons
                            name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                            size={14}
                            color={isSelected ? colors.primary.default : colors.text.muted}
                            style={{ marginRight: 6 }}
                          />
                          <Text
                            style={[
                              styles.groupChipText,
                              {
                                color: isSelected ? colors.primary.default : colors.text.primary,
                                fontFamily: isSelected ? typography.fontFamily.bold : typography.fontFamily.medium,
                              },
                            ]}
                          >
                            {grp.name} ({grp.memberIds?.length || 0})
                          </Text>
                        </Pressable>

                        {isSelected && (
                          <Pressable
                            onPress={() =>
                              router.push({
                                pathname: AppRoutes.BROADCAST_GROUP as any,
                                params: { groupId: gId },
                              })
                            }
                            hitSlop={8}
                            style={[
                              styles.groupChip,
                              {
                                backgroundColor: colors.background.card,
                                borderColor: colors.border.default,
                                borderRadius: radius.full,
                                paddingHorizontal: 10,
                              },
                            ]}
                            accessibilityLabel="Edit selected group"
                          >
                            <Ionicons name="create-outline" size={14} color={colors.text.secondary} />
                          </Pressable>
                        )}
                      </View>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          )}

          {/* Individual Selector Trigger Button if in INDIVIDUAL mode */}
          {audienceMode === 'INDIVIDUAL' && (
            <Pressable
              onPress={() => setShowCustomerPicker(true)}
              style={[
                styles.peopleTriggerBtn,
                {
                  backgroundColor: colors.background.card,
                  borderColor: colors.border.default,
                  borderRadius: radius.md,
                },
              ]}
            >
              <Ionicons name="people" size={16} color={colors.primary.default} style={{ marginRight: 8 }} />
              <Text style={[styles.peopleTriggerText, { color: colors.text.primary, fontFamily: typography.fontFamily.medium, flex: 1 }]}>
                {selectedCustomerIds.size === 0
                  ? 'Tap to select recipients...'
                  : `${selectedCustomerIds.size} recipient(s) selected`}
              </Text>
              <Text style={[styles.editPillText, { color: colors.primary.default, fontFamily: typography.fontFamily.semiBold }]}>
                {selectedCustomerIds.size === 0 ? 'Choose' : 'Edit'}
              </Text>
            </Pressable>
          )}

          {/* Delivery Timing & Scheduling */}
          <View style={styles.recipientSection}>
            <Text style={[styles.fieldLabel, { color: colors.text.secondary, fontFamily: typography.fontFamily.semiBold }]}>
              Delivery Timing:
            </Text>
            <View style={styles.pillsRow}>
              <Pressable
                onPress={() => setTimingMode('NOW')}
                style={[
                  styles.pillBtn,
                  {
                    backgroundColor: timingMode === 'NOW' ? colors.primary.default : colors.background.muted,
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pillBtnText,
                    {
                      color: timingMode === 'NOW' ? colors.text.inverse : colors.text.secondary,
                      fontFamily: timingMode === 'NOW' ? typography.fontFamily.bold : typography.fontFamily.medium,
                    },
                  ]}
                >
                  ⚡ Send Now
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setTimingMode('SCHEDULE')}
                style={[
                  styles.pillBtn,
                  {
                    backgroundColor: timingMode === 'SCHEDULE' ? colors.primary.default : colors.background.muted,
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pillBtnText,
                    {
                      color: timingMode === 'SCHEDULE' ? colors.text.inverse : colors.text.secondary,
                      fontFamily: timingMode === 'SCHEDULE' ? typography.fontFamily.bold : typography.fontFamily.medium,
                    },
                  ]}
                >
                  🕒 Schedule
                </Text>
              </Pressable>
            </View>

            {/* Schedule Presets */}
            {timingMode === 'SCHEDULE' && (
              <View style={styles.schedulePresetsWrap}>
                <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {[
                    { mins: 15, label: '+15 mins' },
                    { mins: 60, label: '+1 hour' },
                    { mins: 360, label: '+6 hours' },
                    { mins: 1440, label: 'Tomorrow' },
                    { mins: 2880, label: 'In 2 days' },
                  ].map((preset) => {
                    const isSelected = scheduledDelayMins === preset.mins;
                    return (
                      <Pressable
                        key={preset.mins}
                        onPress={() => setScheduledDelayMins(preset.mins)}
                        style={[
                          styles.presetChip,
                          {
                            backgroundColor: isSelected ? colors.primary.subtle : colors.background.card,
                            borderColor: isSelected ? colors.primary.default : colors.border.default,
                            borderRadius: radius.full,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            {
                              color: isSelected ? colors.primary.default : colors.text.secondary,
                              fontFamily: isSelected ? typography.fontFamily.bold : typography.fontFamily.medium,
                            },
                          ]}
                        >
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={[styles.schedulePreviewBox, { backgroundColor: colors.background.muted, borderRadius: radius.md }]}>
                  <Ionicons name="time-outline" size={14} color={colors.primary.default} style={{ marginRight: 6 }} />
                  <Text style={[styles.schedulePreviewText, { color: colors.text.secondary, fontFamily: typography.fontFamily.medium }]}>
                    Will send on: {scheduledDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, {scheduledDate.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                  </Text>
                </View>
              </View>
            )}
          </View>

          {/* 2. Message Form Fields */}
          <View style={[styles.composeCard, { backgroundColor: colors.background.card, borderColor: colors.border.default, borderRadius: radius.lg }]}>
            {/* Title / Subject Input */}
            <TextInput
              style={[
                styles.titleBox,
                {
                  color: colors.text.primary,
                  borderBottomColor: colors.border.default,
                  fontFamily: typography.fontFamily.semiBold,
                },
              ]}
              placeholder="Title / Subject"
              placeholderTextColor={colors.text.muted}
              value={title}
              onChangeText={setTitle}
              maxLength={150}
            />

            {/* Expansive Message Area */}
            <TextInput
              style={[
                styles.contentBox,
                {
                  color: colors.text.primary,
                  fontFamily: typography.fontFamily.regular,
                },
              ]}
              placeholder="Type your message here..."
              placeholderTextColor={colors.text.muted}
              value={content}
              onChangeText={setContent}
              multiline
              textAlignVertical="top"
              maxLength={4000}
            />

            {/* Character counter */}
            <View style={styles.charCounterRow}>
              <Text style={[styles.charCounterText, { color: colors.text.muted }]}>
                {content.length} / 4000
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Recipient Picker Modal (Keeps compose clean and eliminates overflow) */}
      <Modal
        visible={showCustomerPicker}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setShowCustomerPicker(false)}
      >
        <SafeAreaView edges={['top', 'bottom']} style={[styles.modalContainer, { backgroundColor: colors.background.primary }]}>
          {/* Modal Header */}
          <View style={[styles.modalHeader, { borderBottomColor: colors.border.default }]}>
            <Pressable onPress={() => setShowCustomerPicker(false)} hitSlop={10} style={styles.modalCloseBtn}>
              <Ionicons name="close" size={22} color={colors.text.primary} />
            </Pressable>

            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.modalTitle, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
                Select Recipients
              </Text>
              <Text style={[styles.modalSubtitle, { color: colors.text.muted }]}>
                {selectedCustomerIds.size} customer(s) selected{totalCustomersCount > 0 ? ` • ${totalCustomersCount} in directory` : ''}
              </Text>
            </View>

            <Pressable
              onPress={() => setShowCustomerPicker(false)}
              style={[styles.modalDoneBtn, { backgroundColor: colors.primary.default, borderRadius: radius.full }]}
            >
              <Text style={[styles.modalDoneBtnText, { fontFamily: typography.fontFamily.bold }]}>
                Done
              </Text>
            </Pressable>
          </View>

          {/* Search & Select All Bar */}
          <View style={styles.modalControlsRow}>
            <View
              style={[
                styles.modalSearchBox,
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
                  styles.modalSearchInput,
                  { color: colors.text.primary, fontFamily: typography.fontFamily.regular },
                ]}
                placeholder="Search by name or customer ID..."
                placeholderTextColor={colors.text.muted}
                value={customerSearch}
                onChangeText={setCustomerSearch}
              />
              {Boolean(customerSearch) && (
                <Pressable onPress={() => setCustomerSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={colors.text.muted} />
                </Pressable>
              )}
            </View>

            <Pressable
              onPress={handleToggleSelectAll}
              style={[
                styles.modalSelectAllBtn,
                {
                  backgroundColor: isAllFilteredSelected ? colors.primary.subtle : 'transparent',
                  borderColor: isAllFilteredSelected ? colors.primary.default : colors.border.default,
                  borderRadius: radius.full,
                },
              ]}
            >
              <Ionicons
                name={isAllFilteredSelected ? 'checkbox' : 'square-outline'}
                size={16}
                color={isAllFilteredSelected ? colors.primary.default : colors.text.secondary}
                style={{ marginRight: 4 }}
              />
              <Text
                style={[
                  styles.modalSelectAllText,
                  {
                    color: isAllFilteredSelected ? colors.primary.default : colors.text.secondary,
                    fontFamily: typography.fontFamily.semiBold,
                  },
                ]}
              >
                All
              </Text>
            </Pressable>
          </View>

          {/* Customer FlatList */}
          {isLoadingCustomers ? (
            <View style={styles.modalLoadingWrap}>
              <ActivityIndicator size="small" color={colors.primary.default} />
            </View>
          ) : filteredCustomers.length === 0 ? (
            <View style={styles.modalEmptyWrap}>
              <Ionicons name="people-outline" size={40} color={colors.text.muted} />
              <Text style={{ marginTop: 8, color: colors.text.muted }}>
                {customerSearch ? `No customers match "${customerSearch}"` : 'No customers available'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredCustomers}
              keyExtractor={(item) => getMemberId(item)}
              keyboardShouldPersistTaps="always"
              onEndReached={handleEndReached}
              onEndReachedThreshold={0.4}
              ListFooterComponent={
                isLoadingMoreCustomers ? (
                  <View style={{ paddingVertical: 14, alignItems: 'center' }}>
                    <ActivityIndicator size="small" color={colors.primary.default} />
                  </View>
                ) : undefined
              }
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }}
              renderItem={({ item }) => {
                const cId = getMemberId(item);
                const isSelected = selectedCustomerIds.has(cId);
                return (
                  <Pressable
                    onPress={() => handleToggleCustomer(cId)}
                    style={({ pressed }) => [
                      styles.customerModalRow,
                      {
                        backgroundColor: isSelected
                          ? colors.primary.subtle
                          : colors.background.card,
                        borderColor: isSelected ? colors.primary.default : colors.border.default,
                        opacity: pressed ? 0.8 : 1,
                        borderRadius: radius.md,
                      },
                    ]}
                  >
                    <Ionicons
                      name={isSelected ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={isSelected ? colors.primary.default : colors.text.muted}
                      style={{ marginRight: 10 }}
                    />
                    <Avatar
                      avatarKey={item.avatarKey}
                      name={item.displayName || item.username}
                      size={34}
                      borderRadius={10}
                    />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.customerRowTitle,
                          {
                            color: colors.text.primary,
                            fontFamily: isSelected ? typography.fontFamily.bold : typography.fontFamily.regular,
                          },
                        ]}
                      >
                        {item.displayName || item.username}
                      </Text>
                      <Text style={[styles.customerRowSub, { color: colors.text.muted }]}>
                        @{item.username}
                        {(item as any).customerId ? ` • ${(item as any).customerId}` : ''}
                      </Text>
                    </View>
                  </Pressable>
                );
              }}
            />
          )}
        </SafeAreaView>
      </Modal>
    </View>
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
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    letterSpacing: -0.3,
  },
  iconLinkBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  headerSendText: {
    color: themeColors.white,
    fontSize: 13,
  },
  contentWrap: {
    padding: 16,
    gap: 14,
  },
  recipientSection: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 8,
  },
  fieldLabel: {
    fontSize: 14,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pillBtnText: {
    fontSize: 12,
  },
  groupChipsContainer: {
    marginTop: 2,
  },
  groupChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
  },
  groupChipText: {
    fontSize: 12,
  },
  addGroupLink: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  addGroupLinkText: {
    fontSize: 12,
  },
  peopleTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
  peopleTriggerText: {
    fontSize: 13,
  },
  editPillText: {
    fontSize: 12,
  },
  channelHintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    width: '100%',
    marginTop: 4,
  },
  channelHintText: {
    fontSize: 12,
    flex: 1,
    lineHeight: 17,
  },
  promoInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    width: '100%',
    marginTop: 4,
  },
  promoInputText: {
    flex: 1,
    fontSize: 13,
    padding: 0,
    letterSpacing: 1,
  },
  schedulePresetsWrap: {
    width: '100%',
    marginTop: 4,
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 12,
  },
  schedulePreviewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  schedulePreviewText: {
    fontSize: 12,
  },
  composeCard: {
    borderWidth: 1,
    padding: 14,
    marginTop: 4,
  },
  titleBox: {
    fontSize: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  contentBox: {
    fontSize: 15,
    minHeight: 180,
    lineHeight: 22,
    paddingVertical: 6,
  },
  charCounterRow: {
    alignItems: 'flex-end',
    marginTop: 6,
  },
  charCounterText: {
    fontSize: 11,
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalTitle: {
    fontSize: 17,
  },
  modalSubtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  modalDoneBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  modalDoneBtnText: {
    color: themeColors.white,
    fontSize: 13,
  },
  modalControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  modalSearchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 38,
    borderWidth: 1,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 13,
    padding: 0,
  },
  modalSelectAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 38,
    borderWidth: 1,
  },
  modalSelectAllText: {
    fontSize: 12,
  },
  modalLoadingWrap: {
    padding: 40,
    alignItems: 'center',
  },
  modalEmptyWrap: {
    padding: 40,
    alignItems: 'center',
  },
  customerModalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  customerRowTitle: {
    fontSize: 13,
  },
  customerRowSub: {
    fontSize: 11,
    marginTop: 1,
  },
});
