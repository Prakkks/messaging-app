import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Keyboard } from 'react-native';
import { FormBottomSheet } from '../common/FormBottomSheet';
import { TextInput, PasswordInput, TextArea } from '../form/index';
import {
  createCustomerFormSchema,
  getZodFieldErrors,
  type CreateCustomerFormValues,
} from '../../validation/index';
import type { CreateCustomerPayload, CustomerItem } from '../../types/index';

interface CreateCustomerModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateCustomerPayload) => Promise<CustomerItem>;
  onSuccess: (customer: CustomerItem) => void;
}

export function CreateCustomerModal({
  visible,
  onClose,
  onSubmit,
  onSuccess,
}: CreateCustomerModalProps) {
  const [name, setName] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Field errors & general API error
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof CreateCustomerFormValues | string, string>>>({});
  const [apiErrorMessage, setApiErrorMessage] = useState<string | null>(null);

  // Input refs for smooth navigation between fields
  const nameInputRef = useRef<any>(null);
  const customerIdInputRef = useRef<any>(null);
  const passwordInputRef = useRef<any>(null);
  const emailInputRef = useRef<any>(null);
  const adminNotesInputRef = useRef<any>(null);

  useEffect(() => {
    if (!visible) {
      resetForm();
    }
  }, [visible]);

  const resetForm = () => {
    setName('');
    setCustomerId('');
    setPassword('');
    setEmail('');
    setAdminNotes('');
    setFieldErrors({});
    setApiErrorMessage(null);
  };

  const handleClose = () => {
    Keyboard.dismiss();
    resetForm();
    onClose();
  };

  const clearFieldError = (field: keyof CreateCustomerFormValues) => {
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

    // 1. Client-side Zod Validation
    const validationResult = createCustomerFormSchema.safeParse({
      name,
      customerId: customerId.trim() || undefined,
      password,
      email: email.trim() || undefined,
      adminNotes: adminNotes.trim() || undefined,
    });

    if (!validationResult.success) {
      const errors = getZodFieldErrors<CreateCustomerFormValues>(validationResult.error);
      setFieldErrors(errors);
      // Keep keyboard open and focus the first invalid field
      if (errors.name) {
        nameInputRef.current?.focus();
      } else if (errors.customerId) {
        customerIdInputRef.current?.focus();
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
      const payload: CreateCustomerPayload = {
        name: validationResult.data.name,
        customerId: validationResult.data.customerId,
        password: validationResult.data.password,
        email: validationResult.data.email,
        adminNotes: validationResult.data.adminNotes,
      };

      const customer = await onSubmit(payload);
      handleClose();
      onSuccess(customer);
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to create customer';
      const lower = msg.toLowerCase();
      const serverField = err.response?.data?.field;

      if (serverField === 'email' || lower.includes('email')) {
        setFieldErrors((prev) => ({ ...prev, email: msg }));
        emailInputRef.current?.focus();
      } else if (serverField === 'customerId' || lower.includes('customer id') || lower.includes('customerid')) {
        setFieldErrors((prev) => ({ ...prev, customerId: msg }));
        customerIdInputRef.current?.focus();
      } else if (serverField === 'username' || lower.includes('username')) {
        setFieldErrors((prev) => ({ ...prev, customerId: msg }));
        customerIdInputRef.current?.focus();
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
      title="Add New Customer"
      subtitle="Provision account & support conversation"
      onSubmit={handleSubmit}
      submitLabel="Create Customer"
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
          placeholder="e.g. Acme Corp or Jane Doe"
          value={name}
          onChangeText={(val) => {
            setName(val);
            clearFieldError('name');
          }}
          error={fieldErrors.name}
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => customerIdInputRef.current?.focus()}
        />
      </View>

      {/* Customer ID */}
      <View style={styles.inputGroup}>
        <TextInput
          ref={customerIdInputRef}
          label="Customer ID (Optional)"
          placeholder="Leave blank for auto-generate (e.g. CUST-9012)"
          value={customerId}
          onChangeText={(val) => {
            setCustomerId(val);
            clearFieldError('customerId');
          }}
          error={fieldErrors.customerId}
          autoCapitalize="characters"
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
          label="Email Address (Optional)"
          placeholder="customer@example.com"
          keyboardType="email-address"
          value={email}
          onChangeText={(val) => {
            setEmail(val);
            clearFieldError('email');
          }}
          error={fieldErrors.email}
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => adminNotesInputRef.current?.focus()}
        />
      </View>

      {/* Admin Notes */}
      <View style={styles.inputGroup}>
        <TextArea
          ref={adminNotesInputRef}
          label="Admin Notes (Internal only)"
          placeholder="Notes on client tier, contract, or SLA..."
          numberOfLines={3}
          value={adminNotes}
          onChangeText={(val) => {
            setAdminNotes(val);
            clearFieldError('adminNotes');
          }}
          error={fieldErrors.adminNotes}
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
