import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Keyboard } from 'react-native';
import { FormBottomSheet } from '../common/FormBottomSheet';
import { TextInput } from '../form/index';
import {
  editProfileFormSchema,
  getZodFieldErrors,
  type EditProfileFormValues,
} from '../../validation/index';
import type { UserProfile } from '../../types/index';
import type { UpdateProfilePayload } from '../../api/user.api';

interface EditProfileModalProps {
  visible: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onSubmit: (payload: UpdateProfilePayload) => Promise<UserProfile>;
  onSuccess: (updated: UserProfile) => void;
}

export function EditProfileModal({
  visible,
  profile,
  onClose,
  onSubmit,
  onSuccess,
}: EditProfileModalProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [email, setEmail] = useState(profile?.email ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Field errors & general API error
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof EditProfileFormValues | string, string>>>({});
  const [apiErrorMessage, setApiErrorMessage] = useState<string | null>(null);

  const displayNameInputRef = useRef<any>(null);
  const emailInputRef = useRef<any>(null);

  useEffect(() => {
    if (visible && profile) {
      setDisplayName(profile.displayName ?? '');
      setEmail(profile.email ?? '');
      setFieldErrors({});
      setApiErrorMessage(null);
    }
  }, [visible, profile]);

  const isDirty =
    Boolean(profile) &&
    (displayName.trim() !== (profile?.displayName ?? '').trim() ||
      email.trim() !== (profile?.email ?? '').trim());

  const handleClose = () => {
    Keyboard.dismiss();
    setFieldErrors({});
    setApiErrorMessage(null);
    onClose();
  };

  const clearFieldError = (field: keyof EditProfileFormValues) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSubmit = async () => {
    if (!profile) return;
    setApiErrorMessage(null);

    // 1. Mandatory client-side Zod validation
    const validationResult = editProfileFormSchema.safeParse({
      displayName,
      email: email.trim() || undefined,
    });

    if (!validationResult.success) {
      const errors = getZodFieldErrors<EditProfileFormValues>(validationResult.error);
      setFieldErrors(errors);
      if (errors.displayName) {
        displayNameInputRef.current?.focus();
      } else if (errors.email) {
        emailInputRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const payload: UpdateProfilePayload = {
        displayName: validationResult.data.displayName,
        email: validationResult.data.email,
      };

      const updated = await onSubmit(payload);
      handleClose();
      onSuccess(updated);
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to update profile';
      if (err.response?.status === 409 || msg.toLowerCase().includes('email')) {
        setFieldErrors((prev) => ({ ...prev, email: msg }));
        emailInputRef.current?.focus();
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
      title="Edit Profile"
      subtitle={`Account username: @${profile?.username ?? ''}`}
      onSubmit={handleSubmit}
      submitLabel={isDirty ? 'Save Changes' : 'No Changes'}
      submitDisabled={!isDirty}
      isSubmitting={isSubmitting}
      errorMessage={apiErrorMessage}
      keyboardShouldPersistTaps="always"
    >
      {/* Display Name */}
      <View style={styles.inputGroup}>
        <TextInput
          ref={displayNameInputRef}
          label="Display Name"
          required
          placeholder="Your full name"
          value={displayName}
          onChangeText={(val) => {
            setDisplayName(val);
            clearFieldError('displayName');
          }}
          error={fieldErrors.displayName}
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => emailInputRef.current?.focus()}
        />
      </View>

      {/* Email Address */}
      <View style={styles.inputGroup}>
        <TextInput
          ref={emailInputRef}
          label="Email Address"
          placeholder="you@company.com"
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
