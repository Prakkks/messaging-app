import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  RefreshControl,
  Modal,
  Linking,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useTheme } from '../../theme/index';
import { getCasinoPalette } from '../../theme/casino';
import { useAuthStore } from '../../store/auth.store';
import {
  fetchCompanyInfoApi,
  type AnnouncementItem,
  type OfferItem,
  type CompanyInfoData,
} from '../../api/company.api';
import { CUSTOMER_SUPPORT_CONFIG, APP_CONFIG } from '../../config/env';
import { socketService } from '../../services/socket.service';
import { MovingStripeBanner } from '../common/index';
import { playCasinoChipSfx } from '../../utils/casinoSfx';

type FilterType = 'all' | 'notices' | 'offers';

function normalizeCompanyInfo(
  raw?: Partial<CompanyInfoData> | null,
  fallback?: CompanyInfoData
): CompanyInfoData {
  return {
    companyName: raw?.companyName ?? fallback?.companyName ?? '',
    supportDisplayName:
      raw?.supportDisplayName ??
      fallback?.supportDisplayName ??
      CUSTOMER_SUPPORT_CONFIG.supportDisplayName,
    description: raw?.description ?? fallback?.description ?? '',
    supportHours: raw?.supportHours ?? fallback?.supportHours ?? '',
    hotline: raw?.hotline ?? fallback?.hotline ?? '',
    email: raw?.email ?? fallback?.email ?? '',
    website: raw?.website ?? fallback?.website ?? '',
    facebook: raw?.facebook ?? fallback?.facebook ?? '',
    instagram: raw?.instagram ?? (raw as any)?.insta ?? fallback?.instagram ?? '',
    tiktok: raw?.tiktok ?? fallback?.tiktok ?? '',
    telegram: raw?.telegram ?? fallback?.telegram ?? '',
    whatsapp: raw?.whatsapp ?? fallback?.whatsapp ?? '',
    address: raw?.address ?? (raw as any)?.office ?? fallback?.address ?? '',
    showHotline: raw?.showHotline ?? fallback?.showHotline ?? true,
    showEmail: raw?.showEmail ?? fallback?.showEmail ?? true,
    showWebsite: raw?.showWebsite ?? fallback?.showWebsite ?? true,
    showFacebook: raw?.showFacebook ?? fallback?.showFacebook ?? true,
    showInstagram: raw?.showInstagram ?? fallback?.showInstagram ?? true,
    showTiktok: raw?.showTiktok ?? fallback?.showTiktok ?? true,
    showTelegram: raw?.showTelegram ?? fallback?.showTelegram ?? true,
    showWhatsapp: raw?.showWhatsapp ?? fallback?.showWhatsapp ?? true,
    announcements: Array.isArray(raw?.announcements)
      ? raw!.announcements
      : fallback?.announcements || [],
    offers: Array.isArray(raw?.offers) ? raw!.offers : fallback?.offers || [],
  };
}

export function CustomerUpdatesView() {
  const { colors, typography, radius, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const isDark = mode === 'dark';

  const initData = useAuthStore((s) => s.initData);

  const [companyInfo, setCompanyInfo] = useState<CompanyInfoData>(() =>
    normalizeCompanyInfo(initData?.appConfig as Partial<CompanyInfoData> | undefined)
  );

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<AnnouncementItem | null>(null);

  const announcements = useMemo(
    () => companyInfo.announcements || [],
    [companyInfo.announcements]
  );
  const offers = useMemo(() => companyInfo.offers || [], [companyInfo.offers]);

  // Prepare live headlines for moving stripe banner (no mock data, matches login.tsx)
  const tickerItems = useMemo(() => {
    const info = companyInfo;
    const items: Array<{ id: string; title: string; tag: string }> = [];

    // 1. Service tagline
    if (info?.description) {
      items.push({ id: 'srv-desc', title: info.description, tag: 'Service' });
    }

    // 2. Company announcements & notices
    if (Array.isArray(info?.announcements)) {
      info.announcements.forEach((a) => {
        if (a.title) items.push({ id: a.id, title: a.title, tag: a.tag || 'Notice' });
      });
    }

    // 3. Promotional offers
    if (Array.isArray(info?.offers)) {
      info.offers.forEach((o) => {
        if (o.title) {
          items.push({
            id: o.id,
            title: o.benefit ? `${o.title}: ${o.benefit}` : o.title,
            tag: o.badge || 'Offer',
          });
        }
      });
    }

    // 4. Operating hours
    if (info?.supportHours) {
      items.push({ id: 'srv-hours', title: `Support Hours: ${info.supportHours}`, tag: 'Hours' });
    }

    return items;
  }, [companyInfo]);

  const loadData = useCallback(async () => {
    try {
      const data = await fetchCompanyInfoApi();
      if (data) {
        setCompanyInfo((prev) => normalizeCompanyInfo(data, prev));
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  // Single focus-aware effect (runs once on mount and on screen focus)
  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  // Real-time socket synchronization
  useEffect(() => {
    let isMounted = true;
    let activeSocket: ReturnType<typeof socketService.getSocket> = null;

    const handleCompanyUpdated = (updated: any) => {
      if (updated) {
        setCompanyInfo((prev) => normalizeCompanyInfo(updated, prev));
      }
    };

    const setupSocket = async () => {
      const socket = socketService.getSocket() || (await socketService.connect());
      if (!socket || !isMounted) return;
      activeSocket = socket;
      socket.on('company:updated', handleCompanyUpdated);
    };

    void setupSocket();

    return () => {
      isMounted = false;
      if (activeSocket) {
        activeSocket.off('company:updated', handleCompanyUpdated);
      }
    };
  }, []);

  const onRefresh = async () => {
    setIsRefreshing(true);
    await loadData();
    setIsRefreshing(false);
  };

  const contactActions = useMemo(() => {
    const items: Array<{
      key: string;
      icon: keyof typeof Ionicons.glyphMap;
      label: string;
      value: string;
      onPress: () => void;
    }> = [];

    if (companyInfo.hotline && companyInfo.showHotline !== false) {
      items.push({
        key: 'hotline',
        icon: 'call-outline',
        label: 'Phone',
        value: companyInfo.hotline,
        onPress: () => {
          const clean = companyInfo.hotline!.replace(/[^\d+]/g, '');
          Linking.openURL(`tel:${clean}`).catch(() => {});
        },
      });
    }

    if (companyInfo.email && companyInfo.showEmail !== false) {
      items.push({
        key: 'email',
        icon: 'mail-outline',
        label: 'Email',
        value: companyInfo.email,
        onPress: () => {
          Linking.openURL(`mailto:${companyInfo.email!.trim()}`).catch(() => {});
        },
      });
    }

    if (companyInfo.website && companyInfo.showWebsite !== false) {
      items.push({
        key: 'website',
        icon: 'globe-outline',
        label: 'Website',
        value: companyInfo.website.replace(/^https?:\/\//, ''),
        onPress: () => {
          const raw = companyInfo.website!.trim();
          const url = raw.startsWith('http') ? raw : `https://${raw}`;
          Linking.openURL(url).catch(() => {});
        },
      });
    }

    if (companyInfo.whatsapp && companyInfo.showWhatsapp !== false) {
      items.push({
        key: 'whatsapp',
        icon: 'logo-whatsapp',
        label: 'WhatsApp',
        value: companyInfo.whatsapp,
        onPress: () => {
          const raw = companyInfo.whatsapp!.trim();
          const url = raw.startsWith('http')
            ? raw
            : `https://wa.me/${raw.replace(/[^\d]/g, '')}`;
          Linking.openURL(url).catch(() => {});
        },
      });
    }

    return items;
  }, [companyInfo]);

  const socialLinks = useMemo(() => {
    const links: Array<{
      key: string;
      icon: keyof typeof Ionicons.glyphMap;
      label: string;
      handle: string;
      onPress: () => void;
    }> = [];

    if (companyInfo.facebook && companyInfo.showFacebook !== false) {
      links.push({
        key: 'facebook',
        icon: 'logo-facebook',
        label: 'Facebook',
        handle: companyInfo.facebook,
        onPress: () => {
          const raw = companyInfo.facebook!.trim();
          const url = raw.startsWith('http')
            ? raw
            : `https://facebook.com/${raw.replace(/^@/, '')}`;
          Linking.openURL(url).catch(() => {});
        },
      });
    }

    if (companyInfo.instagram && companyInfo.showInstagram !== false) {
      links.push({
        key: 'instagram',
        icon: 'logo-instagram',
        label: 'Instagram',
        handle: companyInfo.instagram,
        onPress: () => {
          const raw = companyInfo.instagram!.trim();
          const url = raw.startsWith('http')
            ? raw
            : `https://instagram.com/${raw.replace(/^@/, '')}`;
          Linking.openURL(url).catch(() => {});
        },
      });
    }

    if (companyInfo.tiktok && companyInfo.showTiktok !== false) {
      links.push({
        key: 'tiktok',
        icon: 'logo-tiktok',
        label: 'TikTok',
        handle: companyInfo.tiktok,
        onPress: () => {
          const raw = companyInfo.tiktok!.trim();
          const url = raw.startsWith('http')
            ? raw
            : `https://tiktok.com/@${raw.replace(/^@/, '')}`;
          Linking.openURL(url).catch(() => {});
        },
      });
    }

    if (companyInfo.telegram && companyInfo.showTelegram !== false) {
      links.push({
        key: 'telegram',
        icon: 'paper-plane-outline',
        label: 'Telegram',
        handle: companyInfo.telegram,
        onPress: () => {
          const raw = companyInfo.telegram!.trim();
          const url = raw.startsWith('http')
            ? raw
            : `https://t.me/${raw.replace(/^@/, '')}`;
          Linking.openURL(url).catch(() => {});
        },
      });
    }

    return links;
  }, [companyInfo]);

  const filteredAnnouncements = activeFilter === 'offers' ? [] : announcements;
  const filteredOffers = activeFilter === 'notices' ? [] : offers;
  const hasUpdatesOrOffers = announcements.length + offers.length > 0;
  const visibleFeedCount = filteredAnnouncements.length + filteredOffers.length;

  const bottomClearance = Math.max(insets.bottom, 16) + 84;
  const casino = useMemo(() => getCasinoPalette(isDark), [isDark]);

  return (
    <View style={[styles.container, { backgroundColor: casino.bgGradient[0] }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <LinearGradient colors={casino.bgGradient} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      <View style={[styles.casinoGlowTop, { backgroundColor: casino.goldPrimary, opacity: isDark ? 0.10 : 0.11 }]} pointerEvents="none" />
      <View style={[styles.casinoGlowEmerald, { backgroundColor: casino.emeraldAccent, opacity: isDark ? 0.08 : 0.06 }]} pointerEvents="none" />

      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        {/* VIP Club Header */}
        <View
          style={[
            styles.header,
            {
              borderBottomColor: casino.cardBorder,
            },
          ]}
        >
          <Text
            style={[
              styles.headerEyebrow,
              { color: casino.goldPrimary, fontFamily: typography.fontFamily.bold },
            ]}
          >
            ✦ VIP CLUB & PROMOTIONS
          </Text>
          <Text
            style={[
              styles.headerTitle,
              { color: casino.textPrimary, fontFamily: typography.fontFamily.bold },
            ]}
          >
            Information
          </Text>
        </View>
          {tickerItems.length > 0 && (
            <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
              <MovingStripeBanner
                items={tickerItems}
                badgeLabel="ANNOUNCEMENTS"
                badgeIcon="megaphone"
                durationMs={32000}
                variant="casino"
                onPressItem={(item) => {
                  if (typeof item === 'object' && item.id) {
                    const matched = announcements.find((a) => a.id === item.id);
                    if (matched) setSelectedAnnouncement(matched);
                  }
                }}
              />
            </View>
          )}

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomClearance }]}
          keyboardShouldPersistTaps="always"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={casino.goldPrimary}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* VIP Club Identity Card */}
          <View
            style={[
              styles.companyHeroCard,
              {
                backgroundColor: casino.cardBg,
                borderColor: casino.cardGoldBorder,
                borderWidth: 1.2,
                borderRadius: radius.xl,
                overflow: 'hidden',
              },
            ]}
          >
            <LinearGradient
              colors={casino.goldGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.heroGoldTopLine}
            />
            <View style={styles.companyIdentityRow}>
              <LinearGradient
                colors={casino.goldGradient}
                style={[
                  styles.companyMark,
                  {
                    borderRadius: radius.lg,
                  },
                ]}
              >
                <Ionicons name="diamond" size={20} color={casino.goldTextOnPrimary} />
              </LinearGradient>

              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.companyName,
                    { color: casino.textPrimary, fontFamily: typography.fontFamily.bold },
                  ]}
                >
                  {companyInfo.companyName || APP_CONFIG.name}
                </Text>
                {Boolean(companyInfo.supportDisplayName) && (
                  <Text
                    style={[
                      styles.companySubLabel,
                      { color: casino.goldPrimary, fontFamily: typography.fontFamily.semiBold },
                    ]}
                  >
                    {companyInfo.supportDisplayName}
                  </Text>
                )}
              </View>
            </View>

            {Boolean(companyInfo.description) && (
              <Text
                style={[
                  styles.companyDescription,
                  { color: casino.textSecondary, fontFamily: typography.fontFamily.regular },
                ]}
              >
                {companyInfo.description}
              </Text>
            )}

            {(Boolean(companyInfo.supportHours) || Boolean(companyInfo.address)) && (
              <View
                style={[
                  styles.metaSection,
                  { borderTopColor: casino.cardBorder },
                ]}
              >
                {Boolean(companyInfo.supportHours) && (
                  <View style={styles.metaRow}>
                    <Ionicons name="time-outline" size={15} color={casino.goldPrimary} />
                    <Text
                      style={[
                        styles.metaLabel,
                        { color: casino.textMuted, fontFamily: typography.fontFamily.medium },
                      ]}
                    >
                      Hours
                    </Text>
                    <Text
                      style={[
                        styles.metaValue,
                        { color: casino.textPrimary, fontFamily: typography.fontFamily.semiBold },
                      ]}
                    >
                      {companyInfo.supportHours}
                    </Text>
                  </View>
                )}

                {Boolean(companyInfo.address) && (
                  <View style={styles.metaRow}>
                    <Ionicons name="location-outline" size={15} color={casino.goldPrimary} />
                    <Text
                      style={[
                        styles.metaLabel,
                        { color: casino.textMuted, fontFamily: typography.fontFamily.medium },
                      ]}
                    >
                      Office
                    </Text>
                    <Text
                      style={[
                        styles.metaValue,
                        { color: casino.textPrimary, fontFamily: typography.fontFamily.semiBold },
                      ]}
                    >
                      {companyInfo.address}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Direct Contact Channels — VIP Concierge List Card */}
          {contactActions.length > 0 && (
            <View style={styles.sectionBlock}>
              <Text
                style={[
                  styles.sectionEyebrow,
                  { color: casino.goldPrimary, fontFamily: typography.fontFamily.bold },
                ]}
              >
                ✦ CONCIERGE CHANNELS
              </Text>

              <View
                style={[
                  styles.contactListCard,
                  {
                    backgroundColor: casino.cardBg,
                    borderColor: casino.cardBorder,
                    borderRadius: radius.xl,
                  },
                ]}
              >
                {contactActions.map((item, idx) => (
                  <React.Fragment key={item.key}>
                    <Pressable
                      onPress={item.onPress}
                      style={({ pressed }) => [
                        styles.contactRow,
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <View
                        style={[
                          styles.contactIconWrap,
                          {
                            backgroundColor: casino.goldSoftBg,
                          },
                        ]}
                      >
                        <Ionicons name={item.icon} size={16} color={casino.goldPrimary} />
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.contactRowLabel,
                            { color: casino.textMuted, fontFamily: typography.fontFamily.medium },
                          ]}
                        >
                          {item.label}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.contactRowValue,
                            { color: casino.textPrimary, fontFamily: typography.fontFamily.semiBold },
                          ]}
                        >
                          {item.value}
                        </Text>
                      </View>

                      <Ionicons name="arrow-up-outline" size={15} color={casino.goldPrimary} style={{ transform: [{ rotate: '45deg' }] }} />
                    </Pressable>

                    {idx < contactActions.length - 1 && (
                      <View
                        style={[
                          styles.rowHairline,
                          { backgroundColor: casino.cardBorder },
                        ]}
                      />
                    )}
                  </React.Fragment>
                ))}
              </View>
            </View>
          )}

          {/* Social Links — VIP Gold Chips */}
          {socialLinks.length > 0 && (
            <View style={styles.sectionBlock}>
              <Text
                style={[
                  styles.sectionEyebrow,
                  { color: casino.goldPrimary, fontFamily: typography.fontFamily.bold },
                ]}
              >
                ✦ CONNECT WITH US
              </Text>

              <View style={styles.socialChipsWrap}>
                {socialLinks.map((social) => (
                  <Pressable
                    key={social.key}
                    onPress={social.onPress}
                    style={({ pressed }) => [
                      styles.socialChip,
                      {
                        backgroundColor: casino.cardBg,
                        borderColor: casino.cardGoldBorder,
                        borderRadius: radius.lg,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <Ionicons name={social.icon} size={15} color={casino.goldPrimary} />
                    <Text
                      style={[
                        styles.socialChipLabel,
                        { color: casino.textPrimary, fontFamily: typography.fontFamily.semiBold },
                      ]}
                    >
                      {social.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {/* Announcements & Special Offers Section */}
          <View style={styles.sectionBlock}>
            <View style={styles.updatesHeaderRow}>
              <Text
                style={[
                  styles.sectionEyebrow,
                  { color: casino.goldPrimary, fontFamily: typography.fontFamily.bold, marginBottom: 0 },
                ]}
              >
                ✦ NOTICES & SPECIAL OFFERS
              </Text>
            </View>

            {visibleFeedCount === 0 ? (
              <View
                style={[
                  styles.emptyUpdatesCard,
                  {
                    backgroundColor: casino.cardBg,
                    borderColor: casino.cardBorder,
                    borderRadius: radius.xl,
                  },
                ]}
              >
                <Ionicons name="sparkles-outline" size={20} color={casino.goldPrimary} />
                <Text
                  style={[
                    styles.emptyUpdatesText,
                    { color: casino.textMuted, fontFamily: typography.fontFamily.medium },
                  ]}
                >
                  No active notices or special offers right now.
                </Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {/* Special Offers */}
                {filteredOffers.map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.feedCard,
                      {
                        backgroundColor: casino.cardBg,
                        borderColor: casino.cardGoldBorder,
                        borderWidth: 1.2,
                        borderRadius: radius.xl,
                      },
                    ]}
                  >
                    <View style={[styles.vipOfferTag, { backgroundColor: casino.goldSoftBg, borderColor: casino.cardGoldBorder }]}>
                      <Ionicons name="sparkles" size={11} color={casino.goldPrimary} />
                      <Text style={{ fontSize: 10, fontFamily: typography.fontFamily.bold, color: casino.goldPrimary, letterSpacing: 0.6 }}>
                        VIP SPECIAL OFFER
                      </Text>
                    </View>

                    <Text
                      style={[
                        styles.feedCardTitle,
                        { color: casino.textPrimary, fontFamily: typography.fontFamily.bold },
                      ]}
                    >
                      {item.title}
                    </Text>

                    {Boolean(item.benefit) && (
                      <Text
                        style={[
                          styles.feedCardBody,
                          { color: casino.textSecondary, fontFamily: typography.fontFamily.regular },
                        ]}
                      >
                        {item.benefit}
                      </Text>
                    )}
                  </View>
                ))}

                {/* Announcements / Notices */}
                {filteredAnnouncements.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      playCasinoChipSfx();
                      setSelectedAnnouncement(item);
                    }}
                    style={({ pressed }) => [
                      styles.feedCard,
                      {
                        backgroundColor: casino.cardBg,
                        borderColor: casino.cardBorder,
                        borderRadius: radius.xl,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <View style={styles.feedCardTopRow}>
                      <View
                        style={[
                          styles.tagPill,
                          {
                            backgroundColor: casino.goldSoftBg,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.tagPillText,
                            { color: casino.goldPrimary, fontFamily: typography.fontFamily.bold },
                          ]}
                        >
                          {item.tag || 'NOTICE'}
                        </Text>
                      </View>

                      {Boolean(item.date) && (
                        <Text
                          style={[
                            styles.dateText,
                            { color: casino.textMuted, fontFamily: typography.fontFamily.regular },
                          ]}
                        >
                          {item.date}
                        </Text>
                      )}
                    </View>

                    <Text
                      style={[
                        styles.feedCardTitle,
                        { color: casino.textPrimary, fontFamily: typography.fontFamily.bold },
                      ]}
                    >
                      {item.title}
                    </Text>

                    {Boolean(item.content) && (
                      <Text
                        style={[
                          styles.feedCardBody,
                          { color: casino.textSecondary, fontFamily: typography.fontFamily.regular },
                        ]}
                        numberOfLines={3}
                      >
                        {item.content}
                      </Text>
                    )}
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>

      {/* Notice Detail Modal */}
      <Modal
        visible={Boolean(selectedAnnouncement)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedAnnouncement(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSelectedAnnouncement(null)}
          />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: casino.cardBg,
                borderColor: casino.cardGoldBorder,
                paddingBottom: insets.bottom + 24,
              },
            ]}
          >
            <View style={[styles.modalHandle, { backgroundColor: casino.goldPrimary }]} />

            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View
                  style={[
                    styles.tagPill,
                    { backgroundColor: casino.goldSoftBg },
                  ]}
                >
                  <Text
                    style={[
                      styles.tagPillText,
                      { color: casino.goldPrimary, fontFamily: typography.fontFamily.bold },
                    ]}
                  >
                    {selectedAnnouncement?.tag || 'NOTICE'}
                  </Text>
                </View>
                {Boolean(selectedAnnouncement?.date) && (
                  <Text
                    style={[
                      styles.dateText,
                      { color: casino.textMuted, fontFamily: typography.fontFamily.regular },
                    ]}
                  >
                    {selectedAnnouncement?.date}
                  </Text>
                )}
              </View>

              <Pressable
                onPress={() => setSelectedAnnouncement(null)}
                hitSlop={8}
                style={[
                  styles.closeBtn,
                  {
                    backgroundColor: casino.cardSecondaryBg,
                  },
                ]}
              >
                <Ionicons name="close" size={18} color={casino.textPrimary} />
              </Pressable>
            </View>

            <ScrollView keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              <Text
                style={[
                  styles.modalTitle,
                  { color: casino.textPrimary, fontFamily: typography.fontFamily.bold },
                ]}
              >
                {selectedAnnouncement?.title}
              </Text>

              <Text
                style={[
                  styles.modalBody,
                  { color: casino.textSecondary, fontFamily: typography.fontFamily.regular },
                ]}
              >
                {selectedAnnouncement?.content || 'No additional details provided.'}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  casinoGlowTop: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 150,
    top: -120,
    right: -80,
  },
  casinoGlowEmerald: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    bottom: 80,
    left: -90,
  },
  heroGoldTopLine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2.5,
  },
  vipOfferTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 8,
  },
  header: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerEyebrow: {
    fontSize: 10.5,
    letterSpacing: 1,
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 22,
    letterSpacing: -0.2,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 22,
  },
  companyHeroCard: {
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  companyIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  companyMark: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  companyName: {
    fontSize: 18,
    letterSpacing: -0.2,
  },
  companySubLabel: {
    fontSize: 12.5,
    marginTop: 2,
  },
  companyDescription: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  metaSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaLabel: {
    fontSize: 12,
    width: 48,
  },
  metaValue: {
    flex: 1,
    fontSize: 13,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionEyebrow: {
    fontSize: 11,
    letterSpacing: 0.9,
    marginLeft: 2,
  },
  contactListCard: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  contactIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactRowLabel: {
    fontSize: 11,
  },
  contactRowValue: {
    fontSize: 13.5,
    marginTop: 1,
  },
  rowHairline: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 60,
  },
  socialChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  socialChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderWidth: 1,
  },
  socialChipLabel: {
    fontSize: 12.5,
  },
  updatesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  filterPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniFilterPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
  },
  miniFilterText: {
    fontSize: 11,
  },
  emptyUpdatesCard: {
    borderWidth: 1,
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyUpdatesText: {
    fontSize: 13,
    textAlign: 'center',
  },
  feedCard: {
    borderWidth: 1,
    padding: 16,
    gap: 6,
  },
  feedCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  tagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  tagPillText: {
    fontSize: 10,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  dateText: {
    fontSize: 11,
  },
  feedCardTitle: {
    fontSize: 15,
    lineHeight: 21,
  },
  feedCardBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 20,
  },
  modalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(150,150,150,0.3)',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 18,
    lineHeight: 24,
    marginBottom: 10,
  },
  modalBody: {
    fontSize: 14,
    lineHeight: 22,
  },
});
