import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  TextInput,
  ActivityIndicator,
  ViewStyle,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';
import { useToast } from './Toast';
import { getCustomerRank } from '../../utils/customerRank';
import { adjustCustomerPointsApi, fetchCustomerByIdApi } from '../../api/customer.api';

export interface PointsHistoryEntry {
  action: 'ADD' | 'SUBTRACT';
  points: number;
  reason?: string;
  adjustedAt?: string | Date;
  balanceAfter?: number;
  adjustedBy?: {
    displayName?: string;
    username?: string;
  } | string;
}

export interface CustomerPointsCardProps {
  customerId?: string;
  customerPoints: number;
  customerName?: string;
  pointsHistory?: PointsHistoryEntry[];
  onPointsUpdated?: (newPoints: number, updatedHistory?: PointsHistoryEntry[]) => void;
  style?: ViewStyle;
  showNextTier?: boolean;
  disabled?: boolean;
}

export function CustomerPointsCard({
  customerId,
  customerPoints,
  customerName,
  pointsHistory,
  onPointsUpdated,
  style,
  showNextTier = true,
  disabled = false,
}: CustomerPointsCardProps) {
  const { colors, typography, radius, mode } = useTheme();
  const toast = useToast();
  const isDark = mode === 'dark';

  const [pointsModalVisible, setPointsModalVisible] = useState(false);
  const [historyModalVisible, setHistoryModalVisible] = useState(false);
  const [pointsAction, setPointsAction] = useState<'ADD' | 'SUBTRACT'>('ADD');
  const [pointsInput, setPointsInput] = useState('');
  const [pointsReason, setPointsReason] = useState('');
  const [isAdjustingPoints, setIsAdjustingPoints] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [history, setHistory] = useState<PointsHistoryEntry[]>(pointsHistory || []);

  useEffect(() => {
    if (pointsHistory) {
      setHistory(pointsHistory);
    }
  }, [pointsHistory]);

  const rank = getCustomerRank(customerPoints, isDark);

  const handleOpenPointsModal = (action: 'ADD' | 'SUBTRACT') => {
    if (disabled) return;
    setPointsAction(action);
    setPointsInput('');
    setPointsReason('');
    setModalError(null);
    setPointsModalVisible(true);
  };

  const handleClosePointsModal = () => {
    if (isAdjustingPoints) return;
    setPointsModalVisible(false);
    setModalError(null);
  };

  const handleOpenHistoryModal = async () => {
    setHistoryModalVisible(true);
    // If history is empty and real customer ID is provided, fetch latest history from backend
    const cleanId = (customerId || '').trim();
    const isMock =
      !cleanId ||
      cleanId.startsWith('mock') ||
      cleanId.startsWith('conv-mock') ||
      cleanId.startsWith('u-') ||
      cleanId.startsWith('demo') ||
      cleanId.toLowerCase().includes('mock') ||
      cleanId === 'customer';

    if (history.length === 0 && cleanId && !isMock) {
      try {
        const custData = await fetchCustomerByIdApi(cleanId);
        if (custData && custData.pointsHistory && Array.isArray(custData.pointsHistory)) {
          setHistory(custData.pointsHistory as any);
        }
      } catch {
        // Non-blocking fallback
      }
    }
  };

  const handleAdjustPointsSubmit = async () => {
    setModalError(null);
    const trimmedInput = pointsInput.trim();
    const pts = parseInt(trimmedInput, 10);

    if (!trimmedInput || isNaN(pts) || pts <= 0 || !Number.isInteger(Number(trimmedInput))) {
      setModalError('Please enter a valid positive integer number of points.');
      return;
    }

    if (pointsAction === 'SUBTRACT' && pts > customerPoints) {
      setModalError(`Cannot subtract ${pts} points. Customer only has ${customerPoints} points.`);
      return;
    }

    if (!customerId || !customerId.trim()) {
      setModalError('No customer identifier provided.');
      return;
    }

    const cleanCustomerId = customerId.trim();
    const isMock =
      cleanCustomerId.startsWith('mock') ||
      cleanCustomerId.startsWith('conv-mock') ||
      cleanCustomerId.startsWith('u-') ||
      cleanCustomerId.startsWith('demo') ||
      cleanCustomerId.toLowerCase().includes('mock') ||
      cleanCustomerId === 'customer';

    const delta = pointsAction === 'ADD' ? pts : -pts;
    const newLocalBalance = Math.max(0, customerPoints + delta);

    if (isMock) {
      const mockEntry: PointsHistoryEntry = {
        action: pointsAction,
        points: pts,
        reason: pointsReason.trim() || undefined,
        adjustedAt: new Date().toISOString(),
        balanceAfter: newLocalBalance,
        adjustedBy: 'Current Admin',
      };
      const updatedHistory = [mockEntry, ...history];
      setHistory(updatedHistory);
      onPointsUpdated?.(newLocalBalance, updatedHistory);
      setPointsModalVisible(false);
      setPointsInput('');
      setPointsReason('');
      setModalError(null);
      toast.show({
        type: 'success',
        message: `Successfully ${pointsAction === 'ADD' ? 'added' : 'subtracted'} ${pts} points. New score: ${newLocalBalance} pts`,
      });
      return;
    }

    setIsAdjustingPoints(true);
    try {
      const res = await adjustCustomerPointsApi(cleanCustomerId, {
        action: pointsAction,
        points: pts,
        reason: pointsReason.trim() || undefined,
      });

      // Backend succeeded: update points in frontend and show success toast
      let updatedHistory = history;
      if (res.pointsHistory && Array.isArray(res.pointsHistory)) {
        updatedHistory = res.pointsHistory;
        setHistory(res.pointsHistory);
      } else if (res.adjustment) {
        updatedHistory = [res.adjustment, ...history];
        setHistory(updatedHistory);
      }

      onPointsUpdated?.(res.customerPoints, updatedHistory);
      setPointsModalVisible(false);
      setPointsInput('');
      setPointsReason('');
      setModalError(null);
      toast.show({
        type: 'success',
        message: `Successfully ${pointsAction === 'ADD' ? 'added' : 'subtracted'} ${pts} points. New score: ${res.customerPoints} pts`,
      });
    } catch (err: any) {
      // Backend FAILED: DO NOT update frontend points! Keep existing points!
      const errorMsg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        `Failed to ${pointsAction.toLowerCase()} points. Please check network/backend connection.`;

      // Display the error directly inside the modal so it is NEVER blocked by the modal!
      setModalError(errorMsg);
    } finally {
      setIsAdjustingPoints(false);
    }
  };

  return (
    <>
      <View
        style={[
          styles.card,
          {
            backgroundColor: rank.bgColor,
            borderColor: rank.borderColor,
            borderRadius: radius.xl,
          },
          style,
        ]}
      >
        <View style={styles.topRow}>
          <View style={styles.rankInfo}>
            <View>
              <Text
                style={[
                  styles.rankLabel,
                  { color: rank.color, fontFamily: typography.fontFamily.bold },
                ]}
              >
                POINTS ({rank.label})
              </Text>
              <Text
                style={[
                  styles.pointsValue,
                  { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
                ]}
              >
                {customerPoints}{' '}
                <Text
                  style={[
                    styles.ptsUnit,
                    { color: rank.color, fontFamily: typography.fontFamily.semiBold },
                  ]}
                >
                  pts
                </Text>
              </Text>
            </View>
          </View>

          {!disabled && (
            <View style={styles.actionBtnsRow}>
              <Pressable
                onPress={() => handleOpenPointsModal('ADD')}
                accessibilityLabel="Add points"
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    backgroundColor: isDark ? 'rgba(34, 197, 94, 0.22)' : colors.palette.green[600],
                    borderWidth: isDark ? 1 : 0,
                    borderColor: isDark ? colors.status.success : 'transparent',
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons name="add" size={16} color={isDark ? colors.status.success : '#fff'} />
              </Pressable>
              <Pressable
                onPress={() => handleOpenPointsModal('SUBTRACT')}
                accessibilityLabel="Subtract points"
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    backgroundColor: isDark ? 'rgba(239, 68, 68, 0.22)' : colors.palette.red[600],
                    borderWidth: isDark ? 1 : 0,
                    borderColor: isDark ? colors.status.error : 'transparent',
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons name="remove" size={16} color={isDark ? colors.status.error : '#fff'} />
              </Pressable>
            </View>
          )}
        </View>


        {/* Footer with Privacy Notice & View History Log Button */}
        <View style={styles.footerRow}>
         

          <Pressable
            onPress={handleOpenHistoryModal}
            hitSlop={6}
            style={({ pressed }) => [
              styles.viewHistoryBtn,
              {
                borderColor: rank.borderColor,
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : colors.background.card,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Ionicons name="receipt-outline" size={12} color={rank.color} />
            <Text
              style={[
                styles.viewHistoryBtnText,
                { color: rank.color, fontFamily: typography.fontFamily.semiBold },
              ]}
            >
              Points Log {history.length > 0 ? `(${history.length})` : ''}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Points Adjustment Modal */}
      <Modal
        visible={pointsModalVisible}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={handleClosePointsModal}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
                borderRadius: radius.xl,
              },
            ]}
          >
            <ScrollView
              keyboardShouldPersistTaps="always"
              bounces={false}
              showsVerticalScrollIndicator={false}
            >
            <View style={styles.modalHeader}>
              <View
                style={[
                  styles.modalIconBadge,
                  {
                    backgroundColor:
                      pointsAction === 'ADD'
                        ? (isDark ? 'rgba(34, 197, 94, 0.22)' : colors.palette.green[600])
                        : (isDark ? 'rgba(239, 68, 68, 0.22)' : colors.palette.red[600]),
                    borderWidth: isDark ? 1 : 0,
                    borderColor:
                      pointsAction === 'ADD'
                        ? (isDark ? colors.status.success : 'transparent')
                        : (isDark ? colors.status.error : 'transparent'),
                  },
                ]}
              >
                <Ionicons
                  name={pointsAction === 'ADD' ? 'add' : 'remove'}
                  size={18}
                  color={isDark ? (pointsAction === 'ADD' ? colors.status.success : colors.status.error) : '#fff'}
                />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text
                  style={[
                    styles.modalTitle,
                    { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
                  ]}
                >
                  {pointsAction === 'ADD' ? 'Add Points' : 'Subtract Points'}
                </Text>
                <Text
                  style={[
                    styles.modalSub,
                    { color: colors.text.muted, fontFamily: typography.fontFamily.regular },
                  ]}
                >
                  {customerName ? `${customerName} • ` : ''}Balance: {customerPoints} pts
                  {(() => {
                    const entered = parseInt(pointsInput.trim(), 10);
                    if (!isNaN(entered) && entered > 0) {
                      const nextBal =
                        pointsAction === 'ADD'
                          ? customerPoints + entered
                          : Math.max(0, customerPoints - entered);
                      return ` → ${nextBal} pts`;
                    }
                    return '';
                  })()}
                </Text>
              </View>
              <Pressable onPress={handleClosePointsModal} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.text.muted} />
              </Pressable>
            </View>

            <View style={{ marginTop: 16 }}>
              <Text
                style={[
                  styles.inputLabel,
                  { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                ]}
              >
                Points Amount
              </Text>
              <TextInput
                value={pointsInput}
                onChangeText={(val) => {
                  setPointsInput(val);
                  if (modalError) setModalError(null);
                }}
                placeholder="e.g. 50"
                placeholderTextColor={colors.text.muted}
                keyboardType="number-pad"
                returnKeyType="done"
                onSubmitEditing={handleAdjustPointsSubmit}
                autoFocus
                editable={!isAdjustingPoints}
                style={[
                  styles.textInput,
                  {
                    backgroundColor: colors.background.secondary,
                    borderColor: modalError ? colors.status.error : colors.border.default,
                    color: colors.text.primary,
                    borderRadius: radius.lg,
                  },
                ]}
              />
            </View>

            <View style={{ marginTop: 12 }}>
              <Text
                style={[
                  styles.inputLabel,
                  { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                ]}
              >
                Reason / Reference (Optional)
              </Text>
              <TextInput
                value={pointsReason}
                onChangeText={(val) => {
                  setPointsReason(val);
                  if (modalError) setModalError(null);
                }}
                placeholder="e.g. Transaction bonus or adjustment"
                placeholderTextColor={colors.text.muted}
                returnKeyType="done"
                onSubmitEditing={handleAdjustPointsSubmit}
                editable={!isAdjustingPoints}
                style={[
                  styles.textInput,
                  {
                    backgroundColor: colors.background.secondary,
                    borderColor: colors.border.default,
                    color: colors.text.primary,
                    borderRadius: radius.lg,
                  },
                ]}
              />
            </View>

            {/* Inline Error Banner - NEVER BLOCKED BY MODAL */}
            {Boolean(modalError) && (
              <View
                style={[
                  styles.modalErrorBanner,
                  {
                    backgroundColor: (colors.status as any).errorBg || 'rgba(239, 68, 68, 0.1)',
                    borderColor: colors.status.error,
                    borderRadius: radius.md,
                  },
                ]}
              >
                <Ionicons
                  name="alert-circle"
                  size={16}
                  color={colors.status.error}
                  style={{ marginTop: 1 }}
                />
                <Text
                  style={[
                    styles.modalErrorText,
                    { color: colors.status.error, fontFamily: typography.fontFamily.medium },
                  ]}
                >
                  {modalError}
                </Text>
              </View>
            )}

            <View style={styles.modalBtnsRow}>
              <Pressable
                onPress={handleClosePointsModal}
                disabled={isAdjustingPoints}
                style={[
                  styles.modalCancelBtn,
                  { borderColor: colors.border.default, borderRadius: radius.lg },
                ]}
              >
                <Text
                  style={[
                    styles.modalCancelBtnText,
                    { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                  ]}
                >
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleAdjustPointsSubmit}
                disabled={isAdjustingPoints}
                style={[
                  styles.modalConfirmBtn,
                  {
                    backgroundColor:
                      pointsAction === 'ADD'
                        ? colors.palette.green[600]
                        : colors.palette.red[600],
                    borderRadius: radius.lg,
                  },
                ]}
              >
                {isAdjustingPoints ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text
                    style={[
                      styles.modalConfirmBtnText,
                      { color: '#fff', fontFamily: typography.fontFamily.bold },
                    ]}
                  >
                    {pointsAction === 'ADD' ? 'Add Points' : 'Subtract Points'}
                  </Text>
                )}
              </Pressable>
            </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Points History Log / Audit Trail Modal */}
      <Modal
        visible={historyModalVisible}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setHistoryModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.historyModalCard,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
                borderRadius: radius.xl,
              },
            ]}
          >
            {/* History Modal Header */}
            <View style={styles.historyModalHeader}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontSize: 16 }}>📜</Text>
                  <Text
                    style={[
                      styles.modalTitle,
                      { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
                    ]}
                  >
                    Points Log 
                  </Text>
                </View>
               
              </View>
              <Pressable onPress={() => setHistoryModalVisible(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.text.muted} />
              </Pressable>
            </View>

            {/* History Entries List */}
            <ScrollView
              keyboardShouldPersistTaps="always"
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 380, marginTop: 14 }}
            >
              {history.length === 0 ? (
                <View style={styles.emptyHistoryWrap}>
                  <View
                    style={[
                      styles.emptyHistoryIconCircle,
                      { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.background.secondary },
                    ]}
                  >
                    <Ionicons name="receipt-outline" size={32} color={colors.text.muted} />
                  </View>
                  <Text
                    style={[
                      styles.emptyHistoryTitle,
                      { color: colors.text.primary, fontFamily: typography.fontFamily.semiBold },
                    ]}
                  >
                    No Points Logged Yet
                  </Text>
                  <Text
                    style={[
                      styles.emptyHistorySub,
                      { color: colors.text.muted, fontFamily: typography.fontFamily.regular },
                    ]}
                  >
                    Adjustments made to this customer's score will be logged here with admin details,
                    reason, and date.
                  </Text>
                </View>
              ) : (
                history.map((entry, idx) => {
                  const isAdd = entry.action === 'ADD';
                  const adjustedByName =
                    typeof entry.adjustedBy === 'object' && entry.adjustedBy !== null
                      ? entry.adjustedBy.displayName || entry.adjustedBy.username
                      : typeof entry.adjustedBy === 'string'
                      ? entry.adjustedBy
                      : 'Admin';

                  const dateStr = entry.adjustedAt
                    ? new Date(entry.adjustedAt).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })
                    : 'Recent';

                  const deltaColor = isAdd
                    ? (isDark ? colors.status.success : colors.palette.green[600])
                    : (isDark ? colors.status.error : colors.palette.red[600]);

                  const deltaBg = isAdd
                    ? (isDark ? 'rgba(34, 197, 94, 0.18)' : colors.palette.green[600])
                    : (isDark ? 'rgba(239, 68, 68, 0.18)' : colors.palette.red[600]);

                  return (
                    <View
                      key={idx}
                      style={[
                        styles.historyItemRow,
                        {
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : colors.border.default,
                          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.65)' : colors.background.secondary,
                        },
                      ]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <View
                          style={[
                            styles.historyDeltaBadge,
                            {
                              backgroundColor: deltaBg,
                              borderWidth: isDark ? 1 : 0,
                              borderColor: isDark ? deltaColor : 'transparent',
                            },
                          ]}
                        >
                          <Ionicons
                            name={isAdd ? 'add' : 'remove'}
                            size={14}
                            color={isDark ? deltaColor : '#fff'}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <View
                            style={{
                              flexDirection: 'row',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 14,
                                color: deltaColor,
                                fontFamily: typography.fontFamily.bold,
                              }}
                            >
                              {isAdd ? '+' : '-'}
                              {entry.points} pts
                            </Text>
                            <Text
                              style={{
                                fontSize: 10,
                                color: colors.text.muted,
                                fontFamily: typography.fontFamily.regular,
                              }}
                            >
                              {dateStr}
                            </Text>
                          </View>

                          {entry.reason ? (
                            <Text
                              style={{
                                fontSize: 12,
                                color: colors.text.primary,
                                fontFamily: typography.fontFamily.medium,
                                marginTop: 3,
                              }}
                            >
                              {entry.reason}
                            </Text>
                          ) : (
                            <Text
                              style={{
                                fontSize: 11,
                                color: colors.text.muted,
                                fontStyle: 'italic',
                                marginTop: 3,
                              }}
                            >
                              No note provided
                            </Text>
                          )}

                          <View
                            style={{
                              flexDirection: 'row',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              marginTop: 6,
                              paddingTop: 6,
                              borderTopWidth: 0.5,
                              borderTopColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0,0,0,0.06)',
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                color: colors.text.muted,
                                fontFamily: typography.fontFamily.regular,
                              }}
                            >
                              By: {adjustedByName}
                            </Text>
                            {typeof entry.balanceAfter === 'number' && (
                              <View
                                style={[
                                  styles.balancePill,
                                  {
                                    backgroundColor: isDark
                                      ? 'rgba(255, 255, 255, 0.06)'
                                      : 'rgba(0, 0, 0, 0.04)',
                                    borderColor: isDark
                                      ? 'rgba(255, 255, 255, 0.10)'
                                      : 'rgba(0, 0, 0, 0.06)',
                                  },
                                ]}
                              >
                                <Text
                                  style={{
                                    fontSize: 10,
                                    color: colors.text.secondary,
                                    fontFamily: typography.fontFamily.semiBold,
                                  }}
                                >
                                  Points: {entry.balanceAfter} pts
                                </Text>
                              </View>
                            )}
                          </View>
                        </View>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>

            <Pressable
              onPress={() => setHistoryModalVisible(false)}
              style={({ pressed }) => [
                styles.historyCloseBtn,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : colors.background.secondary,
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : colors.border.default,
                  borderRadius: radius.lg,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text
                style={{
                  color: colors.text.primary,
                  fontFamily: typography.fontFamily.semiBold,
                  fontSize: 13,
                }}
              >
                Close History Log
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderWidth: 1,
    marginVertical: 6,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rankInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rankIcon: {
    fontSize: 26,
  },
  rankLabel: {
    fontSize: 10,
    letterSpacing: 0.6,
  },
  pointsValue: {
    fontSize: 20,
    lineHeight: 24,
  },
  ptsUnit: {
    fontSize: 13,
  },
  actionBtnsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  actionBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextTierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 0.5,
    borderTopColor: 'rgba(0,0,0,0.08)',
  },
  nextTierLabel: {
    fontSize: 11,
  },
  nextTierValue: {
    fontSize: 11,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 6,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  privacyText: {
    fontSize: 10,
  },
  viewHistoryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  viewHistoryBtnText: {
    fontSize: 11,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    padding: 20,
    borderWidth: 1,
  },
  historyModalCard: {
    width: '100%',
    padding: 18,
    borderWidth: 1,
    maxHeight: '85%',
  },
  historyModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyItemRow: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  historyDeltaBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyHistoryWrap: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyHistoryTitle: {
    fontSize: 14,
    marginTop: 8,
  },
  emptyHistorySub: {
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
    paddingHorizontal: 10,
  },
  historyCloseBtn: {
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 16,
  },
  modalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  inputLabel: {
    fontSize: 12,
    marginBottom: 6,
  },
  textInput: {
    height: 44,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  modalBtnsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  modalCancelBtn: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelBtnText: {
    fontSize: 14,
  },
  modalConfirmBtn: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmBtnText: {
    fontSize: 14,
  },
  modalErrorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    marginTop: 12,
  },
  modalErrorText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  balancePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  emptyHistoryIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
});
