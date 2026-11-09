import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Pressable,
  Modal,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Alert,
  Animated,
  Platform,
  TextInput,
  Dimensions,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, colors as themeColors } from '../../theme/index';
import { ROLE_BADGE_META } from '../../constants/roles';
import { getInitials } from '../../utils/formatters';
import { Avatar, ImagePreviewModal, CustomerPointsCard, useToast } from '../common/index';
import { usePresenceStore } from '../../store/presence.store';
import { deleteCustomerApi, adjustCustomerPointsApi, fetchCustomerByIdApi } from '../../api/customer.api';
import { deleteAdminApi } from '../../api/admin.api';
import { getCustomerRank } from '../../utils/customerRank';
import type { CustomerItem, AdminItem, UserRole, AccountStatus } from '../../types/index';

interface UserDetailsSheetProps {
  visible: boolean;
  user: (CustomerItem | AdminItem) | null;
  callerRole?: UserRole;
  currentUserId?: string;
  onClose: () => void;
  onOpenChat: (user: CustomerItem | AdminItem) => void;
  onToggleStatus?: (id: string, newStatus: AccountStatus) => Promise<void>;
  onRequestResetPassword?: (user: CustomerItem | AdminItem) => void;
  onAccountDeleted?: (id: string, name: string) => void;
}

export function UserDetailsSheet({
  visible,
  user,
  callerRole,
  currentUserId,
  onClose,
  onOpenChat,
  onToggleStatus,
  onRequestResetPassword,
  onAccountDeleted,
}: UserDetailsSheetProps) {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const isOnline = usePresenceStore((s) => s.isUserOnline(user?.id));

  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [previewModalVisible, setPreviewModalVisible] = useState(false);

  // Customer Points / Transaction Score state (Internal only — Admin/SuperAdmin managed)
  const [customerPoints, setCustomerPoints] = useState<number>(0);
  const [pointsHistory, setPointsHistory] = useState<any[]>([]);
  const [pointsModalVisible, setPointsModalVisible] = useState(false);
  const [pointsAction, setPointsAction] = useState<'ADD' | 'SUBTRACT'>('ADD');
  const [pointsInput, setPointsInput] = useState('');
  const [pointsReason, setPointsReason] = useState('');
  const [isAdjustingPoints, setIsAdjustingPoints] = useState(false);

  const slideAnim = useRef(new Animated.Value(260)).current;

  useEffect(() => {
    if (visible && user) {
      Animated.spring(slideAnim, {
        toValue: 0,
        damping: 24,
        mass: 0.8,
        stiffness: 240,
        useNativeDriver: true,
      }).start();

      if (user.role === 'CUSTOMER') {
        if ('customerPoints' in user) {
          setCustomerPoints(Number((user as CustomerItem).customerPoints || 0));
        }
        if ('pointsHistory' in user && Array.isArray((user as any).pointsHistory)) {
          setPointsHistory((user as any).pointsHistory);
        }
        if (user.id && !user.id.startsWith('mock') && !user.id.startsWith('u-')) {
          fetchCustomerByIdApi(user.id)
            .then((fresh) => {
              if (fresh) {
                if (typeof fresh.customerPoints === 'number') {
                  setCustomerPoints(fresh.customerPoints);
                }
                if (Array.isArray(fresh.pointsHistory)) {
                  setPointsHistory(fresh.pointsHistory);
                }
              }
            })
            .catch(() => {});
        }
      } else {
        setCustomerPoints(0);
        setPointsHistory([]);
      }
    } else {
      slideAnim.setValue(260);
      setActionMessage(null);
      setPreviewModalVisible(false);
      setCustomerPoints(0);
      setPointsHistory([]);
    }
  }, [visible, user, slideAnim]);

  const isCustomer = user?.role === 'CUSTOMER';
  const roleMeta = ROLE_BADGE_META[user?.role ?? 'CUSTOMER'] ?? ROLE_BADGE_META.CUSTOMER;
  const isSuspended = user?.accountStatus === 'SUSPENDED';
  const isActive = user?.accountStatus === 'ACTIVE';

  // Top and bottom safe area clearance to keep sheet inside safe zone
  const screenHeight = Dimensions.get('window').height;
  const topSafeZone = Math.max(insets.top, Platform.OS === 'android' ? 38 : 50) + 14;
  const maxSheetHeight = screenHeight - topSafeZone;
  const sheetBottomPadding = Math.max(insets.bottom, Platform.OS === 'android' ? 32 : 16) + 14;

  // Permission checks
  const isSuperAdmin = callerRole === 'SUPER_ADMIN';
  const canToggleStatus = isSuperAdmin || (callerRole === 'ADMIN' && isCustomer);
  const canResetPassword = isSuperAdmin;
  const canDeleteAccount = Boolean(isSuperAdmin && user && user.id !== currentUserId);

  const handleCopyUsername = async () => {
    if (!user?.username) return;
    await Clipboard.setStringAsync(user.username);
    setActionMessage({ text: `Username @${user.username} copied to clipboard!` });
  };

  const handleOpenPointsModal = (action: 'ADD' | 'SUBTRACT') => {
    setPointsAction(action);
    setPointsInput('');
    setPointsReason('');
    setPointsModalVisible(true);
  };

  const handleAdjustPointsSubmit = async () => {
    const pts = parseInt(pointsInput.trim(), 10);
    if (isNaN(pts) || pts <= 0) {
      toast.show({
        type: 'warning',
        message: 'Please enter a valid positive number of points.',
      });
      return;
    }
    if (!user?.id) return;

    const delta = pointsAction === 'ADD' ? pts : -pts;
    const newLocalBalance = Math.max(0, customerPoints + delta);
    const isMock = user.id.startsWith('mock') || user.id.startsWith('u-') || user.id.startsWith('conv-mock');

    if (isMock) {
      setCustomerPoints(newLocalBalance);
      if ('customerPoints' in user) {
        (user as CustomerItem).customerPoints = newLocalBalance;
      }
      toast.show({
        type: 'success',
        message: `Successfully ${pointsAction === 'ADD' ? 'added' : 'subtracted'} ${pts} points. New score: ${newLocalBalance} pts`,
      });
      setPointsModalVisible(false);
      setPointsInput('');
      setPointsReason('');
      return;
    }

    setIsAdjustingPoints(true);
    try {
      const result = await adjustCustomerPointsApi(user.id, {
        action: pointsAction,
        points: pts,
        reason: pointsReason.trim() || undefined,
      });
      setCustomerPoints(result.customerPoints);
      if ('customerPoints' in user) {
        (user as CustomerItem).customerPoints = result.customerPoints;
      }
      toast.show({
        type: 'success',
        message: `Successfully ${pointsAction === 'ADD' ? 'added' : 'subtracted'} ${pts} points. New score: ${result.customerPoints} pts`,
      });
      setPointsModalVisible(false);
      setPointsInput('');
      setPointsReason('');
    } catch (err: any) {
      // Backend request failed: DO NOT update points in frontend, show global toast error
      const errorMsg =
        err?.response?.data?.message ||
        err?.message ||
        `Failed to ${pointsAction.toLowerCase()} points.`;
      toast.show({
        type: 'error',
        message: `Points not ${pointsAction === 'ADD' ? 'added' : 'subtracted'}: ${errorMsg}`,
      });
      setPointsModalVisible(false);
      setPointsInput('');
      setPointsReason('');
    } finally {
      setIsAdjustingPoints(false);
    }
  };

  const handleDeleteAccount = () => {
    if (!user) return;
    Alert.alert(
      'Delete Account Permanently',
      `Are you sure you want to permanently delete @${user.username} (${user.displayName})? This cannot be undone and deletes all user credentials and history.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            setActionMessage(null);
            try {
              if (isCustomer) {
                await deleteCustomerApi(user.id);
              } else {
                await deleteAdminApi(user.id);
              }
              onClose();
              onAccountDeleted?.(user.id, user.displayName || user.username);
            } catch (err: any) {
              setActionMessage({
                text: err.response?.data?.message || err.message || 'Failed to delete account',
                error: true,
              });
            } finally {
              setIsDeleting(false);
            }
          },
        },
      ],
    );
  };

  // Suspend / Reactivate Confirmation Safeguard (Feature toggle — hidden from active UI)
  const handleStatusClick = () => {
    if (!user || !onToggleStatus) return;
    const nextStatus: AccountStatus = isActive ? 'SUSPENDED' : 'ACTIVE';
    const actionTitle = isActive ? 'Suspend Account' : 'Reactivate Account';
    const actionMsg = isActive
      ? `Are you sure you want to suspend @${user.username} (${user.displayName})? Suspended users will be immediately locked out of all portal communications.`
      : `Are you sure you want to reactivate @${user.username} (${user.displayName})? Access will be restored immediately.`;

    Alert.alert(actionTitle, actionMsg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: isActive ? 'Yes, Suspend' : 'Yes, Reactivate',
        style: isActive ? 'destructive' : 'default',
        onPress: async () => {
          setIsUpdatingStatus(true);
          setActionMessage(null);
          try {
            await onToggleStatus(user.id, nextStatus);
            setActionMessage({ text: `Account is now ${nextStatus.toLowerCase()}` });
          } catch (err: any) {
            setActionMessage({
              text: err.response?.data?.message || err.message || 'Failed to update status',
              error: true,
            });
          } finally {
            setIsUpdatingStatus(false);
          }
        },
      },
    ]);
  };

  const customerId = isCustomer ? (user as CustomerItem)?.customerId : undefined;
  const adminNotes = isCustomer ? (user as CustomerItem)?.adminNotes : undefined;
  const hasInfo = Boolean(customerId || user?.email || adminNotes);

  const isModalVisible = Boolean(visible && user);

  return (
    <Modal
      visible={isModalVisible}
      transparent
      animationType="fade"
      onRequestClose={previewModalVisible ? () => setPreviewModalVisible(false) : onClose}
      statusBarTranslucent
    >
      <View style={styles.modalBackdrop}>
        {/* Backdrop tap dismiss for viewer sheet */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <Animated.View
          style={[
            styles.modalSheet,
            {
              backgroundColor: colors.background.card,
              borderColor: colors.border.default,
              transform: [{ translateY: slideAnim }],
              maxHeight: maxSheetHeight,
              marginTop: topSafeZone,
              paddingBottom: sheetBottomPadding,
            },
          ]}
        >
          {/* Top Sheet Drag Indicator */}
          <View style={styles.handleBarWrap}>
            <View style={[styles.handleBar, { backgroundColor: colors.border.default }]} />
          </View>

          <ScrollView
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
            bounces={false}
            style={{ maxHeight: 520 }}
          >
            {/* Header with Avatar & Identity */}
            <View style={styles.modalHeader}>
              <Pressable
                onPress={() => setPreviewModalVisible(true)}
                style={({ pressed }) => [
                  styles.avatarWrapper,
                  pressed && { opacity: 0.82, transform: [{ scale: 0.96 }] },
                ]}
                accessibilityLabel="View profile photo"
                accessibilityRole="button"
              >
                <Avatar
                  avatarKey={user?.avatarKey}
                  name={user?.displayName || user?.username}
                  size={54}
                  backgroundColor={isSuspended ? colors.status.offline : roleMeta.primaryColor}
                  textColor={colors.text.inverse}
                  borderRadius={radius.xl}
                />
                {isOnline && (
                  <View
                    style={[
                      styles.avatarPresenceDot,
                      {
                        backgroundColor: colors.status.online,
                        borderColor: colors.background.card,
                      },
                    ]}
                  />
                )}
                {Boolean(user?.avatarKey) && (
                  <View
                    style={[
                      styles.zoomHintBadge,
                      {
                        backgroundColor: mode === 'dark' ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.9)',
                        borderColor: colors.border.default,
                      },
                    ]}
                  >
                    <Ionicons
                      name="scan-outline"
                      size={10}
                      color={colors.text.primary}
                    />
                  </View>
                )}
              </Pressable>

              <View style={{ flex: 1, marginLeft: 14 }}>
                <View style={styles.nameRow}>
                  <Text
                    style={[
                      styles.modalName,
                      {
                        color: colors.text.primary,
                        fontFamily: typography.fontFamily.bold,
                      },
                    ]}
                  >
                    {user?.displayName ?? ''}
                  </Text>
                  {/* Status tag — hidden for now as requested */}
                </View>

                {/* Handle with one-tap Copy to Clipboard */}
                <View style={styles.handleRow}>
                  <Text style={[styles.modalHandle, { color: colors.text.muted, fontFamily: typography.fontFamily.regular }]}>
                    @{user?.username ?? ''}
                  </Text>
                  <Pressable
                    onPress={handleCopyUsername}
                    hitSlop={8}
                    style={[
                      styles.copyIconBtn,
                      {
                        backgroundColor: mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                      },
                    ]}
                    accessibilityLabel="Copy username to clipboard"
                  >
                    <Ionicons name="copy-outline" size={13} color={colors.text.muted} />
                  </Pressable>
                </View>

                <View style={styles.metaRow}>
                  <View style={[styles.roleBadge, { backgroundColor: roleMeta.bgSubtle }]}>
                    <Text style={[styles.roleBadgeText, { color: roleMeta.primaryColor, fontFamily: typography.fontFamily.semiBold }]}>
                      {roleMeta.label}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.presencePill,
                      {
                        backgroundColor: isOnline
                          ? 'rgba(16, 185, 129, 0.12)'
                          : mode === 'dark'
                          ? 'rgba(148, 163, 184, 0.12)'
                          : 'rgba(148, 163, 184, 0.16)',
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.presenceDotSmall,
                        { backgroundColor: isOnline ? colors.status.online : colors.status.offline },
                      ]}
                    />
                    <Text
                      style={[
                        styles.presencePillText,
                        {
                          color: isOnline ? colors.status.online : colors.text.muted,
                          fontFamily: typography.fontFamily.medium,
                        },
                      ]}
                    >
                      {isOnline ? 'Active now' : 'Offline'}
                    </Text>
                  </View>
                </View>
              </View>

              <Pressable onPress={onClose} hitSlop={12} style={styles.closeBtn}>
                <Ionicons name="close" size={22} color={colors.text.muted} />
              </Pressable>
            </View>

            {/* Customer Points & Rank Section (TRANSACTION SCORE • RANK • Customer cannot see this score) */}
            {isCustomer && (
              <View style={{ marginTop: 12, marginBottom: 5 }}>
                <CustomerPointsCard
                  customerId={user?.id || (user as any)?._id || (user as any)?.customerId}
                  customerPoints={customerPoints}
                  customerName={user?.displayName || user?.username}
                  pointsHistory={pointsHistory}
                  onPointsUpdated={(newPts, updatedHistory) => {
                    setCustomerPoints(newPts);
                    if (updatedHistory) {
                      setPointsHistory(updatedHistory);
                    }
                    if (user && 'customerPoints' in user) {
                      (user as CustomerItem).customerPoints = newPts;
                    }
                  }}
                />
              </View>
            )}

            {/* Info Items — only rendered if customerId, email, or notes exist */}
            {hasInfo && (
              <View style={[styles.infoBlock, { borderColor: colors.border.default }]}>
                {Boolean(customerId) && (
                  <View style={styles.infoRow}>
                    <Text style={[styles.infoLabel, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
                      Customer ID
                    </Text>
                    <Text style={[styles.infoValue, { color: colors.primary.default, fontFamily: typography.fontFamily.semiBold }]}>
                      {customerId}
                    </Text>
                  </View>
                )}

                {Boolean(user?.email) && (
                 <View style={styles.infoRow}>
  <Text style={[styles.infoLabel, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
    Email Address
  </Text>

  <View style={styles.infoValueWrap}>
    <Text
      style={[styles.infoValue, { color: colors.text.primary, fontFamily: typography.fontFamily.regular }]}
      numberOfLines={2}
      ellipsizeMode="middle"
    >
      {user?.email}
    </Text>
  </View>
</View>
                )}

                {Boolean(adminNotes) && (
                  <View style={[styles.infoRow, { flexDirection: 'column', alignItems: 'flex-start', gap: 4 }]}>
                    <Text style={[styles.infoLabel, { color: colors.text.muted, fontFamily: typography.fontFamily.medium }]}>
                      Admin Notes
                    </Text>
                    <Text style={[styles.noteText, { color: colors.text.secondary, fontFamily: typography.fontFamily.regular, fontSize: 12 }]}>
                      {adminNotes}
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* Action Feedback Message */}
            {actionMessage && (
              <View
                style={[
                  styles.feedbackBox,
                  {
                    backgroundColor: actionMessage.error ? colors.status.errorSubtle : colors.status.successSubtle,
                    borderColor: actionMessage.error ? colors.status.error : colors.status.success,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.feedbackText,
                    {
                      color: actionMessage.error ? colors.status.error : colors.status.success,
                      fontFamily: typography.fontFamily.medium,
                    },
                  ]}
                >
                  {actionMessage.text}
                </Text>
              </View>
            )}

            {/* Action Buttons */}
            <View style={{ marginTop: 20, gap: 10 }}>
              {/* Open Chat */}
              <Pressable
                onPress={() => user && onOpenChat(user)}
                style={[
                  styles.modalActionBtn,
                  { backgroundColor: colors.primary.default, borderRadius: radius.xl },
                ]}
              >
                <Ionicons name="chatbubble-ellipses" size={18} color={colors.text.inverse} style={{ marginRight: 8 }} />
                <Text style={[styles.modalActionText, { color: colors.text.inverse, fontFamily: typography.fontFamily.semiBold }]}>
                  Open Conversation
                </Text>
              </Pressable>

              {/* Status Toggle (Activate / Suspend) — hidden for now as requested */}

              {/* Reset Password Button -> Opens dedicated, clean ResetUserPasswordModal */}
              {canResetPassword && onRequestResetPassword && (
                <Pressable
                  onPress={() => user && onRequestResetPassword(user)}
                  style={[
                    styles.modalActionBtn,
                    {
                      backgroundColor: 'transparent',
                      borderColor: colors.border.default,
                      borderWidth: 1,
                      borderRadius: radius.xl,
                    },
                  ]}
                >
                  <Ionicons name="key-outline" size={17} color={colors.text.secondary} style={{ marginRight: 8 }} />
                  <Text style={[styles.modalActionText, { color: colors.text.secondary, fontFamily: typography.fontFamily.medium }]}>
                    Reset Password
                  </Text>
                </Pressable>
              )}

              {/* Close */}
             

              {/* Permanent Account Deletion — Super Admin only, subtle low-emphasis action */}
              {canDeleteAccount && (
                <Pressable
                  onPress={handleDeleteAccount}
                  disabled={isDeleting}
                  style={styles.subtleDeleteBtn}
                >
                  {isDeleting ? (
                    <ActivityIndicator size="small" color={colors.status.error} />
                  ) : (
                    <View style={styles.deleteBtnInner}>
                      <Ionicons name="trash-outline" size={14} color={colors.status.error} style={{ marginRight: 6 }} />
                      <Text
                        style={[
                          styles.subtleDeleteText,
                          {
                            color: colors.status.error,
                            fontFamily: typography.fontFamily.medium,
                          },
                        ]}
                      >
                        Delete Account
                      </Text>
                    </View>
                  )}
                </Pressable>
              )}
            </View>
          </ScrollView>
        </Animated.View>

        {/* Profile Photo Full-Size Preview Lightbox (rendered as overlay inside sheet's active modal window) */}
        <ImagePreviewModal
          visible={previewModalVisible}
          avatarKey={user?.avatarKey}
          name={user?.displayName || user?.username}
          subtitle={user?.username ? `@${user.username}` : undefined}
          backgroundColor={isSuspended ? colors.status.offline : roleMeta.primaryColor}
          useModal={false}
          onClose={() => setPreviewModalVisible(false)}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.38)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    width: '100%',
    paddingHorizontal: 22,
    paddingTop: 10,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  handleBarWrap: {
    alignItems: 'center',
    paddingVertical: 6,
    marginBottom: 8,
  },
  handleBar: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarWrapper: {
    position: 'relative',
  },
  zoomHintBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalAvatarText: {
    color: themeColors.white,
    fontSize: 18,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalName: {
    fontSize: 17,
  },
  statusTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusTagText: {
    fontSize: 10,
  },
  handleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  modalHandle: {
    fontSize: 13,
  },
  copyIconBtn: {
    padding: 3,
    borderRadius: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  roleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  roleBadgeText: {
    fontSize: 11,
  },
  presencePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    gap: 5,
  },
  presenceDotSmall: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  presencePillText: {
    fontSize: 11,
  },
  avatarPresenceDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  closeBtn: {
    padding: 4,
    alignSelf: 'flex-start',
  },
  infoBlock: {
    marginTop: 18,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
 infoRow: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'flex-start',   // was 'center'; keeps the label at the top when the email wraps
  gap: 16,                    // space between label and value
},
infoLabel: {
  fontSize: 13,
  flexShrink: 0,              // label never gets squeezed
},
infoValue: {
  fontSize: 14,
  flex: 1,                    // takes the remaining width
  textAlign: 'right',         // right-aligned
},
noteText: {
  fontSize: 14,
  lineHeight: 20,
  textAlign: 'justify',        // evenly justified
},
infoValueWrap: {
  flex: 1,
  minWidth: 0,          // lets it shrink below its content width
},
  feedbackBox: {
    padding: 12,
    borderWidth: 1,
    borderRadius: 8,
    marginTop: 14,
  },
  feedbackText: {
    fontSize: 13,
    textAlign: 'center',
  },
  modalActionBtn: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalActionText: {
    fontSize: 14,
  },
  modalCloseBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: 2,
  },
  modalCloseText: {
    fontSize: 14,
  },
  subtleDeleteBtn: {
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  subtleDeleteText: {
    fontSize: 14,
  },
  deleteBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointsCard: {
    padding: 14,
    borderWidth: 1,
    marginTop: 14,
  },
  pointsIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointsActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 3,
  },
  pointsActionBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  pointsModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  pointsModalCard: {
    width: '100%',
    padding: 20,
    borderWidth: 1,
  },
  pointsModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pointsModalTitle: {
    fontSize: 16,
  },
  pointsModalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  fieldLabelSmall: {
    fontSize: 12,
    marginBottom: 6,
  },
  pointsInput: {
    height: 44,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  pointsCancelBtn: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointsCancelBtnText: {
    fontSize: 14,
  },
  pointsConfirmBtn: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointsConfirmBtnText: {
    fontSize: 14,
  },
});
