import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Alert, Keyboard } from 'react-native';
import { useTheme } from '../../theme/index';
import { FormBottomSheet } from '../common/FormBottomSheet';
import { PasswordInput } from '../form/PasswordInput';
import {
  resetUserPasswordFormSchema,
  getZodFieldErrors,
  type ResetUserPasswordFormValues,
} from '../../validation/index';
import type { CustomerItem, AdminItem } from '../../types/index';

interface ResetUserPasswordModalProps {
  visible: boolean;
  user: CustomerItem | AdminItem | null;
  onClose: () => void;
  onSubmit: (id: string, newPass: string) => Promise<void>;
  onSuccess: (targetName: string) => void;
}

export function ResetUserPasswordModal({
  visible,
  user,
  onClose,
  onSubmit,
  onSuccess,
}: ResetUserPasswordModalProps) {
  const { colors } = useTheme();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof ResetUserPasswordFormValues | string, string>>>({});
  const [apiErrorMessage, setApiErrorMessage] = useState<string | null>(null);

  const newPasswordInputRef = useRef<any>(null);
  const confirmPasswordInputRef = useRef<any>(null);

  useEffect(() => {
    if (!visible) {
      setNewPassword('');
      setConfirmPassword('');
      setFieldErrors({});
      setApiErrorMessage(null);
    }
  }, [visible]);

  const handleClose = () => {
    Keyboard.dismiss();
    setNewPassword('');
    setConfirmPassword('');
    setFieldErrors({});
    setApiErrorMessage(null);
    onClose();
  };

  const clearFieldError = (field: keyof ResetUserPasswordFormValues) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSubmit = () => {
    if (!user) return;
    setApiErrorMessage(null);

    // 1. Mandatory client-side Zod validation
    const validationResult = resetUserPasswordFormSchema.safeParse({
      newPassword,
      confirmPassword,
    });

    if (!validationResult.success) {
      const errors = getZodFieldErrors<ResetUserPasswordFormValues>(validationResult.error);
      setFieldErrors(errors);
      if (errors.newPassword) {
        newPasswordInputRef.current?.focus();
      } else if (errors.confirmPassword) {
        confirmPasswordInputRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});

    // 2. Alert confirmation safeguard before executing password reset
    Alert.alert(
      'Force Password Reset',
      `Are you sure you want to reset credentials for @${user.username} (${user.displayName})? Their existing session will be invalidated and they must login with this new password.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Apply Reset',
          style: 'destructive',
          onPress: async () => {
            setIsSubmitting(true);
            try {
              await onSubmit(user.id, validationResult.data.newPassword);
              handleClose();
              onSuccess(user.displayName || user.username);
            } catch (err: any) {
              const msg = err.response?.data?.message || err.message || 'Failed to reset password';
              setApiErrorMessage(msg);
            } finally {
              setIsSubmitting(false);
            }
          },
        },
      ],
    );
  };

  return (
    <FormBottomSheet
      visible={Boolean(visible && user)}
      onClose={handleClose}
      title="Reset User Password"
      subtitle={`Super Admin action for @${user?.username ?? ''} (${user?.displayName ?? ''})`}
      icon={{ name: 'shield-checkmark', color: colors.status.error }}
      onSubmit={handleSubmit}
      submitLabel="Reset Password"
      submitVariant="destructive"
      isSubmitting={isSubmitting}
      errorMessage={apiErrorMessage}
      keyboardShouldPersistTaps="always"
    >
      <View style={styles.inputGroup}>
        <PasswordInput
          ref={newPasswordInputRef}
          label="New Password"
          required
          placeholder="Enter at least 10 characters"
          value={newPassword}
          onChangeText={(val) => {
            setNewPassword(val);
            clearFieldError('newPassword');
          }}
          error={fieldErrors.newPassword}
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => confirmPasswordInputRef.current?.focus()}
        />
      </View>

      <View style={styles.inputGroup}>
        <PasswordInput
          ref={confirmPasswordInputRef}
          label="Confirm New Password"
          required
          placeholder="Re-type new password"
          value={confirmPassword}
          onChangeText={(val) => {
            setConfirmPassword(val);
            clearFieldError('confirmPassword');
          }}
          error={fieldErrors.confirmPassword}
          returnKeyType="done"
          onSubmitEditing={handleSubmit}
        />
      </View>
    </FormBottomSheet>
  );
}

const styles = StyleSheet.create({
  inputGroup: {
    marginBottom: 14,
  },
});
