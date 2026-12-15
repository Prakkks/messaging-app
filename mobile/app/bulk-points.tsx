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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme, colors as themeColors } from '../src/theme/index';
import { AppRoutes } from '../src/constants/routes';
import { Avatar } from '../src/components/common/Avatar';
import { useToast } from '../src/components/common/Toast';
import { fetchBroadcastGroupsApi, type BroadcastGroupItem } from '../src/api/broadcast.api';
import { fetchDirectoryUsersApi } from '../src/api/user.api';
import {
  bulkAdjustCustomerPointsApi,
  type BulkAdjustPointsResult,
} from '../src/api/customer.api';
import {
  CUSTOMER_POINT_BRACKETS,
  type CustomerPointBracketKey,
} from '../src/constants/points';
import type { CustomerItem, AdminItem } from '../src/types/index';

type PointsAction = 'ADD' | 'SUBTRACT';
type AudienceMode = 'ALL' | 'TIER' | 'GROUP' | 'INDIVIDUAL';
type NegativePolicy = 'SKIP' | 'CLAMP_TO_ZERO';
type DirectoryMember = CustomerItem | AdminItem;

const POINT_PRESETS = [5, 10, 25, 50, 100] as const;

const getMemberId = (u: DirectoryMember | any): string =>
  String(u?.id || u?._id || '');

export default function BulkPointsScreen() {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const isDark = mode === 'dark';

  // Step 1: Action
  const [action, setAction] = useState<PointsAction>('ADD');

  // Step 2: Points & Reason
  const [pointsText, setPointsText] = useState('10');
  const [reason, setReason] = useState('');

  // Step 3: Target Audience
  const [audienceMode, setAudienceMode] = useState<AudienceMode>('GROUP');
  const [selectedTier, setSelectedTier] = useState<CustomerPointBracketKey | 'CUSTOM'>('GT_50');
  const [rangeMinText, setRangeMinText] = useState('');
  const [rangeMaxText, setRangeMaxText] = useState('');

  // Groups state
  const [groups, setGroups] = useState<BroadcastGroupItem[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [isLoadingGroups, setIsLoadingGroups] = useState(false);

  // Individual picker state & lower/upper point filters
  const PAGE_LIMIT = 25;
  const [customers, setCustomers] = useState<DirectoryMember[]>([]);
  const [customerPage, setCustomerPage] = useState(1);
  const [totalCustomersCount, setTotalCustomersCount] = useState(0);
  const [allCustomersTotal, setAllCustomersTotal] = useState(0);
  const [customerHasMore, setCustomerHasMore] = useState(false);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [isLoadingMoreCustomers, setIsLoadingMoreCustomers] = useState(false);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<Set<string>>(new Set());
  const [customerSearch, setCustomerSearch] = useState('');
  const [pickerMinText, setPickerMinText] = useState('');
  const [pickerMaxText, setPickerMaxText] = useState('');
  const [showCustomerPicker, setShowCustomerPicker] = useState(false);

  // Step 4: Low-balance handling when removing points
  const [negativePolicy, setNegativePolicy] = useState<NegativePolicy>('SKIP');

  // Submission & Result Modal
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resultSummary, setResultSummary] = useState<BulkAdjustPointsResult | null>(null);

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

  const parsedPickerMin = useMemo(() => {
    const clean = pickerMinText.replace(/[^0-9]/g, '');
    return clean.length > 0 ? parseInt(clean, 10) : undefined;
  }, [pickerMinText]);

  const parsedPickerMax = useMemo(() => {
    const clean = pickerMaxText.replace(/[^0-9]/g, '');
    return clean.length > 0 ? parseInt(clean, 10) : undefined;
  }, [pickerMaxText]);

  const isPickerRangeInvalid =
    parsedPickerMin !== undefined &&
    parsedPickerMax !== undefined &&
    parsedPickerMin > parsedPickerMax;

  const parsedRangeMin = useMemo(() => {
    const clean = rangeMinText.replace(/[^0-9]/g, '');
    return clean.length > 0 ? parseInt(clean, 10) : undefined;
  }, [rangeMinText]);

  const parsedRangeMax = useMemo(() => {
    const clean = rangeMaxText.replace(/[^0-9]/g, '');
    return clean.length > 0 ? parseInt(clean, 10) : undefined;
  }, [rangeMaxText]);

  const isCustomRangeInvalid =
    selectedTier === 'CUSTOM' &&
    ((parsedRangeMin === undefined && parsedRangeMax === undefined) ||
      (parsedRangeMin !== undefined &&
        parsedRangeMax !== undefined &&
        parsedRangeMin > parsedRangeMax));

  const loadCustomers = useCallback(async (pageNum = 1) => {
    if (isPickerRangeInvalid) {
      if (pageNum === 1) {
        setCustomers([]);
        setTotalCustomersCount(0);
        setCustomerHasMore(false);
      }
      return;
    }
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
        minPoints: parsedPickerMin,
        maxPoints: parsedPickerMax,
      });
      const nextList = res.users || [];
      setTotalCustomersCount(res.total || 0);
      if (!customerSearch.trim() && parsedPickerMin === undefined && parsedPickerMax === undefined) {
        setAllCustomersTotal(res.counts?.customers ?? res.total ?? 0);
      }
      setCustomerHasMore(pageNum < (res.totalPages || 1));
      setCustomerPage(pageNum);

      setCustomers((prev) => {
        if (pageNum === 1) return nextList;
        const seen = new Set(prev.map((c) => getMemberId(c)));
        return [...prev, ...nextList.filter((c) => !seen.has(getMemberId(c)))];
      });
    } catch {
      if (pageNum === 1) setCustomers([]);
    } finally {
      setIsLoadingCustomers(false);
      setIsLoadingMoreCustomers(false);
    }
  }, [customerSearch, parsedPickerMin, parsedPickerMax, isPickerRangeInvalid]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCustomers(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [loadCustomers]);

  useFocusEffect(
    useCallback(() => {
      loadGroups();
    }, [loadGroups]),
  );

  const parsedPoints = useMemo(() => {
    const clean = pointsText.replace(/[^0-9]/g, '');
    const n = parseInt(clean, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [pointsText]);

  const toggleCustomerId = (id: string) => {
    setSelectedCustomerIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedGroup = useMemo(
    () => groups.find((g) => (g.id || (g as any)._id) === selectedGroupId),
    [groups, selectedGroupId],
  );

  const selectedBracketMeta = useMemo(
    () => CUSTOMER_POINT_BRACKETS.find((b) => b.key === selectedTier),
    [selectedTier],
  );

  const targetSummaryLabel = useMemo(() => {
    if (audienceMode === 'ALL') {
      return allCustomersTotal > 0
        ? `All Customers (${allCustomersTotal})`
        : 'All Active Customers';
    }
    if (audienceMode === 'TIER') {
      if (selectedTier === 'CUSTOM') {
        const minL = parsedRangeMin !== undefined ? `${parsedRangeMin}` : '0';
        const maxL = parsedRangeMax !== undefined ? `${parsedRangeMax}` : '∞';
        return `Custom Range (${minL}–${maxL} pts)`;
      }
      return `Bracket: ${selectedBracketMeta?.label || selectedTier}`;
    }
    if (audienceMode === 'GROUP') {
      if (!selectedGroup) return 'No group selected';
      const count = selectedGroup.isAllCustomers
        ? 'All'
        : `${selectedGroup.memberIds?.length || 0} members`;
      return `Group "${selectedGroup.name}" (${count})`;
    }
    return `${selectedCustomerIds.size} selected customer${selectedCustomerIds.size === 1 ? '' : 's'}`;
  }, [
    audienceMode,
    allCustomersTotal,
    selectedBracketMeta,
    selectedTier,
    parsedRangeMin,
    parsedRangeMax,
    selectedGroup,
    selectedCustomerIds.size,
  ]);

  const canSubmit = useMemo(() => {
    if (isSubmitting || parsedPoints <= 0) return false;
    if (audienceMode === 'GROUP' && !selectedGroupId) return false;
    if (audienceMode === 'TIER' && isCustomRangeInvalid) return false;
    if (audienceMode === 'INDIVIDUAL' && selectedCustomerIds.size === 0) return false;
    return true;
  }, [
    isSubmitting,
    parsedPoints,
    audienceMode,
    selectedGroupId,
    isCustomRangeInvalid,
    selectedCustomerIds.size,
  ]);

  const executeBulkPoints = async () => {
    setIsSubmitting(true);
    try {
      const result = await bulkAdjustCustomerPointsApi({
        action,
        points: parsedPoints,
        reason: reason.trim() || undefined,
        negativePolicy,
        isAllCustomers: audienceMode === 'ALL' ? true : undefined,
        targetTier:
          audienceMode === 'TIER' && selectedTier !== 'CUSTOM' ? selectedTier : undefined,
        minPoints:
          audienceMode === 'TIER' && selectedTier === 'CUSTOM' ? parsedRangeMin : undefined,
        maxPoints:
          audienceMode === 'TIER' && selectedTier === 'CUSTOM' ? parsedRangeMax : undefined,
        groupId: audienceMode === 'GROUP' ? selectedGroupId : undefined,
        recipientIds:
          audienceMode === 'INDIVIDUAL' ? Array.from(selectedCustomerIds) : undefined,
      });
      setResultSummary(result);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to update points';
      toast.show({ message: msg, type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmSubmit = () => {
    if (!canSubmit) return;

    const verb = action === 'ADD' ? 'Add' : 'Remove';
    const extraNote =
      action === 'SUBTRACT'
        ? negativePolicy === 'SKIP'
          ? '\n\nCustomers with fewer than ' + parsedPoints + ' pts will be skipped.'
          : '\n\nCustomers with fewer than ' + parsedPoints + ' pts will drop to 0 pts (never negative).'
        : '';

    Alert.alert(
      `${verb} ${parsedPoints} Points?`,
      `${verb} ${parsedPoints} pts for ${targetSummaryLabel}.${extraNote}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `${verb} Points`,
          style: action === 'SUBTRACT' ? 'destructive' : 'default',
          onPress: executeBulkPoints,
        },
      ],
    );
  };

  const isAdd = action === 'ADD';
  const accentColor = isAdd ? colors.status.online : colors.status.error;
  const accentSoftBg = isAdd
    ? isDark
      ? 'rgba(16, 185, 129, 0.14)'
      : 'rgba(16, 185, 129, 0.08)'
    : isDark
    ? 'rgba(239, 68, 68, 0.14)'
    : 'rgba(239, 68, 68, 0.08)';

  return (
    <View style={[styles.container, { backgroundColor: colors.background.primary }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Pinned Safe Top Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 16 : 8) + 8,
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
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}>
            Bulk Points
          </Text>
          <Text style={[styles.headerSub, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
            Adjust points across multiple customers safely
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 96 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* STEP 1: ACTION SWITCHER */}
          <Text style={[styles.sectionLabel, { color: colors.text.muted, fontFamily: typography.fontFamily.bold }]}>
            1. CHOOSE ACTION
          </Text>
          <View style={[styles.actionRow, { backgroundColor: colors.background.card, borderColor: colors.border.default }]}>
            <Pressable
              onPress={() => setAction('ADD')}
              style={[
                styles.actionPill,
                isAdd && {
                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.20)' : '#ECFDF5',
                  borderColor: colors.status.online,
                  borderWidth: 1.5,
                },
              ]}
            >
              <Ionicons
                name="add-circle"
                size={18}
                color={isAdd ? colors.status.online : colors.text.muted}
              />
              <Text
                style={[
                  styles.actionPillText,
                  {
                    color: isAdd ? colors.status.online : colors.text.secondary,
                    fontFamily: isAdd ? typography.fontFamily.bold : typography.fontFamily.medium,
                  },
                ]}
              >
                Add Points (+)
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setAction('SUBTRACT')}
              style={[
                styles.actionPill,
                !isAdd && {
                  backgroundColor: isDark ? 'rgba(239, 68, 68, 0.20)' : '#FEF2F2',
                  borderColor: colors.status.error,
                  borderWidth: 1.5,
                },
              ]}
            >
              <Ionicons
                name="remove-circle"
                size={18}
                color={!isAdd ? colors.status.error : colors.text.muted}
              />
              <Text
                style={[
                  styles.actionPillText,
                  {
                    color: !isAdd ? colors.status.error : colors.text.secondary,
                    fontFamily: !isAdd ? typography.fontFamily.bold : typography.fontFamily.medium,
                  },
                ]}
              >
                Remove Points (-)
              </Text>
            </Pressable>
          </View>

          {/* STEP 2: AMOUNT & REASON */}
          <Text style={[styles.sectionLabel, { color: colors.text.muted, fontFamily: typography.fontFamily.bold, marginTop: 18 }]}>
            2. POINTS AMOUNT & REASON
          </Text>
          <View style={[styles.card, { backgroundColor: colors.background.card, borderColor: colors.border.default }]}>
            <View
              style={[
                styles.pointsInputBox,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : colors.background.secondary,
                  borderColor: accentColor + '55',
                },
              ]}
            >
              <Text style={[styles.signPrefix, { color: accentColor, fontFamily: typography.fontFamily.bold }]}>
                {isAdd ? '+' : '-'}
              </Text>
              <TextInput
                value={pointsText}
                onChangeText={(txt) => setPointsText(txt.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.text.muted}
                maxLength={6}
                style={[
                  styles.pointsInput,
                  { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
                ]}
              />
              <View style={[styles.unitBadge, { backgroundColor: accentSoftBg }]}>
                <Text style={{ fontSize: 12, fontFamily: typography.fontFamily.bold, color: accentColor }}>
                  POINTS
                </Text>
              </View>
            </View>

            {/* Quick Presets */}
            <View style={styles.presetsRow}>
              {POINT_PRESETS.map((preset) => {
                const isSelected = parsedPoints === preset;
                return (
                  <Pressable
                    key={preset}
                    onPress={() => setPointsText(String(preset))}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: isSelected ? accentSoftBg : colors.background.muted,
                        borderColor: isSelected ? accentColor : colors.border.default,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontFamily: isSelected ? typography.fontFamily.bold : typography.fontFamily.medium,
                        color: isSelected ? accentColor : colors.text.secondary,
                      }}
                    >
                      {isAdd ? `+${preset}` : `-${preset}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Reason input */}
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder={
                isAdd
                  ? 'Reason (optional, e.g. Monthly bonus)'
                  : 'Reason (optional, e.g. Points expiry cleanup)'
              }
              placeholderTextColor={colors.text.muted}
              maxLength={200}
              style={[
                styles.reasonInput,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : colors.background.secondary,
                  borderColor: colors.border.default,
                  color: colors.text.primary,
                  fontFamily: typography.fontFamily.regular,
                },
              ]}
            />
          </View>

          {/* STEP 3: TARGET AUDIENCE */}
          <Text style={[styles.sectionLabel, { color: colors.text.muted, fontFamily: typography.fontFamily.bold, marginTop: 18 }]}>
            3. TARGET CUSTOMERS
          </Text>
          <View style={styles.audienceTabsGrid}>
            {(
              [
                { key: 'GROUP', label: 'Saved Group', icon: 'albums-outline' },
                { key: 'TIER', label: 'Point Bracket', icon: 'stats-chart-outline' },
                { key: 'INDIVIDUAL', label: 'Pick People', icon: 'person-add-outline' },
                { key: 'ALL', label: 'All Customers', icon: 'people-outline' },
              ] as const
            ).map((opt) => {
              const active = audienceMode === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setAudienceMode(opt.key)}
                  style={[
                    styles.audienceTab,
                    {
                      backgroundColor: active
                        ? isDark
                          ? 'rgba(59, 130, 246, 0.18)'
                          : 'rgba(59, 130, 246, 0.10)'
                        : colors.background.card,
                      borderColor: active ? colors.primary.default : colors.border.default,
                    },
                  ]}
                >
                  <Ionicons
                    name={opt.icon}
                    size={16}
                    color={active ? colors.primary.default : colors.text.muted}
                  />
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontFamily: active ? typography.fontFamily.bold : typography.fontFamily.medium,
                      color: active ? colors.primary.default : colors.text.primary,
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Active Audience Sub-Panel */}
          <View style={[styles.card, { backgroundColor: colors.background.card, borderColor: colors.border.default, marginTop: 10 }]}>
            {audienceMode === 'ALL' && (
              <View style={styles.inlineInfoRow}>
                <Ionicons name="people-circle" size={24} color={colors.primary.default} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 14, fontFamily: typography.fontFamily.semiBold, color: colors.text.primary }}>
                    All Active Customers
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.text.muted, marginTop: 2 }}>
                    {allCustomersTotal > 0
                      ? `Applies across all ${allCustomersTotal} active customers in directory.`
                      : 'Applies to every active customer account.'}
                  </Text>
                </View>
              </View>
            )}

            {audienceMode === 'TIER' && (
              <View>
                <Text style={{ fontSize: 12.5, color: colors.text.muted, marginBottom: 10, fontFamily: typography.fontFamily.medium }}>
                  Pick a quick bracket or enter a custom Min / Max range:
                </Text>
                <View style={styles.bracketsGrid}>
                  {CUSTOMER_POINT_BRACKETS.map((bracket) => {
                    const active = selectedTier === bracket.key;
                    const themePalette = isDark ? bracket.dark : bracket.light;
                    return (
                      <Pressable
                        key={bracket.key}
                        onPress={() => setSelectedTier(bracket.key)}
                        style={[
                          styles.bracketChip,
                          {
                            backgroundColor: active ? themePalette.bgColor : colors.background.muted,
                            borderColor: active ? themePalette.color : colors.border.default,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 13,
                            fontFamily: active ? typography.fontFamily.bold : typography.fontFamily.medium,
                            color: active ? themePalette.color : colors.text.primary,
                          }}
                        >
                          {bracket.label}
                        </Text>
                      </Pressable>
                    );
                  })}

                  <Pressable
                    onPress={() => setSelectedTier('CUSTOM')}
                    style={[
                      styles.bracketChip,
                      {
                        backgroundColor:
                          selectedTier === 'CUSTOM'
                            ? isDark
                              ? 'rgba(59, 130, 246, 0.2)'
                              : 'rgba(59, 130, 246, 0.1)'
                            : colors.background.muted,
                        borderColor:
                          selectedTier === 'CUSTOM' ? colors.primary.default : colors.border.default,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontFamily:
                          selectedTier === 'CUSTOM'
                            ? typography.fontFamily.bold
                            : typography.fontFamily.medium,
                        color:
                          selectedTier === 'CUSTOM' ? colors.primary.default : colors.text.primary,
                      }}
                    >
                      Custom Min–Max
                    </Text>
                  </Pressable>
                </View>

                {/* Custom Lower & Upper Points Range Inputs */}
                <View style={styles.rangeFilterRow}>
                  <View
                    style={[
                      styles.rangeInputWrap,
                      {
                        backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : colors.background.secondary,
                        borderColor:
                          selectedTier === 'CUSTOM' ? colors.primary.default : colors.border.default,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, color: colors.text.muted, fontFamily: typography.fontFamily.medium }}>
                      From
                    </Text>
                    <TextInput
                      value={rangeMinText}
                      onChangeText={(txt) => {
                        setRangeMinText(txt.replace(/[^0-9]/g, ''));
                        setSelectedTier('CUSTOM');
                      }}
                      placeholder="0"
                      placeholderTextColor={colors.text.muted}
                      keyboardType="number-pad"
                      maxLength={6}
                      style={[styles.rangeInput, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}
                    />
                  </View>

                  <Text style={{ fontSize: 12, color: colors.text.muted, fontFamily: typography.fontFamily.medium }}>
                    to
                  </Text>

                  <View
                    style={[
                      styles.rangeInputWrap,
                      {
                        backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : colors.background.secondary,
                        borderColor:
                          selectedTier === 'CUSTOM' ? colors.primary.default : colors.border.default,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, color: colors.text.muted, fontFamily: typography.fontFamily.medium }}>
                      To
                    </Text>
                    <TextInput
                      value={rangeMaxText}
                      onChangeText={(txt) => {
                        setRangeMaxText(txt.replace(/[^0-9]/g, ''));
                        setSelectedTier('CUSTOM');
                      }}
                      placeholder="Any"
                      placeholderTextColor={colors.text.muted}
                      keyboardType="number-pad"
                      maxLength={6}
                      style={[styles.rangeInput, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}
                    />
                  </View>
                </View>

                {isCustomRangeInvalid && (
                  <Text style={{ fontSize: 11.5, color: colors.status.error, marginTop: 6 }}>
                    {parsedRangeMin === undefined && parsedRangeMax === undefined
                      ? 'Enter a lower (From) or upper (To) points number.'
                      : 'Lower points limit cannot be greater than upper limit.'}
                  </Text>
                )}
              </View>
            )}

            {audienceMode === 'GROUP' && (
              <View>
                {isLoadingGroups ? (
                  <ActivityIndicator size="small" color={colors.primary.default} style={{ paddingVertical: 14 }} />
                ) : groups.length === 0 ? (
                  <View style={{ alignItems: 'center', paddingVertical: 12, gap: 8 }}>
                    <Text style={{ fontSize: 13, color: colors.text.muted, textAlign: 'center' }}>
                      No saved groups yet. Create a group first or choose another target above.
                    </Text>
                    <Pressable
                      onPress={() => router.push(AppRoutes.BROADCAST_GROUP as any)}
                      style={[styles.smallActionBtn, { backgroundColor: colors.primary.default }]}
                    >
                      <Text style={{ fontSize: 12.5, fontFamily: typography.fontFamily.semiBold, color: colors.text.inverse }}>
                        Create Group
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    {groups.map((grp) => {
                      const gid = grp.id || (grp as any)._id;
                      const active = selectedGroupId === gid;
                      const memberCount = grp.isAllCustomers
                        ? 'All'
                        : `${grp.memberIds?.length || 0}`;
                      return (
                        <Pressable
                          key={gid}
                          onPress={() => setSelectedGroupId(gid)}
                          style={[
                            styles.groupRow,
                            {
                              backgroundColor: active
                                ? isDark
                                  ? 'rgba(59, 130, 246, 0.16)'
                                  : 'rgba(59, 130, 246, 0.08)'
                                : isDark
                                ? 'rgba(255,255,255,0.03)'
                                : colors.background.secondary,
                              borderColor: active ? colors.primary.default : colors.border.default,
                            },
                          ]}
                        >
                          <Ionicons
                            name={active ? 'radio-button-on' : 'radio-button-off'}
                            size={18}
                            color={active ? colors.primary.default : colors.text.muted}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13.5, fontFamily: typography.fontFamily.semiBold, color: colors.text.primary }}>
                              {grp.name}
                            </Text>
                            {Boolean(grp.description) && (
                              <Text numberOfLines={1} style={{ fontSize: 11.5, color: colors.text.muted }}>
                                {grp.description}
                              </Text>
                            )}
                          </View>
                          <View style={[styles.countBadge, { backgroundColor: colors.background.muted }]}>
                            <Text style={{ fontSize: 11, fontFamily: typography.fontFamily.bold, color: colors.text.secondary }}>
                              {memberCount}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            )}

            {audienceMode === 'INDIVIDUAL' && (
              <View style={styles.pickerSummaryRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontFamily: typography.fontFamily.semiBold, color: colors.text.primary }}>
                    {selectedCustomerIds.size === 0
                      ? 'No customers selected yet'
                      : `${selectedCustomerIds.size} customer${selectedCustomerIds.size === 1 ? '' : 's'} selected`}
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.text.muted, marginTop: 2 }}>
                    Tap Select to search and check customers
                  </Text>
                </View>
                <Pressable
                  onPress={() => setShowCustomerPicker(true)}
                  style={[styles.smallActionBtn, { backgroundColor: colors.primary.default }]}
                >
                  <Ionicons name="people" size={14} color={colors.text.inverse} />
                  <Text style={{ fontSize: 12.5, fontFamily: typography.fontFamily.semiBold, color: colors.text.inverse }}>
                    Select
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* STEP 4: NEGATIVE BALANCE PROTECTION (ONLY ON SUBTRACT) */}
          {action === 'SUBTRACT' && (
            <>
              <Text style={[styles.sectionLabel, { color: colors.text.muted, fontFamily: typography.fontFamily.bold, marginTop: 18 }]}>
                4. IF A CUSTOMER HAS FEWER POINTS?
              </Text>
              <View style={[styles.card, { backgroundColor: colors.background.card, borderColor: colors.border.default, gap: 10 }]}>
                <Pressable
                  onPress={() => setNegativePolicy('SKIP')}
                  style={[
                    styles.policyOption,
                    {
                      borderColor:
                        negativePolicy === 'SKIP' ? colors.primary.default : colors.border.default,
                      backgroundColor:
                        negativePolicy === 'SKIP'
                          ? isDark
                            ? 'rgba(59, 130, 246, 0.14)'
                            : 'rgba(59, 130, 246, 0.06)'
                          : 'transparent',
                    },
                  ]}
                >
                  <Ionicons
                    name={negativePolicy === 'SKIP' ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={negativePolicy === 'SKIP' ? colors.primary.default : colors.text.muted}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13.5, fontFamily: typography.fontFamily.semiBold, color: colors.text.primary }}>
                      Skip customer (Recommended)
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.text.muted, marginTop: 2 }}>
                      {parsedPoints > 0
                        ? `Anyone with less than ${parsedPoints} pts stays untouched and is listed in the summary.`
                        : 'Customers with insufficient points stay untouched.'}
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => setNegativePolicy('CLAMP_TO_ZERO')}
                  style={[
                    styles.policyOption,
                    {
                      borderColor:
                        negativePolicy === 'CLAMP_TO_ZERO'
                          ? colors.primary.default
                          : colors.border.default,
                      backgroundColor:
                        negativePolicy === 'CLAMP_TO_ZERO'
                          ? isDark
                            ? 'rgba(59, 130, 246, 0.14)'
                            : 'rgba(59, 130, 246, 0.06)'
                          : 'transparent',
                    },
                  ]}
                >
                  <Ionicons
                    name={negativePolicy === 'CLAMP_TO_ZERO' ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={
                      negativePolicy === 'CLAMP_TO_ZERO'
                        ? colors.primary.default
                        : colors.text.muted
                    }
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13.5, fontFamily: typography.fontFamily.semiBold, color: colors.text.primary }}>
                      Drop balance to 0 (Clamp)
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.text.muted, marginTop: 2 }}>
                      Removes remaining points down to 0 pts — balances never go negative.
                    </Text>
                  </View>
                </Pressable>
              </View>
            </>
          )}
        </ScrollView>

        {/* Bottom Confirmation Footer */}
        <View
          style={[
            styles.footerBar,
            {
              backgroundColor: colors.background.card,
              borderTopColor: colors.border.default,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <Text numberOfLines={1} style={{ fontSize: 12, color: colors.text.muted, marginBottom: 8, textAlign: 'center' }}>
            {parsedPoints > 0
              ? `${isAdd ? 'Add' : 'Remove'} ${parsedPoints} pts • ${targetSummaryLabel}`
              : 'Enter a valid points amount above'}
          </Text>

          <Pressable
            onPress={handleConfirmSubmit}
            disabled={!canSubmit}
            style={[
              styles.submitBtn,
              {
                backgroundColor: canSubmit ? accentColor : colors.background.muted,
                opacity: isSubmitting ? 0.7 : 1,
              },
            ]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color={themeColors.white} />
            ) : (
              <>
                <Ionicons
                  name={isAdd ? 'add-circle-outline' : 'remove-circle-outline'}
                  size={19}
                  color={canSubmit ? themeColors.white : colors.text.muted}
                />
                <Text
                  style={{
                    fontSize: 15,
                    fontFamily: typography.fontFamily.bold,
                    color: canSubmit ? themeColors.white : colors.text.muted,
                  }}
                >
                  {parsedPoints > 0
                    ? `${isAdd ? 'Add' : 'Remove'} ${parsedPoints} Points`
                    : `${isAdd ? 'Add' : 'Remove'} Points`}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* Customer Picker Modal (Safe insets + Points Range Filter + No Overflow) */}
      <Modal
        visible={showCustomerPicker}
        animationType="slide"
        transparent={false}
        statusBarTranslucent={false}
        onRequestClose={() => setShowCustomerPicker(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: colors.background.primary,
            paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 12 : 8),
            paddingBottom: Math.max(insets.bottom, 10),
          }}
        >
          {/* Non-overflowing Modal Header */}
          <View style={[styles.modalHeader, { borderBottomColor: colors.border.default }]}>
            <Pressable
              onPress={() => setShowCustomerPicker(false)}
              hitSlop={10}
              style={[styles.modalCloseBtn, { backgroundColor: colors.background.muted }]}
            >
              <Ionicons name="close" size={20} color={colors.text.primary} />
            </Pressable>
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                minWidth: 0,
                textAlign: 'center',
                marginHorizontal: 8,
                fontSize: 16,
                fontFamily: typography.fontFamily.bold,
                color: colors.text.primary,
              }}
            >
              Select Customers ({selectedCustomerIds.size})
            </Text>
            <Pressable
              onPress={() => setShowCustomerPicker(false)}
              style={[styles.smallActionBtn, { backgroundColor: colors.primary.default, flexShrink: 0 }]}
            >
              <Text style={{ fontSize: 13, fontFamily: typography.fontFamily.bold, color: colors.text.inverse }}>
                Done
              </Text>
            </Pressable>
          </View>

          {/* Search + Lower/Upper Points Filter */}
          <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8, gap: 10 }}>
            <View
              style={[
                styles.modalSearchBar,
                {
                  backgroundColor: colors.background.muted,
                  borderColor: colors.border.default,
                },
              ]}
            >
              <Ionicons name="search" size={17} color={colors.text.muted} />
              <TextInput
                value={customerSearch}
                onChangeText={setCustomerSearch}
                placeholder="Search customer name or username..."
                placeholderTextColor={colors.text.muted}
                style={{ flex: 1, minWidth: 0, fontSize: 14, color: colors.text.primary, paddingVertical: 8 }}
              />
              {customerSearch.length > 0 && (
                <Pressable onPress={() => setCustomerSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={colors.text.muted} />
                </Pressable>
              )}
            </View>

            {/* Points Filter (Lower & Upper numeric inputs + quick presets) */}
            <View
              style={[
                styles.pickerFilterCard,
                {
                  backgroundColor: colors.background.card,
                  borderColor: colors.border.default,
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text style={{ fontSize: 11.5, fontFamily: typography.fontFamily.bold, color: colors.text.muted }}>
                  FILTER BY POINTS
                </Text>
                {(pickerMinText.length > 0 || pickerMaxText.length > 0) && (
                  <Pressable
                    onPress={() => {
                      setPickerMinText('');
                      setPickerMaxText('');
                    }}
                    hitSlop={8}
                  >
                    <Text style={{ fontSize: 11.5, fontFamily: typography.fontFamily.semiBold, color: colors.primary.default }}>
                      Reset
                    </Text>
                  </Pressable>
                )}
              </View>

              <View style={[styles.rangeFilterRow, { marginTop: 0 }]}>
                <View
                  style={[
                    styles.rangeInputWrap,
                    {
                      backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : colors.background.secondary,
                      borderColor: isPickerRangeInvalid ? colors.status.error : colors.border.default,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11, color: colors.text.muted, fontFamily: typography.fontFamily.medium }}>
                    Min
                  </Text>
                  <TextInput
                    value={pickerMinText}
                    onChangeText={(txt) => setPickerMinText(txt.replace(/[^0-9]/g, ''))}
                    placeholder="0"
                    placeholderTextColor={colors.text.muted}
                    keyboardType="number-pad"
                    maxLength={6}
                    style={[styles.rangeInput, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}
                  />
                </View>

                <Text style={{ fontSize: 12, color: colors.text.muted, fontFamily: typography.fontFamily.medium }}>
                  to
                </Text>

                <View
                  style={[
                    styles.rangeInputWrap,
                    {
                      backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : colors.background.secondary,
                      borderColor: isPickerRangeInvalid ? colors.status.error : colors.border.default,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11, color: colors.text.muted, fontFamily: typography.fontFamily.medium }}>
                    Max
                  </Text>
                  <TextInput
                    value={pickerMaxText}
                    onChangeText={(txt) => setPickerMaxText(txt.replace(/[^0-9]/g, ''))}
                    placeholder="Any"
                    placeholderTextColor={colors.text.muted}
                    keyboardType="number-pad"
                    maxLength={6}
                    style={[styles.rangeInput, { color: colors.text.primary, fontFamily: typography.fontFamily.bold }]}
                  />
                </View>
              </View>

              {isPickerRangeInvalid && (
                <Text style={{ fontSize: 11, color: colors.status.error, marginTop: 5 }}>
                  Min points cannot be greater than Max points.
                </Text>
              )}

              {/* Quick Filter Presets */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6, marginTop: 8 }}
              >
                {[
                  { label: 'All', min: '', max: '' },
                  { label: '> 50 pts', min: '51', max: '' },
                  { label: '41–50 pts', min: '41', max: '50' },
                  { label: '11–40 pts', min: '11', max: '40' },
                  { label: '0–10 pts', min: '0', max: '10' },
                ].map((preset) => {
                  const isActive = pickerMinText === preset.min && pickerMaxText === preset.max;
                  return (
                    <Pressable
                      key={preset.label}
                      onPress={() => {
                        setPickerMinText(preset.min);
                        setPickerMaxText(preset.max);
                      }}
                      style={[
                        styles.quickFilterChip,
                        {
                          backgroundColor: isActive
                            ? isDark
                              ? 'rgba(59, 130, 246, 0.22)'
                              : 'rgba(59, 130, 246, 0.12)'
                            : colors.background.muted,
                          borderColor: isActive ? colors.primary.default : colors.border.default,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontFamily: isActive ? typography.fontFamily.bold : typography.fontFamily.medium,
                          color: isActive ? colors.primary.default : colors.text.secondary,
                        }}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Quick Bulk Selection Helper Strip */}
            <View style={styles.pickerActionStrip}>
              <Text style={{ fontSize: 12, color: colors.text.muted, flex: 1 }} numberOfLines={1}>
                {totalCustomersCount} matching customer{totalCustomersCount === 1 ? '' : 's'}
              </Text>
              {customers.length > 0 && (
                <Pressable
                  onPress={() => {
                    setSelectedCustomerIds((prev) => {
                      const next = new Set(prev);
                      for (const c of customers) {
                        const cid = getMemberId(c);
                        if (cid) next.add(cid);
                      }
                      return next;
                    });
                  }}
                  hitSlop={6}
                >
                  <Text style={{ fontSize: 12, fontFamily: typography.fontFamily.semiBold, color: colors.primary.default }}>
                    Select Loaded ({customers.length})
                  </Text>
                </Pressable>
              )}
              {selectedCustomerIds.size > 0 && (
                <Pressable onPress={() => setSelectedCustomerIds(new Set())} hitSlop={6}>
                  <Text style={{ fontSize: 12, fontFamily: typography.fontFamily.semiBold, color: colors.status.error }}>
                    Clear
                  </Text>
                </Pressable>
              )}
            </View>
          </View>

          {isLoadingCustomers ? (
            <ActivityIndicator size="large" color={colors.primary.default} style={{ marginTop: 40 }} />
          ) : customers.length === 0 ? (
            <View style={{ alignItems: 'center', paddingTop: 44, paddingHorizontal: 24, gap: 6 }}>
              <Ionicons name="people-outline" size={34} color={colors.text.muted} />
              <Text style={{ fontSize: 14, fontFamily: typography.fontFamily.semiBold, color: colors.text.primary }}>
                No matching customers
              </Text>
              <Text style={{ fontSize: 12, color: colors.text.muted, textAlign: 'center' }}>
                Try clearing the search or adjusting the Min / Max points range.
              </Text>
            </View>
          ) : (
            <FlatList
              data={customers}
              keyExtractor={(item) => getMemberId(item)}
              onEndReached={() => {
                if (customerHasMore && !isLoadingMoreCustomers) {
                  loadCustomers(customerPage + 1);
                }
              }}
              onEndReachedThreshold={0.4}
              contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24 }}
              ListFooterComponent={
                isLoadingMoreCustomers ? (
                  <ActivityIndicator size="small" color={colors.primary.default} style={{ marginVertical: 14 }} />
                ) : undefined
              }
              renderItem={({ item }) => {
                const id = getMemberId(item);
                const checked = selectedCustomerIds.has(id);
                const pts = (item as CustomerItem).customerPoints ?? 0;
                return (
                  <Pressable
                    onPress={() => toggleCustomerId(id)}
                    style={[
                      styles.customerRow,
                      {
                        backgroundColor: checked
                          ? isDark
                            ? 'rgba(59, 130, 246, 0.14)'
                            : 'rgba(59, 130, 246, 0.06)'
                          : colors.background.card,
                        borderColor: checked ? colors.primary.default : colors.border.default,
                      },
                    ]}
                  >
                    <Avatar avatarKey={item.avatarKey} name={item.displayName || item.username} size={38} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        numberOfLines={1}
                        style={{ fontSize: 14, fontFamily: typography.fontFamily.semiBold, color: colors.text.primary }}
                      >
                        {item.displayName}
                      </Text>
                      <Text numberOfLines={1} style={{ fontSize: 12, color: colors.text.muted }}>
                        @{item.username}
                      </Text>
                    </View>
                    <View style={[styles.ptsBadge, { backgroundColor: colors.background.muted, flexShrink: 0 }]}>
                      <Text style={{ fontSize: 11.5, fontFamily: typography.fontFamily.bold, color: colors.text.secondary }}>
                        {pts} pts
                      </Text>
                    </View>
                    <Ionicons
                      name={checked ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={checked ? colors.primary.default : colors.text.muted}
                      style={{ flexShrink: 0 }}
                    />
                  </Pressable>
                );
              }}
            />
          )}
        </View>
      </Modal>

      {/* Result Summary Modal */}
      <Modal
        visible={Boolean(resultSummary)}
        transparent
        animationType="fade"
        onRequestClose={() => setResultSummary(null)}
      >
        <View style={styles.resultBackdrop}>
          <View
            style={[
              styles.resultCard,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
              },
            ]}
          >
            <View
              style={[
                styles.resultIconCircle,
                {
                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.18)' : '#ECFDF5',
                },
              ]}
            >
              <Ionicons name="checkmark-circle" size={34} color={colors.status.online} />
            </View>

            <Text style={{ fontSize: 18, fontFamily: typography.fontFamily.bold, color: colors.text.primary, textAlign: 'center' }}>
              Bulk Points Completed
            </Text>
            <Text style={{ fontSize: 13, color: colors.text.muted, textAlign: 'center', marginTop: 4 }}>
              {resultSummary?.action === 'ADD'
                ? `Added +${resultSummary?.points} pts`
                : `Removed -${resultSummary?.points} pts`}
            </Text>

            <View style={styles.resultStatsRow}>
              <View style={[styles.resultStatBox, { backgroundColor: colors.background.muted }]}>
                <Text style={{ fontSize: 18, fontFamily: typography.fontFamily.bold, color: colors.status.online }}>
                  {resultSummary?.updatedCount ?? 0}
                </Text>
                <Text style={{ fontSize: 11, color: colors.text.muted }}>Updated</Text>
              </View>

              {Boolean(resultSummary && resultSummary.clampedCount > 0) && (
                <View style={[styles.resultStatBox, { backgroundColor: colors.background.muted }]}>
                  <Text style={{ fontSize: 18, fontFamily: typography.fontFamily.bold, color: themeColors.amber[500] }}>
                    {resultSummary?.clampedCount ?? 0}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.text.muted }}>Dropped to 0</Text>
                </View>
              )}

              <View style={[styles.resultStatBox, { backgroundColor: colors.background.muted }]}>
                <Text style={{ fontSize: 18, fontFamily: typography.fontFamily.bold, color: colors.text.secondary }}>
                  {resultSummary?.skippedCount ?? 0}
                </Text>
                <Text style={{ fontSize: 11, color: colors.text.muted }}>Skipped</Text>
              </View>
            </View>

            {Boolean(resultSummary?.skippedCustomers && resultSummary.skippedCustomers.length > 0) && (
              <View style={{ width: '100%', marginTop: 14 }}>
                <Text style={{ fontSize: 12, fontFamily: typography.fontFamily.semiBold, color: colors.text.muted, marginBottom: 6 }}>
                  Skipped (insufficient or 0 balance):
                </Text>
                <ScrollView
                  style={[
                    styles.skippedListScroll,
                    { backgroundColor: colors.background.muted, borderColor: colors.border.default },
                  ]}
                >
                  {resultSummary!.skippedCustomers.map((sc) => (
                    <View key={sc.id} style={styles.skippedRow}>
                      <Text numberOfLines={1} style={{ flex: 1, fontSize: 12.5, color: colors.text.primary }}>
                        {sc.displayName} (@{sc.username})
                      </Text>
                      <Text style={{ fontSize: 12, fontFamily: typography.fontFamily.bold, color: colors.text.muted }}>
                        {sc.currentPoints} pts
                      </Text>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            <Pressable
              onPress={() => {
                setResultSummary(null);
                router.back();
              }}
              style={[styles.doneBtn, { backgroundColor: colors.primary.default }]}
            >
              <Text style={{ fontSize: 14.5, fontFamily: typography.fontFamily.bold, color: colors.text.inverse }}>
                Done
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19 },
  headerSub: { fontSize: 12, marginTop: 1 },
  scrollContent: { padding: 16 },
  sectionLabel: { fontSize: 11, letterSpacing: 0.7, marginBottom: 8 },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    padding: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  actionPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  actionPillText: { fontSize: 14 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  pointsInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    height: 56,
  },
  signPrefix: { fontSize: 24, marginRight: 6 },
  pointsInput: { flex: 1, fontSize: 26, paddingVertical: 0 },
  unitBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  reasonInput: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  audienceTabsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  audienceTab: {
    flexBasis: '46%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.2,
  },
  inlineInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bracketsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  bracketChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1.2,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  countBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  pickerSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  smallActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  policyOption: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.2,
  },
  footerBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  modalSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  rangeFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  rangeInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
  },
  rangeInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 0,
  },
  pickerFilterCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  quickFilterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  pickerActionStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 2,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  ptsBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  resultBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  resultCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
  },
  resultIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  resultStatsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 16,
  },
  resultStatBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  skippedListScroll: {
    maxHeight: 140,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 8,
  },
  skippedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
    gap: 8,
  },
  doneBtn: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 18,
  },
});
