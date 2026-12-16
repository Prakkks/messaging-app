import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Keyboard } from 'react-native';
import { FormBottomSheet } from '../common/FormBottomSheet';
import { PasswordInput } from '../form/index';
import {
  changePasswordFormSchema,
  getZodFieldErrors,
  type ChangePasswordFormValues,
} from '../../validation/index';

interface ChangePasswordModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (oldPass: string, newPass: string) => Promise<void>;
  onSuccess: () => void;
}

export function ChangePasswordModal({
  visible,
  onClose,
  onSubmit,
  onSuccess,
}: ChangePasswordModalProps) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Field errors & general API error
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof ChangePasswordFormValues | string, string>>>({});
  const [apiErrorMessage, setApiErrorMessage] = useState<string | null>(null);

  const oldPasswordInputRef = useRef<any>(null);
  const newPasswordInputRef = useRef<any>(null);
  const confirmPasswordInputRef = useRef<any>(null);

  useEffect(() => {
    if (!visible) {
      resetForm();
    }
  }, [visible]);

  const resetForm = () => {
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setFieldErrors({});
    setApiErrorMessage(null);
  };

  const handleClose = () => {
    Keyboard.dismiss();
    resetForm();
    onClose();
  };

  const clearFieldError = (field: keyof ChangePasswordFormValues) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSubmit = async () => {
    setApiErrorMessage(null);

    // 1. Mandatory client-side Zod validation
    const validationResult = changePasswordFormSchema.safeParse({
      oldPassword,
      newPassword,
      confirmPassword,
    });

    if (!validationResult.success) {
      const errors = getZodFieldErrors<ChangePasswordFormValues>(validationResult.error);
      setFieldErrors(errors);
      if (errors.oldPassword) {
        oldPasswordInputRef.current?.focus();
      } else if (errors.newPassword) {
        newPasswordInputRef.current?.focus();
      } else if (errors.confirmPassword) {
        confirmPasswordInputRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      await onSubmit(validationResult.data.oldPassword, validationResult.data.newPassword);
      handleClose();
      onSuccess();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to change password';
      if (msg.toLowerCase().includes('current password')) {
        setFieldErrors((prev) => ({ ...prev, oldPassword: msg }));
        oldPasswordInputRef.current?.focus();
      } else {
        setApiErrorMessage(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormBottomSheet
      visible={visible}
      onClose={handleClose}
      title="Change Password"
      subtitle="Update your authentication credentials"
      onSubmit={handleSubmit}
      submitLabel="Update Password"
      isSubmitting={isSubmitting}
      errorMessage={apiErrorMessage}
      keyboardShouldPersistTaps="always"
    >
      {/* Current Password with Eye Toggle */}
      <View style={styles.inputGroup}>
        <PasswordInput
          ref={oldPasswordInputRef}
          label="Current Password"
          required
          placeholder="Enter existing password"
          value={oldPassword}
          onChangeText={(val) => {
            setOldPassword(val);
            clearFieldError('oldPassword');
          }}
          error={fieldErrors.oldPassword}
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => newPasswordInputRef.current?.focus()}
        />
      </View>

      {/* New Password with Eye Toggle */}
      <View style={styles.inputGroup}>
        <PasswordInput
          ref={newPasswordInputRef}
          label="New Password"
          required
          placeholder="Minimum 10 characters"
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

      {/* Confirm Password with Eye Toggle */}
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
