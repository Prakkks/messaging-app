import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  BackHandler,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { useTheme } from '../../src/theme/index';
import { useAuthStore } from '../../src/store/auth.store';
import { useToast } from '../../src/components/common/Toast';
import {
  fetchCompanyInfoApi,
  updateCompanyInfoApi,
  type CompanyInfoData,
} from '../../src/api/company.api';
import type { AnnouncementItem, OfferItem } from '../../src/types/app.types';

export default function SuperAdminCompanySettingsScreen() {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const isDark = mode === 'dark';
  const initData = useAuthStore((s) => s.initData);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Form State
  const [companyName, setCompanyName] = useState('');
  const [supportDisplayName, setSupportDisplayName] = useState('');
  const [description, setDescription] = useState('');
  const [supportHours, setSupportHours] = useState('');
  const [hotline, setHotline] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [facebook, setFacebook] = useState('');
  const [instagram, setInstagram] = useState('');
  const [tiktok, setTiktok] = useState('');
  const [telegram, setTelegram] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [offers, setOffers] = useState<OfferItem[]>([]);

  // Track initial snapshot for dirty state checking (avoid redundant backend PATCH)
  const initialSnapshotRef = useRef<string>('');

  const serializeForm = (data: {
    companyName: string;
    supportDisplayName: string;
    description: string;
    supportHours: string;
    hotline: string;
    email: string;
    website: string;
    facebook: string;
    instagram: string;
    tiktok: string;
    telegram: string;
    whatsapp: string;
    address: string;
    announcements: AnnouncementItem[];
    offers: OfferItem[];
  }) => {
    return JSON.stringify({
      companyName: (data.companyName || '').trim(),
      supportDisplayName: (data.supportDisplayName || '').trim(),
      description: (data.description || '').trim(),
      supportHours: (data.supportHours || '').trim(),
      hotline: (data.hotline || '').trim(),
      email: (data.email || '').trim(),
      website: (data.website || '').trim(),
      facebook: (data.facebook || '').trim(),
      instagram: (data.instagram || '').trim(),
      tiktok: (data.tiktok || '').trim(),
      telegram: (data.telegram || '').trim(),
      whatsapp: (data.whatsapp || '').trim(),
      address: (data.address || '').trim(),
      announcements: (data.announcements || []).map((a) => ({
        id: String(a.id || ''),
        title: (a.title || '').trim(),
        date: (a.date || '').trim(),
        content: (a.content || '').trim(),
        tag: (a.tag || 'Notice').trim(),
      })),
      offers: (data.offers || []).map((o) => ({
        id: String(o.id || ''),
        title: (o.title || '').trim(),
        benefit: (o.benefit || '').trim(),
        badge: (o.badge || 'Special').trim(),
      })),
    });
  };

  const hasChanges = useMemo(() => {
    if (isLoading || !initialSnapshotRef.current) return false;
    const currentSnapshot = serializeForm({
      companyName,
      supportDisplayName,
      description,
      supportHours,
      hotline,
      email,
      website,
      facebook,
      instagram,
      tiktok,
      telegram,
      whatsapp,
      address,
      announcements,
      offers,
    });
    return currentSnapshot !== initialSnapshotRef.current;
  }, [
    isLoading,
    companyName,
    supportDisplayName,
    description,
    supportHours,
    hotline,
    email,
    website,
    facebook,
    instagram,
    tiktok,
    telegram,
    whatsapp,
    address,
    announcements,
    offers,
  ]);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setIsLoading(true);
    try {
      const data = await fetchCompanyInfoApi();
      if (data) {
        const nextState = {
          companyName: data.companyName || '',
          supportDisplayName: data.supportDisplayName || '',
          description: data.description || '',
          supportHours: data.supportHours || '',
          hotline: data.hotline || '',
          email: data.email || '',
          website: data.website || '',
          facebook: data.facebook || '',
          instagram: data.instagram || (data as any).insta || '',
          tiktok: data.tiktok || '',
          telegram: data.telegram || '',
          whatsapp: data.whatsapp || '',
          address: data.address || (data as any).office || '',
          announcements: Array.isArray(data.announcements) ? data.announcements : [],
          offers: Array.isArray(data.offers) ? data.offers : [],
        };
        setCompanyName(nextState.companyName);
        setSupportDisplayName(nextState.supportDisplayName);
        setDescription(nextState.description);
        setSupportHours(nextState.supportHours);
        setHotline(nextState.hotline);
        setEmail(nextState.email);
        setWebsite(nextState.website);
        setFacebook(nextState.facebook);
        setInstagram(nextState.instagram);
        setTiktok(nextState.tiktok);
        setTelegram(nextState.telegram);
        setWhatsapp(nextState.whatsapp);
        setAddress(nextState.address);
        setAnnouncements(nextState.announcements);
        setOffers(nextState.offers);
        initialSnapshotRef.current = serializeForm(nextState);
      }
    } catch {
      // Fallback to initData if offline or network hiccup
      if (initData?.appConfig) {
        const nextState = {
          companyName: initData.appConfig.companyName || '',
          supportDisplayName: initData.appConfig.supportDisplayName || '',
          description: initData.appConfig.description || '',
          supportHours: initData.appConfig.supportHours || '',
          hotline: initData.appConfig.hotline || '',
          email: initData.appConfig.email || '',
          website: initData.appConfig.website || '',
          facebook: initData.appConfig.facebook || '',
          instagram: (initData.appConfig as any).instagram || (initData.appConfig as any).insta || '',
          tiktok: (initData.appConfig as any).tiktok || '',
          telegram: (initData.appConfig as any).telegram || '',
          whatsapp: (initData.appConfig as any).whatsapp || '',
          address: initData.appConfig.address || (initData.appConfig as any).office || '',
          announcements: initData.appConfig.announcements || [],
          offers: initData.appConfig.offers || [],
        };
        setCompanyName(nextState.companyName);
        setSupportDisplayName(nextState.supportDisplayName);
        setDescription(nextState.description);
        setSupportHours(nextState.supportHours);
        setHotline(nextState.hotline);
        setEmail(nextState.email);
        setWebsite(nextState.website);
        setFacebook(nextState.facebook);
        setInstagram(nextState.instagram);
        setTiktok(nextState.tiktok);
        setTelegram(nextState.telegram);
        setWhatsapp(nextState.whatsapp);
        setAddress(nextState.address);
        setAnnouncements(nextState.announcements);
        setOffers(nextState.offers);
        initialSnapshotRef.current = serializeForm(nextState);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const payload: Partial<CompanyInfoData> = {
        companyName: companyName.trim() || undefined,
        supportDisplayName: supportDisplayName.trim() || undefined,
        description: description.trim(),
        supportHours: supportHours.trim(),
        hotline: hotline.trim(),
        email: email.trim(),
        website: website.trim(),
        facebook: facebook.trim(),
        instagram: instagram.trim(),
        insta: instagram.trim(),
        tiktok: tiktok.trim(),
        telegram: telegram.trim(),
        whatsapp: whatsapp.trim(),
        address: address.trim(),
        office: address.trim(),
        announcements,
        offers,
      };

      const updated = await updateCompanyInfoApi(payload);
      toast.show({
        message: 'Provider settings updated successfully!',
        type: 'success',
      });

      const nextSavedState = {
        companyName: (updated.companyName || companyName).trim(),
        supportDisplayName: (updated.supportDisplayName || supportDisplayName).trim(),
        description: (updated.description ?? description).trim(),
        supportHours: (updated.supportHours ?? supportHours).trim(),
        hotline: (updated.hotline ?? hotline).trim(),
        email: (updated.email ?? email).trim(),
        website: (updated.website ?? website).trim(),
        facebook: (updated.facebook ?? facebook).trim(),
        instagram: (updated.instagram ?? instagram).trim(),
        tiktok: (updated.tiktok ?? tiktok).trim(),
        telegram: (updated.telegram ?? telegram).trim(),
        whatsapp: (updated.whatsapp ?? whatsapp).trim(),
        address: (updated.address ?? address).trim(),
        announcements: Array.isArray(updated.announcements) ? updated.announcements : announcements,
        offers: Array.isArray(updated.offers) ? updated.offers : offers,
      };

      setCompanyName(nextSavedState.companyName);
      setSupportDisplayName(nextSavedState.supportDisplayName);
      setDescription(nextSavedState.description);
      setSupportHours(nextSavedState.supportHours);
      setHotline(nextSavedState.hotline);
      setEmail(nextSavedState.email);
      setWebsite(nextSavedState.website);
      setFacebook(nextSavedState.facebook);
      setInstagram(nextSavedState.instagram);
      setTiktok(nextSavedState.tiktok);
      setTelegram(nextSavedState.telegram);
      setWhatsapp(nextSavedState.whatsapp);
      setAddress(nextSavedState.address);
      setAnnouncements(nextSavedState.announcements);
      setOffers(nextSavedState.offers);

      // Update snapshot so Save button hides until new edits occur
      initialSnapshotRef.current = serializeForm(nextSavedState);
      // Sync local authStore appConfig
      if (initData) {
        useAuthStore.setState({
          initData: {
            ...initData,
            appConfig: {
              ...initData.appConfig,
              companyName: updated.companyName || companyName,
              supportDisplayName: updated.supportDisplayName || supportDisplayName,
              description: updated.description ?? description,
              supportHours: updated.supportHours ?? supportHours,
              hotline: updated.hotline ?? hotline,
              email: updated.email ?? email,
              website: updated.website ?? website,
              facebook: updated.facebook ?? facebook,
              instagram: updated.instagram ?? instagram,
              tiktok: updated.tiktok ?? tiktok,
              telegram: updated.telegram ?? telegram,
              whatsapp: updated.whatsapp ?? whatsapp,
              address: updated.address ?? address,
              announcements: updated.announcements || announcements,
              offers: updated.offers || offers,
            },
          },
        });
      }
    } catch (err: any) {
      // Optimistic fallback: persist locally so user never loses inputs even if offline
      const nextSavedState = {
        companyName: companyName.trim(),
        supportDisplayName: supportDisplayName.trim(),
        description: description.trim(),
        supportHours: supportHours.trim(),
        hotline: hotline.trim(),
        email: email.trim(),
        website: website.trim(),
        facebook: facebook.trim(),
        instagram: instagram.trim(),
        tiktok: tiktok.trim(),
        telegram: telegram.trim(),
        whatsapp: whatsapp.trim(),
        address: address.trim(),
        announcements,
        offers,
      };
      initialSnapshotRef.current = serializeForm(nextSavedState);
      if (initData) {
        useAuthStore.setState({
          initData: {
            ...initData,
            appConfig: {
              ...initData.appConfig,
              ...nextSavedState,
            },
          },
        });
      }
      toast.show({
        message: 'Saved to local storage! (Server sync error: ' + (err?.response?.data?.message || err?.message || 'Offline') + ')',
        type: 'info',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Announcements CRUD
  const handleAddAnnouncement = () => {
    const newItem: AnnouncementItem = {
      id: `ann-${Date.now()}`,
      title: 'New Announcement',
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      content: '',
      tag: 'Update',
    };
    setAnnouncements((prev) => [newItem, ...prev]);
    toast.show({
      message: 'Notice added. Tap Save to apply changes.',
      type: 'info',
    });
  };

  const handleUpdateAnnouncement = (id: string, field: keyof AnnouncementItem, value: string) => {
    setAnnouncements((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  };

  const handleDeleteAnnouncement = (id: string) => {
    Alert.alert(
      'Delete Announcement',
      'Are you sure you want to remove this announcement notice?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => setAnnouncements((prev) => prev.filter((item) => item.id !== id)),
        },
      ]
    );
  };

  // Offers CRUD
  const handleAddOffer = () => {
    const newOffer: OfferItem = {
      id: `off-${Date.now()}`,
      title: 'Special Offer',
      benefit: 'Offer description or discount details',
      badge: 'Promo',
    };
    setOffers((prev) => [newOffer, ...prev]);
    toast.show({
      message: 'Special offer added. Tap Save to apply changes.',
      type: 'info',
    });
  };

  const handleUpdateOffer = (id: string, field: keyof OfferItem, value: string) => {
    setOffers((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  };

  const handleDeleteOffer = (id: string) => {
    Alert.alert(
      'Delete Offer',
      'Are you sure you want to remove this special offer?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => setOffers((prev) => prev.filter((item) => item.id !== id)),
        },
      ]
    );
  };

  const handleBack = useCallback(() => {
    if (hasChanges) {
      Alert.alert(
        'Unsaved Changes',
        'You have unsaved changes. Are you sure you want to discard them and go back?',
        [
          { text: 'Keep Editing', style: 'cancel' },
          {
            text: 'Discard & Go Back',
            style: 'destructive',
            onPress: () => router.replace('/(super-admin)/profile' as any),
          },
        ]
      );
      return;
    }
    // Return specifically to the Profile / Settings tab in Super Admin portal
    router.replace('/(super-admin)/profile' as any);
  }, [hasChanges, router]);

  useEffect(() => {
    const onBackPress = () => {
      handleBack();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [handleBack]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background.primary }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        {/* Header */}
        <View
          style={[
            styles.headerRow,
            {
              borderBottomColor: colors.border.default,
              backgroundColor: colors.background.card,
            },
          ]}
        >
          <Pressable
            onPress={handleBack}
            hitSlop={8}
            style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name="arrow-back" size={22} color={colors.text.primary} />
          </Pressable>

          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text
              style={[
                styles.headerTitle,
                { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
              ]}
            >
              Provider Settings
            </Text>
            <Text
              style={[
                styles.headerSubtitle,
                { color: colors.text.muted, fontFamily: typography.fontFamily.regular },
              ]}
            >
              Manage company profile, notices & customer offers
            </Text>
          </View>

          {hasChanges && (
            <Pressable
              onPress={handleSave}
              disabled={isSaving}
              style={({ pressed }) => [
                styles.saveBtnHeader,
                {
                  backgroundColor: colors.primary.default,
                  opacity: pressed || isSaving ? 0.7 : 1,
                },
              ]}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color={colors.text.inverse} />
              ) : (
                <Text
                  style={[
                    styles.saveBtnText,
                    {
                      color: colors.text.inverse,
                      fontFamily: typography.fontFamily.semiBold,
                    },
                  ]}
                >
                  Save
                </Text>
              )}
            </Pressable>
          )}
        </View>

        {isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.primary.default} />
            <Text
              style={[
                styles.loadingText,
                { color: colors.text.muted, fontFamily: typography.fontFamily.medium },
              ]}
            >
              Loading provider settings...
            </Text>
          </View>
        ) : (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={{ flex: 1 }}
          >
            <ScrollView
              contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
              keyboardShouldPersistTaps="always"
              showsVerticalScrollIndicator={false}
            >
              {/* Section 1: Provider Identity */}
              <View style={styles.sectionHeaderWrap}>
                <Ionicons name="business" size={16} color={colors.primary.default} />
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
                  ]}
                >
                  Provider Identity
                </Text>
              </View>

              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.background.card,
                    borderColor: colors.border.default,
                    borderRadius: radius.xl,
                  },
                ]}
              >
                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    Company / Provider Name
                  </Text>
                  <TextInput
                    value={companyName}
                    onChangeText={setCompanyName}
                    placeholder="e.g. Nexus Technologies Ltd."
                    placeholderTextColor={colors.text.muted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    Support Display Name
                  </Text>
                  <TextInput
                    value={supportDisplayName}
                    onChangeText={setSupportDisplayName}
                    placeholder="e.g. Customer Support"
                    placeholderTextColor={colors.text.muted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                  <Text style={[styles.fieldHint, { color: colors.text.muted }]}>
                    Name shown to customers as customer care in 1-on-1 chats.
                  </Text>
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    Provider Tagline / Description
                  </Text>
                  <TextInput
                    value={description}
                    onChangeText={setDescription}
                    multiline
                    numberOfLines={3}
                    placeholder="Brief description about your organization"
                    placeholderTextColor={colors.text.muted}
                    style={[
                      styles.input,
                      styles.textArea,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    Operating / Support Hours
                  </Text>
                  <TextInput
                    value={supportHours}
                    onChangeText={setSupportHours}
                    placeholder="e.g. Mon – Sat: 8:00 AM – 9:00 PM EST"
                    placeholderTextColor={colors.text.muted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                </View>
              </View>

              {/* Section 2: Contact Channels */}
              <View style={[styles.sectionHeaderWrap, { marginTop: 24 }]}>
                <Ionicons name="call" size={16} color={colors.primary.default} />
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
                  ]}
                >
                  Contact Channels
                </Text>
              </View>

              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.background.card,
                    borderColor: colors.border.default,
                    borderRadius: radius.xl,
                  },
                ]}
              >
                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    Hotline / Phone
                  </Text>
                  <TextInput
                    value={hotline}
                    onChangeText={setHotline}
                    placeholder="e.g. +1 (800) 555-0199"
                    placeholderTextColor={colors.text.muted}
                    keyboardType="phone-pad"
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    Support Email
                  </Text>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="e.g. support@company.com"
                    placeholderTextColor={colors.text.muted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    Website URL
                  </Text>
                  <TextInput
                    value={website}
                    onChangeText={setWebsite}
                    placeholder="e.g. https://www.company.com"
                    placeholderTextColor={colors.text.muted}
                    keyboardType="url"
                    autoCapitalize="none"
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    Facebook Profile / Page
                  </Text>
                  <TextInput
                    value={facebook}
                    onChangeText={setFacebook}
                    placeholder="e.g. https://facebook.com/yourcompany"
                    placeholderTextColor={colors.text.muted}
                    keyboardType="url"
                    autoCapitalize="none"
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    WhatsApp Contact / Number / Link (Optional)
                  </Text>
                  <TextInput
                    value={whatsapp}
                    onChangeText={setWhatsapp}
                    placeholder="e.g. +1234567890 or https://wa.me/..."
                    placeholderTextColor={colors.text.muted}
                    autoCapitalize="none"
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    Instagram Profile / Link (Optional)
                  </Text>
                  <TextInput
                    value={instagram}
                    onChangeText={setInstagram}
                    placeholder="e.g. https://instagram.com/yourcompany or username"
                    placeholderTextColor={colors.text.muted}
                    autoCapitalize="none"
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    TikTok Profile / Link (Optional)
                  </Text>
                  <TextInput
                    value={tiktok}
                    onChangeText={setTiktok}
                    placeholder="e.g. https://tiktok.com/@yourcompany or @handle"
                    placeholderTextColor={colors.text.muted}
                    autoCapitalize="none"
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    Telegram Channel / Username (Optional)
                  </Text>
                  <TextInput
                    value={telegram}
                    onChangeText={setTelegram}
                    placeholder="e.g. https://t.me/yourcompany or @handle"
                    placeholderTextColor={colors.text.muted}
                    autoCapitalize="none"
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: colors.text.secondary, fontFamily: typography.fontFamily.medium },
                    ]}
                  >
                    Office / Headquarters Address
                  </Text>
                  <TextInput
                    value={address}
                    onChangeText={setAddress}
                    placeholder="e.g. 100 Enterprise Way, Suite 400"
                    placeholderTextColor={colors.text.muted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background.secondary,
                        borderColor: colors.border.default,
                        color: colors.text.primary,
                        borderRadius: radius.lg,
                      },
                    ]}
                  />
                </View>

                  <View style={{ marginTop: 14 }}>
                    <Pressable
                      onPress={handleSave}
                      disabled={isSaving}
                      style={({ pressed }) => [
                        {
                          backgroundColor: colors.primary.default,
                          borderRadius: radius.lg,
                          paddingVertical: 12,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: pressed || isSaving ? 0.7 : 1,
                        },
                      ]}
                    >
                      {isSaving ? (
                        <ActivityIndicator size="small" color={colors.text.inverse} />
                      ) : (
                        <>
                          <Ionicons
                            name="checkmark-circle-outline"
                            size={18}
                            color={colors.text.inverse}
                            style={{ marginRight: 6 }}
                          />
                          <Text
                            style={{
                              color: colors.text.inverse,
                              fontFamily: typography.fontFamily.semiBold,
                              fontSize: 14,
                            }}
                          >
                            Save Provider Contact Info
                          </Text>
                        </>
                      )}
                    </Pressable>
                  </View>
              </View>

              {/* Section 3: Announcements Management */}
              <View style={[styles.sectionHeaderWrap, { marginTop: 24 }]}>
                <Ionicons name="megaphone" size={16} color={colors.primary.default} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
                    ]}
                  >
                    Announcements & Notices
                  </Text>
                </View>
                <Pressable
                  onPress={handleAddAnnouncement}
                  style={({ pressed }) => [
                    styles.addBtn,
                    {
                      backgroundColor: colors.primary.subtle,
                      borderColor: colors.primary.default,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <Ionicons name="add" size={16} color={colors.primary.default} />
                  <Text
                    style={[
                      styles.addBtnText,
                      { color: colors.primary.default, fontFamily: typography.fontFamily.semiBold },
                    ]}
                  >
                    Add Notice
                  </Text>
                </Pressable>
              </View>

              {announcements.length === 0 ? (
                <View
                  style={[
                    styles.emptyNoticeCard,
                    {
                      backgroundColor: colors.background.card,
                      borderColor: colors.border.default,
                      borderRadius: radius.xl,
                    },
                  ]}
                >
                  <Ionicons name="newspaper-outline" size={28} color={colors.text.muted} />
                  <Text style={[styles.emptyNoticeText, { color: colors.text.muted }]}>
                    No announcements configured. Tap "+ Add Notice" to publish one for customers.
                  </Text>
                </View>
              ) : (
                announcements.map((item, idx) => (
                  <View
                    key={item.id || idx}
                    style={[
                      styles.itemCard,
                      {
                        backgroundColor: colors.background.card,
                        borderColor: colors.border.default,
                        borderRadius: radius.xl,
                      },
                    ]}
                  >
                    <View style={styles.itemHeader}>
                      <Text
                        style={[
                          styles.itemIndex,
                          { color: colors.text.muted, fontFamily: typography.fontFamily.semiBold },
                        ]}
                      >
                        Notice #{idx + 1}
                      </Text>
                      <Pressable
                        onPress={() => handleDeleteAnnouncement(item.id)}
                        hitSlop={8}
                        style={styles.deleteBtn}
                      >
                        <Ionicons name="trash-outline" size={18} color={colors.status.error} />
                      </Pressable>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
                      <View style={{ flex: 2 }}>
                        <Text style={[styles.fieldLabel, { color: colors.text.secondary }]}>Title</Text>
                        <TextInput
                          value={item.title}
                          onChangeText={(v) => handleUpdateAnnouncement(item.id, 'title', v)}
                          placeholder="Title"
                          placeholderTextColor={colors.text.muted}
                          style={[
                            styles.input,
                            {
                              backgroundColor: colors.background.secondary,
                              borderColor: colors.border.default,
                              color: colors.text.primary,
                              borderRadius: radius.md,
                            },
                          ]}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.fieldLabel, { color: colors.text.secondary }]}>Tag</Text>
                        <TextInput
                          value={item.tag || ''}
                          onChangeText={(v) => handleUpdateAnnouncement(item.id, 'tag', v)}
                          placeholder="e.g. Update"
                          placeholderTextColor={colors.text.muted}
                          style={[
                            styles.input,
                            {
                              backgroundColor: colors.background.secondary,
                              borderColor: colors.border.default,
                              color: colors.text.primary,
                              borderRadius: radius.md,
                            },
                          ]}
                        />
                      </View>
                    </View>

                    <View style={{ marginBottom: 10 }}>
                      <Text style={[styles.fieldLabel, { color: colors.text.secondary }]}>Date</Text>
                      <TextInput
                        value={item.date}
                        onChangeText={(v) => handleUpdateAnnouncement(item.id, 'date', v)}
                        placeholder="e.g. Nov 8, 2026"
                        placeholderTextColor={colors.text.muted}
                        style={[
                          styles.input,
                          {
                            backgroundColor: colors.background.secondary,
                            borderColor: colors.border.default,
                            color: colors.text.primary,
                            borderRadius: radius.md,
                          },
                        ]}
                      />
                    </View>

                    <View>
                      <Text style={[styles.fieldLabel, { color: colors.text.secondary }]}>Content</Text>
                      <TextInput
                        value={item.content}
                        onChangeText={(v) => handleUpdateAnnouncement(item.id, 'content', v)}
                        placeholder="Notice details"
                        placeholderTextColor={colors.text.muted}
                        multiline
                        numberOfLines={2}
                        style={[
                          styles.input,
                          styles.textAreaSmall,
                          {
                            backgroundColor: colors.background.secondary,
                            borderColor: colors.border.default,
                            color: colors.text.primary,
                            borderRadius: radius.md,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ))
              )}

              {/* Section 4: Special Offers Management */}
              <View style={[styles.sectionHeaderWrap, { marginTop: 24 }]}>
                <Ionicons name="pricetag" size={16} color={colors.palette.amber[500]} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: colors.text.primary, fontFamily: typography.fontFamily.bold },
                    ]}
                  >
                    Special Offers & Services
                  </Text>
                </View>
                <Pressable
                  onPress={handleAddOffer}
                  style={({ pressed }) => [
                    styles.addBtn,
                    {
                      backgroundColor: colors.palette.amber[100],
                      borderColor: colors.palette.amber[500],
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <Ionicons name="add" size={16} color={colors.palette.amber[600]} />
                  <Text
                    style={[
                      styles.addBtnText,
                      { color: colors.palette.amber[600], fontFamily: typography.fontFamily.semiBold },
                    ]}
                  >
                    Add Offer
                  </Text>
                </Pressable>
              </View>

              {offers.length === 0 ? (
                <View
                  style={[
                    styles.emptyNoticeCard,
                    {
                      backgroundColor: colors.background.card,
                      borderColor: colors.border.default,
                      borderRadius: radius.xl,
                    },
                  ]}
                >
                  <Ionicons name="gift-outline" size={28} color={colors.text.muted} />
                  <Text style={[styles.emptyNoticeText, { color: colors.text.muted }]}>
                    No special offers configured. Tap "+ Add Offer" to present promotions to customers.
                  </Text>
                </View>
              ) : (
                offers.map((offer, idx) => (
                  <View
                    key={offer.id || idx}
                    style={[
                      styles.itemCard,
                      {
                        backgroundColor: colors.background.card,
                        borderColor: colors.border.default,
                        borderRadius: radius.xl,
                      },
                    ]}
                  >
                    <View style={styles.itemHeader}>
                      <Text
                        style={[
                          styles.itemIndex,
                          { color: colors.text.muted, fontFamily: typography.fontFamily.semiBold },
                        ]}
                      >
                        Offer #{idx + 1}
                      </Text>
                      <Pressable
                        onPress={() => handleDeleteOffer(offer.id)}
                        hitSlop={8}
                        style={styles.deleteBtn}
                      >
                        <Ionicons name="trash-outline" size={18} color={colors.status.error} />
                      </Pressable>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
                      <View style={{ flex: 2 }}>
                        <Text style={[styles.fieldLabel, { color: colors.text.secondary }]}>Offer Title</Text>
                        <TextInput
                          value={offer.title}
                          onChangeText={(v) => handleUpdateOffer(offer.id, 'title', v)}
                          placeholder="e.g. Annual Plan Renewal"
                          placeholderTextColor={colors.text.muted}
                          style={[
                            styles.input,
                            {
                              backgroundColor: colors.background.secondary,
                              borderColor: colors.border.default,
                              color: colors.text.primary,
                              borderRadius: radius.md,
                            },
                          ]}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.fieldLabel, { color: colors.text.secondary }]}>Badge</Text>
                        <TextInput
                          value={offer.badge || ''}
                          onChangeText={(v) => handleUpdateOffer(offer.id, 'badge', v)}
                          placeholder="e.g. Save 20%"
                          placeholderTextColor={colors.text.muted}
                          style={[
                            styles.input,
                            {
                              backgroundColor: colors.background.secondary,
                              borderColor: colors.border.default,
                              color: colors.text.primary,
                              borderRadius: radius.md,
                            },
                          ]}
                        />
                      </View>
                    </View>

                    <View>
                      <Text style={[styles.fieldLabel, { color: colors.text.secondary }]}>Benefit / Description</Text>
                      <TextInput
                        value={offer.benefit}
                        onChangeText={(v) => handleUpdateOffer(offer.id, 'benefit', v)}
                        placeholder="What customer gets"
                        placeholderTextColor={colors.text.muted}
                        multiline
                        numberOfLines={2}
                        style={[
                          styles.input,
                          styles.textAreaSmall,
                          {
                            backgroundColor: colors.background.secondary,
                            borderColor: colors.border.default,
                            color: colors.text.primary,
                            borderRadius: radius.md,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ))
              )}

              {/* Bottom Full Save Button — only visible when changes are pending */}
              {hasChanges && (
                <View style={{ marginTop: 30, marginBottom: 20 }}>
                  <Pressable
                    onPress={handleSave}
                    disabled={isSaving}
                    style={({ pressed }) => [
                      styles.bottomSaveBtn,
                      {
                        backgroundColor: colors.primary.default,
                        opacity: pressed || isSaving ? 0.7 : 1,
                        borderRadius: radius.xl,
                      },
                    ]}
                  >
                    {isSaving ? (
                      <ActivityIndicator size="small" color={colors.text.inverse} />
                    ) : (
                      <>
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={20}
                          color={colors.text.inverse}
                          style={{ marginRight: 8 }}
                        />
                        <Text
                          style={[
                            styles.bottomSaveBtnText,
                            {
                              color: colors.text.inverse,
                              fontFamily: typography.fontFamily.bold,
                            },
                          ]}
                        >
                          Save All Provider Changes
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    padding: 6,
    marginRight: 2,
  },
  headerTitle: {
    fontSize: 17,
  },
  headerSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  saveBtnHeader: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  saveBtnText: {
    fontSize: 13,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 13,
    marginTop: 12,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  sectionHeaderWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14,
    letterSpacing: 0.3,
  },
  card: {
    padding: 16,
    borderWidth: 1,
    gap: 14,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
  },
  fieldHint: {
    fontSize: 11,
    marginTop: 2,
  },
  input: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    borderWidth: 1,
  },
  textArea: {
    height: 72,
    textAlignVertical: 'top',
  },
  textAreaSmall: {
    height: 56,
    textAlignVertical: 'top',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  addBtnText: {
    fontSize: 12,
  },
  emptyNoticeCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    borderWidth: 1,
    borderStyle: 'dashed',
    gap: 8,
  },
  emptyNoticeText: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  itemCard: {
    padding: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  itemIndex: {
    fontSize: 11,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  deleteBtn: {
    padding: 4,
  },
  bottomSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
  },
  bottomSaveBtnText: {
    fontSize: 15,
  },
});

