import React from 'react';
import { View, Text, Modal, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/index';
import { PrimaryButton } from '../buttons/PrimaryButton';
import { OutlineButton } from '../buttons/OutlineButton';

export interface ConfirmationModalProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  destructive?: boolean;
  loading?: boolean;
}

export function ConfirmationModal({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  destructive = false,
  loading = false,
}: ConfirmationModalProps) {
  const { colors, typography, spacing, radius, shadows } = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      {/* Full-screen backdrop — tapping it dismisses */}
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />

        {/* Modal card — centered, not pressable through */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.background.card,
              borderRadius: radius.xl,
              paddingHorizontal: spacing[6],
              paddingTop: spacing[6],
              paddingBottom: spacing[5],
              marginHorizontal: spacing[5],
              ...shadows.xl,
            },
          ]}
        >
          {/* Icon strip */}
          <View style={[styles.iconCircle, { backgroundColor: destructive ? colors.status.errorSubtle : colors.primary.subtle, marginBottom: spacing[4] }]}>
            <Text style={{ fontSize: 28 }}>{destructive ? '🗑️' : '✓'}</Text>
          </View>

          <Text
            style={{
              color: colors.text.primary,
              fontSize: typography.fontSize.xl,
              fontFamily: typography.fontFamily.bold,
              textAlign: 'center',
              marginBottom: spacing[2],
            }}
          >
            {title}
          </Text>

          {message ? (
            <Text
              style={{
                color: colors.text.secondary,
                fontSize: typography.fontSize.base,
                fontFamily: typography.fontFamily.regular,
                textAlign: 'center',
                lineHeight: typography.fontSize.base * 1.6,
                marginBottom: spacing[6],
              }}
            >
              {message}
            </Text>
          ) : (
            <View style={{ height: spacing[4] }} />
          )}

          <View style={styles.actions}>
            <View style={{ flex: 1 }}>
              <OutlineButton title={cancelLabel} onPress={onCancel} disabled={loading} />
            </View>
            <View style={{ width: spacing[3] }} />
            <View style={{ flex: 1 }}>
              <PrimaryButton
                title={confirmLabel}
                onPress={onConfirm}
                loading={loading}
                backgroundColor={destructive ? colors.status.error : undefined}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '100%',
    alignItems: 'center',
  },
  actions: {
    flexDirection: 'row',
    width: '100%',
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
