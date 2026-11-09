import React, { useState } from 'react';
import { ScrollView, View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Path-alias imports — no deep relative paths
import { useTheme } from '@theme';
import { useToast } from '@components/common/Toast';
import {
  PrimaryButton,
  SecondaryButton,
  OutlineButton,
  IconButton,
  TextButton,
} from '@components/buttons/index';
import {
  TextInput,
  PasswordInput,
  SearchInput,
  TextArea,
  Checkbox,
  RadioButton,
  AppSwitch,
  Dropdown,
} from '@components/form/index';
import {
  Avatar,
  Badge,
  Card,
  Divider,
  LoadingIndicator,
  EmptyState,
  ConfirmationModal,
} from '@components/common/index';

// ── Helpers ────────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors, typography, spacing } = useTheme();
  return (
    <View style={{ marginBottom: spacing[8] }}>
      <Text
        style={{
          color: colors.primary.default,
          fontSize: typography.fontSize.xs,
          fontFamily: typography.fontFamily.bold,
          letterSpacing: 1.5,
          marginBottom: spacing[3],
        }}
      >
        {title.toUpperCase()}
      </Text>
      {children}
    </View>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

// ── Screen ────────────────────────────────────────────────────────────────

export default function ComponentPreview() {
  const { colors, spacing, typography } = useTheme();
  const toast = useToast();

  const [text, setText] = useState('');
  const [password, setPassword] = useState('');
  const [search, setSearch] = useState('');
  const [area, setArea] = useState('');
  const [checked, setChecked] = useState(false);
  const [radio, setRadio] = useState('a');
  const [switched, setSwitched] = useState(false);
  const [dropdown, setDropdown] = useState<string | undefined>();
  const [modalVisible, setModalVisible] = useState(false);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background.primary }}>
      <ScrollView
        contentContainerStyle={{ padding: spacing[4] }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
      >
        {/* Header */}
        <Text
          style={{
            color: colors.text.primary,
            fontSize: typography.fontSize['2xl'],
            fontFamily: typography.fontFamily.bold,
            marginBottom: spacing[2],
          }}
        >
          Component Preview
        </Text>
        <Text
          style={{
            color: colors.text.muted,
            fontSize: typography.fontSize.sm,
            fontFamily: typography.fontFamily.regular,
            marginBottom: spacing[8],
          }}
        >
          Design system verification screen.
        </Text>

        {/* Buttons */}
        <Section title="Buttons">
          <View style={{ gap: spacing[3] }}>
            <PrimaryButton
              title="Primary Button"
              onPress={() => toast.show({ message: 'Primary pressed!', type: 'success' })}
            />
            <SecondaryButton
              title="Secondary Button"
              onPress={() => toast.show({ message: 'Secondary pressed!', type: 'info' })}
            />
            <OutlineButton
              title="Outline Button"
              onPress={() => toast.show({ message: 'Outline pressed!' })}
            />
            <PrimaryButton title="Loading State" loading />
            <PrimaryButton title="Disabled State" disabled />
            <Row>
              <IconButton
                icon="heart-outline"
                onPress={() => toast.show({ type: 'error', message: 'Liked!' })}
              />
              <IconButton icon="share-outline" variant="outline" />
              <IconButton icon="trash-outline" variant="filled" />
            </Row>
            <Row>
              <TextButton title="Forgot password?" onPress={() => {}} />
              <TextButton title="Sign up" />
            </Row>
            <Row>
              <PrimaryButton title="Sm" size="sm" onPress={() => {}} />
              <PrimaryButton title="Md" size="md" onPress={() => {}} />
              <PrimaryButton title="Lg" size="lg" onPress={() => {}} />
            </Row>
          </View>
        </Section>

        <Divider />

        {/* Form */}
        <Section title="Form Components">
          <View style={{ gap: spacing[4] }}>
            <TextInput
              label="Full name"
              placeholder="John Doe"
              value={text}
              onChangeText={setText}
              hint="As shown on your ID"
            />
            <TextInput
              label="Email (error state)"
              placeholder="you@example.com"
              value=""
              error="Please enter a valid email"
            />
            <PasswordInput
              label="Password"
              placeholder="Enter password"
              value={password}
              onChangeText={setPassword}
            />
            <SearchInput
              placeholder="Search…"
              value={search}
              onChangeText={setSearch}
              onClear={() => setSearch('')}
            />
            <TextArea
              label="Bio"
              placeholder="Tell us about yourself…"
              value={area}
              onChangeText={setArea}
              maxLength={200}
              showCharCount
            />
            <Checkbox
              label="I agree to the Terms of Service"
              checked={checked}
              onToggle={setChecked}
            />
            <View style={{ gap: spacing[2] }}>
              <RadioButton
                label="Option A"
                value="a"
                selected={radio === 'a'}
                onSelect={() => setRadio('a')}
              />
              <RadioButton
                label="Option B"
                value="b"
                selected={radio === 'b'}
                onSelect={() => setRadio('b')}
              />
            </View>
            <AppSwitch
              label="Enable notifications"
              value={switched}
              onValueChange={setSwitched}
            />
            <Dropdown
              label="Country"
              placeholder="Select a country…"
              options={[
                { label: 'Nepal', value: 'np' },
                { label: 'India', value: 'in' },
                { label: 'United States', value: 'us' },
                { label: 'United Kingdom', value: 'uk' },
              ]}
              value={dropdown}
              onSelect={(o) => setDropdown(o.value)}
            />
          </View>
        </Section>

        <Divider />

        {/* Avatars */}
        <Section title="Avatars">
          <Row>
            {(['xs', 'sm', 'md', 'lg', 'xl'] as const).map((s) => (
              <Avatar key={s} size={s} initials="TK" online={s === 'lg'} />
            ))}
          </Row>
          <View style={{ height: spacing[3] }} />
          <Avatar size="lg" uri="https://i.pravatar.cc/150?img=12" online />
        </Section>

        {/* Badges */}
        <Section title="Badges">
          <Row>
            <Badge label="Success" variant="success" />
            <Badge label="Error" variant="error" />
            <Badge label="Warning" variant="warning" />
            <Badge label="Info" variant="info" />
            <Badge label="Neutral" variant="neutral" />
          </Row>
        </Section>

        {/* Cards */}
        <Section title="Cards">
          <Card style={{ marginBottom: spacing[3] }}>
            <Text style={{ color: colors.text.primary, fontFamily: typography.fontFamily.semiBold }}>
              Static Card
            </Text>
            <Text style={{ color: colors.text.muted, marginTop: spacing[1] }}>
              No press handler.
            </Text>
          </Card>
          <Card onPress={() => toast.show({ message: 'Card tapped!', type: 'info' })}>
            <Text style={{ color: colors.text.primary, fontFamily: typography.fontFamily.semiBold }}>
              Pressable Card
            </Text>
            <Text style={{ color: colors.text.muted, marginTop: spacing[1] }}>
              Tap to trigger a toast.
            </Text>
          </Card>
        </Section>

        {/* Dividers */}
        <Section title="Dividers">
          <Divider />
          <Divider label="or" />
        </Section>

        {/* Loading */}
        <Section title="Loading">
          <LoadingIndicator size="large" label="Fetching data…" />
        </Section>

        {/* Empty state */}
        <Section title="Empty State">
          <Card padding={false} style={{ overflow: 'hidden', minHeight: 220 }}>
            <EmptyState
              icon="chatbubbles-outline"
              title="No messages yet"
              description="Start a conversation to see messages here."
              action={{ label: 'New Message', onPress: () => {} }}
            />
          </Card>
        </Section>

        {/* Toast */}
        <Section title="Toast">
          <View style={{ gap: spacing[3] }}>
            {(['success', 'error', 'warning', 'info'] as const).map((t) => (
              <OutlineButton
                key={t}
                title={`Show ${t} toast`}
                onPress={() =>
                  toast.show({ message: `This is a ${t} toast notification.`, type: t })
                }
              />
            ))}
          </View>
        </Section>

        {/* Modal */}
        <Section title="Modal">
          <View style={{ gap: spacing[3] }}>
            <PrimaryButton
              title="Show Confirmation Modal"
              onPress={() => setModalVisible(true)}
            />
            <OutlineButton
              title="Show Destructive Modal"
              onPress={() => setModalVisible(true)}
            />
          </View>
        </Section>

        <View style={{ height: spacing[12] }} />
      </ScrollView>

      <ConfirmationModal
        visible={modalVisible}
        title="Delete item?"
        message="This action cannot be undone. Are you sure you want to permanently delete this item?"
        confirmLabel="Delete"
        cancelLabel="Keep it"
        destructive
        onConfirm={() => {
          setModalVisible(false);
          toast.show({ message: 'Item deleted.', type: 'error' });
        }}
        onCancel={() => setModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
});
