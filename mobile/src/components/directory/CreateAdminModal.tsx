import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Keyboard } from 'react-native';
import { FormBottomSheet } from '../common/FormBottomSheet';
import { TextInput, PasswordInput } from '../form/index';
import {
  createAdminFormSchema,
  getZodFieldErrors,
  type CreateAdminFormValues,
} from '../../validation/index';
import type { CreateAdminPayload, AdminItem } from '../../types/index';

interface CreateAdminModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateAdminPayload) => Promise<AdminItem>;
  onSuccess: (admin: AdminItem) => void;
}

export function CreateAdminModal({
  visible,
  onClose,
  onSubmit,
  onSuccess,
}: CreateAdminModalProps) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Field errors & general API error
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof CreateAdminFormValues | string, string>>>({});
  const [apiErrorMessage, setApiErrorMessage] = useState<string | null>(null);

  // Input refs for smooth navigation between fields
  const nameInputRef = useRef<any>(null);
  const usernameInputRef = useRef<any>(null);
  const passwordInputRef = useRef<any>(null);
  const emailInputRef = useRef<any>(null);

  useEffect(() => {
    if (!visible) {
      resetForm();
    }
  }, [visible]);

  const resetForm = () => {
    setName('');
    setUsername('');
    setPassword('');
    setEmail('');
    setFieldErrors({});
    setApiErrorMessage(null);
  };

  const handleClose = () => {
    Keyboard.dismiss();
    resetForm();
    onClose();
  };

  const clearFieldError = (field: keyof CreateAdminFormValues) => {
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

    // 1. Mandatory client-side Zod Validation
    const validationResult = createAdminFormSchema.safeParse({
      name,
      username,
      password,
      email: email.trim() || undefined,
    });

    if (!validationResult.success) {
      const errors = getZodFieldErrors<CreateAdminFormValues>(validationResult.error);
      setFieldErrors(errors);
      // Keep keyboard open and focus the first invalid field
      if (errors.name) {
        nameInputRef.current?.focus();
      } else if (errors.username) {
        usernameInputRef.current?.focus();
      } else if (errors.password) {
        passwordInputRef.current?.focus();
      } else if (errors.email) {
        emailInputRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const payload: CreateAdminPayload = {
        name: validationResult.data.name,
        username: validationResult.data.username,
        password: validationResult.data.password,
        email: validationResult.data.email,
      };

      const admin = await onSubmit(payload);
      handleClose();
      onSuccess(admin);
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to create admin';
      const lower = msg.toLowerCase();
      const serverField = err.response?.data?.field;

      if (serverField === 'email' || lower.includes('email')) {
        setFieldErrors((prev) => ({ ...prev, email: msg }));
        emailInputRef.current?.focus();
      } else if (serverField === 'username' || lower.includes('username')) {
        setFieldErrors((prev) => ({ ...prev, username: msg }));
        usernameInputRef.current?.focus();
      } else if (serverField === 'name' || lower.includes('name')) {
        setFieldErrors((prev) => ({ ...prev, name: msg }));
        nameInputRef.current?.focus();
      } else if (serverField === 'password' || lower.includes('password')) {
        setFieldErrors((prev) => ({ ...prev, password: msg }));
        passwordInputRef.current?.focus();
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
      title="Add New Admin"
      subtitle="Grant operational access to customer management"
      onSubmit={handleSubmit}
      submitLabel="Create Admin"
      isSubmitting={isSubmitting}
      errorMessage={apiErrorMessage}
      keyboardShouldPersistTaps="always"
    >
      {/* Full Name */}
      <View style={styles.inputGroup}>
        <TextInput
          ref={nameInputRef}
          label="Full Name"
          required
          placeholder="e.g. Jane Doe"
          value={name}
          onChangeText={(val) => {
            setName(val);
            clearFieldError('name');
          }}
          error={fieldErrors.name}
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => usernameInputRef.current?.focus()}
        />
      </View>

      {/* Username */}
      <View style={styles.inputGroup}>
        <TextInput
          ref={usernameInputRef}
          label="Username"
          required
          placeholder="e.g. ops_jane"
          autoCapitalize="none"
          value={username}
          onChangeText={(val) => {
            setUsername(val);
            clearFieldError('username');
          }}
          error={fieldErrors.username}
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => passwordInputRef.current?.focus()}
        />
      </View>

      {/* Password with Eye Toggle */}
      <View style={styles.inputGroup}>
        <PasswordInput
          ref={passwordInputRef}
          label="Initial Password"
          required
          placeholder="Minimum 10 characters"
          value={password}
          onChangeText={(val) => {
            setPassword(val);
            clearFieldError('password');
          }}
          error={fieldErrors.password}
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => emailInputRef.current?.focus()}
        />
      </View>

      {/* Email */}
      <View style={styles.inputGroup}>
        <TextInput
          ref={emailInputRef}
          label="Work Email (Optional)"
          placeholder="admin@company.com"
          keyboardType="email-address"
          value={email}
          onChangeText={(val) => {
            setEmail(val);
            clearFieldError('email');
          }}
          error={fieldErrors.email}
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
