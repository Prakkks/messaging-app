import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  ScrollView,
  Pressable,
  ActivityIndicator,
  TextInput as RNTextInput,
  Linking,
  Modal,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { useTheme, colors as themeColors } from '../../src/theme/index';
import { useAuthStore } from '../../src/store/auth.store';
import {
  saveRememberedCredentials,
  getRememberedCredentials,
  clearRememberedCredentials,
  getCustomServerUrl,
  setStoredCustomServerUrl,
} from '../../src/services/token.service';
import { loginFormSchema, zodFieldErrors } from '../../src/validation/auth.schemas';
import { ROLE_DEFAULT_ROUTES } from '../../src/constants/routes';
import { fetchPublicInfoApi, type CompanyInfoData } from '../../src/api/company.api';
import { MovingStripeBanner } from '../../src/components/common/index';
import { APP_CONFIG } from '../../src/config';
import { getCurrentServerHost, DEFAULT_PUBLIC_TUNNEL_URL } from '../../src/config/env';
import { applyCustomBaseUrl } from '../../src/api/client';



// ── InputField ─────────────────────────────────────────────────────────────

interface InputFieldProps {
  icon: keyof typeof Ionicons.glyphMap;
  placeholder: string;
  value: string;
  onChangeText: (v: string) => void;
  error?: string | null;
  onBlur?: () => void;
  secureTextEntry?: boolean;
  right?: React.ReactNode;
  inputRef?: React.RefObject<React.ElementRef<typeof RNTextInput> | null>;
  onSubmitEditing?: () => void;
  returnKeyType?: 'next' | 'done' | 'go';
}

function InputField({
  icon, placeholder, value, onChangeText, error, onBlur,
  secureTextEntry, right, inputRef, onSubmitEditing, returnKeyType,
}: InputFieldProps) {
  const { colors, spacing, typography, mode } = useTheme();
  const [focused, setFocused] = useState(false);

  const hasError = Boolean(error);
  const isDark   = mode === 'dark';

  const borderColor = hasError
    ? colors.status.error
    : focused
    ? colors.border.focus
    : colors.border.default;

  const wrapBg = isDark
    ? 'rgba(255,255,255,0.07)'
    : colors.input.background;

  return (
    <View>
      <View style={[styles.inputWrap, { backgroundColor: wrapBg, borderColor, borderWidth: focused || hasError ? 1.5 : 1 }]}>
        <Ionicons
          name={icon}
          size={18}
          color={hasError ? colors.status.error : focused ? colors.border.focus : colors.text.muted}
          style={{ marginRight: spacing[3] }}
        />
        <RNTextInput
          ref={inputRef}
          style={[styles.input, { color: colors.text.primary, fontFamily: typography.fontFamily.regular, fontSize: typography.fontSize.base }]}
          placeholder={placeholder}
          placeholderTextColor={colors.input.placeholder}
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={secureTextEntry}
          onFocus={() => setFocused(true)}
          onBlur={() => { setFocused(false); onBlur?.(); }}
          onSubmitEditing={onSubmitEditing}
          returnKeyType={returnKeyType}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {right}
      </View>
      {hasError && (
        <View style={styles.fieldErrorRow}>
          <Ionicons name="alert-circle-outline" size={13} color={colors.status.error} />
          <Text style={[styles.fieldErrorText, { fontFamily: typography.fontFamily.regular, color: colors.status.error }]}>
            {error}
          </Text>
        </View>
      )}
    </View>
  );
}

// ── Server Error Banner ────────────────────────────────────────────────────

function ServerErrorBanner({ message, onChangeServer }: { message: string; onChangeServer?: () => void }) {
  const { colors, typography } = useTheme();
  return (
    <View style={[styles.serverErrorBox, { backgroundColor: colors.status.errorSubtle, borderColor: `${colors.status.error}55` }]}>
      <Ionicons name="warning-outline" size={18} color={colors.status.error} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[styles.serverErrorText, { fontFamily: typography.fontFamily.medium, color: colors.status.error }]}>
          {message}
        </Text>
        {onChangeServer && (
          <Pressable onPress={onChangeServer} style={{ alignSelf: 'flex-start', marginTop: 2 }}>
            <Text style={{ fontSize: 12, color: colors.primary.default, textDecorationLine: 'underline', fontFamily: typography.fontFamily.medium }}>
              Can't reach server? Change Server URL ⚙️
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

// ── Screen ─────────────────────────────────────────────────────────────────

export default function LoginScreen() {
  const { colors, spacing, typography, radius, mode } = useTheme();
  const { login, status, user } = useAuthStore();
  const router = useRouter();
  const isDark = mode === 'dark';

  const [username, setUsername]           = useState('');
  const [password, setPassword]           = useState('');
  const [showPass, setShowPass]           = useState(false);
  const [rememberMe, setRememberMe]       = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [serverError, setServerError]     = useState<string | null>(null);
  const [submitted, setSubmitted]         = useState(false);
  const [isSubmitting, setIsSubmitting]   = useState(false);
  const [companyInfo, setCompanyInfo]     = useState<CompanyInfoData | null>(null);

  // Dynamic server host state
  const [showServerModal, setShowServerModal] = useState(false);
  const [serverUrlInput, setServerUrlInput]   = useState('');
  const [activeServerUrl, setActiveServerUrl] = useState(getCurrentServerHost());

  React.useEffect(() => {
    getCustomServerUrl().then((saved) => {
      if (saved) {
        setActiveServerUrl(saved);
        setServerUrlInput(saved);
      } else {
        const current = getCurrentServerHost();
        setActiveServerUrl(current);
        setServerUrlInput(current);
      }
    });
  }, []);

  const handleSaveServerUrl = async (targetUrl?: string) => {
    let clean = (targetUrl !== undefined ? targetUrl : serverUrlInput).trim().replace(/\/+$/, '');
    if (!clean) {
      clean = DEFAULT_PUBLIC_TUNNEL_URL;
    }
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = `https://${clean}`;
    }
    applyCustomBaseUrl(clean);
    await setStoredCustomServerUrl(clean);
    setActiveServerUrl(clean);
    setServerUrlInput(clean);
    setShowServerModal(false);
    setServerError(null);

    // Re-check public company info to verify new endpoint immediately
    fetchPublicInfoApi().then((data) => {
      if (data) {
        setCompanyInfo((prev) => ({ ...prev, ...data }));
      }
    }).catch(() => {});
  };

  const passwordRef = useRef<React.ElementRef<typeof RNTextInput> | null>(null);

  // Prepare headlines for moving stripe banner on login/logout screen (services, announcements & offers)
  const tickerItems = React.useMemo(() => {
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
        if (o.title) items.push({ id: o.id, title: `${o.title}: ${o.benefit}`, tag: o.badge || 'Offer' });
      });
    }

    // 4. Operating hours
    if (info?.supportHours) {
      items.push({ id: 'srv-hours', title: `Support Hours: ${info.supportHours}`, tag: 'Hours' });
    }

    return items;
  }, [companyInfo]);

  // Load public provider & support contact info (unauthenticated public API route)
  React.useEffect(() => {
    let isMounted = true;
    fetchPublicInfoApi()
      .then((data) => {
        if (isMounted && data) {
          setCompanyInfo((prev) => ({
            ...prev,
            ...data,
            announcements: Array.isArray(data.announcements) ? data.announcements : prev?.announcements,
            offers: Array.isArray(data.offers) ? data.offers : prev?.offers,
          }));
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  // Pre-fill credentials if "Remember me" was previously ticked
  React.useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const saved = await getRememberedCredentials();
        if (saved && isMounted) {
          setUsername(saved.username);
          setPassword(saved.password);
          setRememberMe(true);
        }
      } catch (err) {
        console.warn('[Login] Failed to load remembered credentials:', err);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const hasRedirectedRef = React.useRef(false);

  React.useEffect(() => {
    if (status === 'authenticated' && user?.role && !hasRedirectedRef.current) {
      hasRedirectedRef.current = true;
      router.replace((ROLE_DEFAULT_ROUTES[user.role] ?? ROLE_DEFAULT_ROUTES.CUSTOMER) as never);
    } else if (status !== 'authenticated') {
      hasRedirectedRef.current = false;
    }
  }, [status, user?.role]);

  const validateField = (field: 'username' | 'password', val: string): string | null => {
    const r = loginFormSchema.pick({ [field]: true } as never).safeParse({ [field]: val });
    if (!r.success) return zodFieldErrors(r.error)[field] ?? null;
    return null;
  };

  const touchUsername = () => setUsernameError(validateField('username', username));
  const touchPassword = () => setPasswordError(validateField('password', password));

  const handleLogin = async () => {
    setSubmitted(true);
    setServerError(null);

    const result = loginFormSchema.safeParse({ username: username.trim(), password });
    if (!result.success) {
      const errs = zodFieldErrors(result.error);
      setUsernameError(errs.username ?? null);
      setPasswordError(errs.password ?? null);
      return;
    }
    setIsSubmitting(true);
    try {
      await login(result.data.username.trim(), result.data.password);
      // Persist or clear saved credentials based on Remember Me toggle
      if (rememberMe) {
        await saveRememberedCredentials({
          username: result.data.username.trim(),
          password: result.data.password,
        });
      } else {
        await clearRememberedCredentials();
      }
      Keyboard.dismiss();
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Login failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUsernameChange = (v: string) => {
    setUsername(v); setServerError(null);
    if (submitted) setUsernameError(validateField('username', v));
  };
  const handlePasswordChange = (v: string) => {
    setPassword(v); setServerError(null);
    if (submitted) setPasswordError(validateField('password', v));
  };

  // ── Background: dark gradient vs light solid ──────────────────────────────
  const bgGradient: [string, string, string] = isDark
    ? [colors.palette.brand.darkBg, colors.palette.brand.darkCard, colors.palette.brand.darkBg]
    : [colors.background.secondary, colors.background.primary, colors.background.secondary];

  // Card styling differs per mode
  const cardStyle = isDark
    ? { backgroundColor: 'rgba(255,255,255,0.05)', borderColor: 'rgba(255,255,255,0.10)' }
    : { backgroundColor: colors.background.card, borderColor: colors.border.default, shadowColor: colors.palette.black, shadowOpacity: 0.08, shadowOffset: { width: 0, height: 4 }, shadowRadius: 20, elevation: 4 };

  return (
    <View style={[styles.root, { backgroundColor: isDark ? colors.palette.brand.darkBg : colors.background.secondary }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <LinearGradient colors={bgGradient} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />

      {/* Ambient glow — only in dark mode */}
      {isDark && <View style={[styles.glow, { backgroundColor: colors.primary.default }]} />}

      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        {/* Moving stripe announcement banner */}
        {tickerItems.length > 0 && (
          <View style={{ paddingHorizontal: spacing[4], paddingTop: 4, paddingBottom: 6 }}>
            <MovingStripeBanner
              items={tickerItems}
              badgeLabel="ANNOUNCEMENTS"
              badgeIcon="megaphone"
              durationMs={32000}
            />
          </View>
        )}

        <KeyboardAvoidingView style={styles.kav} behavior="padding">
          <ScrollView
            contentContainerStyle={[styles.scroll, { paddingHorizontal: spacing[6] }]}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {/* Brand */}
            <View style={styles.brand}>
              <View style={[styles.logoRing, { borderColor: isDark ? `${colors.primary.default}50` : colors.primary.subtle }]}>
                <View style={[styles.logoDot, { backgroundColor: colors.primary.default }]}>
                  <Ionicons name="chatbubbles" size={28} color={colors.palette.white} />
                </View>
              </View>
              <Text style={[styles.appName, { fontFamily: typography.fontFamily.bold, color: colors.text.primary }]}>
                {APP_CONFIG.name || 'CommsApp'}
              </Text>
              <Text style={[styles.tagline, { fontFamily: typography.fontFamily.regular, color: colors.text.muted }]}>
                { APP_CONFIG.subTitle || 'Company communications, simplified'}
              </Text>
            </View>

            {/* Card */}
            <View style={[styles.card, { borderRadius: radius.xl }, cardStyle]}>
              <Text style={[styles.cardTitle, { fontFamily: typography.fontFamily.bold, fontSize: typography.fontSize.xl, color: colors.text.primary }]}>
                Welcome back
              </Text>
              <Text style={[styles.cardSub, { fontFamily: typography.fontFamily.regular, color: colors.text.muted, fontSize: typography.fontSize.sm }]}>
                Sign in with your username
              </Text>

              {serverError && (
                <ServerErrorBanner
                  message={serverError}
                  onChangeServer={() => setShowServerModal(true)}
                />
              )}

              <View style={{ gap: spacing[3], marginTop: spacing[5] }}>
                <InputField
                  icon="at-outline"
                  placeholder="Username"
                  value={username}
                  onChangeText={handleUsernameChange}
                  onBlur={touchUsername}
                  error={usernameError}
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />
                <InputField
                  icon="lock-closed-outline"
                  placeholder="Password"
                  value={password}
                  onChangeText={handlePasswordChange}
                  onBlur={touchPassword}
                  error={passwordError}
                  secureTextEntry={!showPass}
                  inputRef={passwordRef}
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                  right={
                    <Pressable onPress={() => setShowPass(!showPass)} hitSlop={12}>
                      <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.text.muted} />
                    </Pressable>
                  }
                />
              </View>

              {/* Remember Me Checkbox Row */}
              <Pressable
                onPress={() => setRememberMe((prev) => !prev)}
                style={styles.rememberMeRow}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: rememberMe }}
                hitSlop={8}
              >
                <View
                  style={[
                    styles.checkbox,
                    {
                      borderColor: rememberMe ? colors.primary.default : colors.border.default,
                      backgroundColor: rememberMe ? colors.primary.default : 'transparent',
                    },
                  ]}
                >
                  {rememberMe && <Ionicons name="checkmark" size={12} color={colors.palette.white} />}
                </View>
                <Text
                  style={[
                    styles.rememberMeText,
                    {
                      color: colors.text.secondary,
                      fontFamily: typography.fontFamily.medium,
                      fontSize: typography.fontSize.sm,
                    },
                  ]}
                >
                  Remember me
                </Text>
              </Pressable>

              <View style={{ marginTop: spacing[5] }}>
                <Pressable
                  onPress={handleLogin}
                  disabled={isSubmitting}
                  accessibilityRole="button"
                  accessibilityLabel="Sign in"
                  style={({ pressed }) => [
                    { borderRadius: radius.full, overflow: 'hidden' },
                    pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
                  ]}
                >
                  <LinearGradient
                    colors={[colors.primary.default, isDark ? colors.palette.blue[700] : colors.primary.pressed]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                    style={styles.signInBtn}
                  >
                    {isSubmitting
                      ? <ActivityIndicator color={colors.palette.white} size="small" />
                      : <Text style={[styles.signInLabel, { fontFamily: typography.fontFamily.semiBold }]}>Sign in</Text>
                    }
                  </LinearGradient>
                </Pressable>
              </View>

              <Text style={[styles.hint, { color: colors.text.muted, fontFamily: typography.fontFamily.regular, fontSize: typography.fontSize.xs }]}>
                Your account is managed by your organisation.{'\n'}Contact support if you have trouble signing in.
              </Text>
            </View>

            {/* Provider Support & Social Media Channels */}
            {companyInfo &&
              (Boolean(companyInfo.hotline?.trim()) ||
                Boolean(companyInfo.whatsapp?.trim()) ||
                Boolean(companyInfo.email?.trim()) ||
                Boolean(companyInfo.facebook?.trim()) ||
                Boolean(companyInfo.instagram?.trim()) ||
                Boolean((companyInfo as any).insta?.trim()) ||
                Boolean(companyInfo.tiktok?.trim()) ||
                Boolean(companyInfo.telegram?.trim()) ||
                Boolean(companyInfo.address?.trim()) ||
                Boolean((companyInfo as any).office?.trim()) ||
                Boolean(companyInfo.website?.trim())) && (
                <View
                  style={[
                    styles.supportCard,
                    {
                      borderColor: isDark ? 'rgba(255,255,255,0.1)' : colors.border.default,
                      backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : colors.background.card,
                      borderRadius: radius.xl,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.supportTitle,
                      {
                        color: colors.text.muted,
                        fontFamily: typography.fontFamily.semiBold,
                        fontSize: typography.fontSize.xs,
                      },
                    ]}
                  >
                    CONTACT & SUPPORT
                  </Text>

                  {Boolean(companyInfo.hotline?.trim()) && (
                    <Pressable
                      onPress={() => {
                        const clean = companyInfo.hotline!.replace(/[^\d+]/g, '');
                        Linking.openURL(`tel:${clean}`).catch(() => {});
                      }}
                      style={({ pressed }) => [
                        styles.hotlineRow,
                        {
                          backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : colors.background.secondary,
                          borderColor: colors.border.default,
                          opacity: pressed ? 0.75 : 1,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.hotlineIconBadge,
                          { backgroundColor: `${colors.primary.default}20` },
                        ]}
                      >
                        <Ionicons name="call" size={14} color={colors.primary.default} />
                      </View>
                      <Text
                        style={[
                          styles.hotlineText,
                          {
                            color: colors.text.primary,
                            fontFamily: typography.fontFamily.semiBold,
                            fontSize: typography.fontSize.sm,
                          },
                        ]}
                      >
                        {companyInfo.hotline}
                      </Text>
                    </Pressable>
                  )}

                  {Boolean(companyInfo.supportHours) && (
                    <View style={styles.hoursRow}>
                      <Ionicons name="time-outline" size={13} color={colors.text.muted} style={{ marginRight: 6 }} />
                      <Text style={[styles.hoursText, { color: colors.text.secondary, fontFamily: typography.fontFamily.medium }]}>
                        {companyInfo.supportHours}
                      </Text>
                    </View>
                  )}

                  {(Boolean(companyInfo.address?.trim()) || Boolean((companyInfo as any).office?.trim())) && (
                    <View style={styles.hoursRow}>
                      <Ionicons name="location-outline" size={13} color={colors.text.muted} style={{ marginRight: 6 }} />
                      <Text style={[styles.hoursText, { color: colors.text.secondary, fontFamily: typography.fontFamily.medium }]}>
                        {companyInfo.address?.trim() || (companyInfo as any).office?.trim()}
                      </Text>
                    </View>
                  )}

                  <View style={styles.socialRow}>
                    {Boolean(companyInfo.whatsapp?.trim()) && (
                      <Pressable
                        onPress={() => {
                          const raw = companyInfo.whatsapp!.trim();
                          const url = raw.startsWith('http')
                            ? raw
                            : `https://wa.me/${raw.replace(/[^\d]/g, '')}`;
                          Linking.openURL(url).catch(() => {});
                        }}
                        style={({ pressed }) => [
                          styles.socialBtn,
                          {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.background.secondary,
                            borderColor: colors.border.default,
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}
                        accessibilityLabel="WhatsApp"
                      >
                        <Ionicons name="logo-whatsapp" size={18} color={colors.primary.default} />
                      </Pressable>
                    )}
                    {Boolean(companyInfo.facebook?.trim()) && (
                      <Pressable
                        onPress={() => {
                          const raw = companyInfo.facebook!.trim();
                          const url = raw.startsWith('http')
                            ? raw
                            : `https://facebook.com/${raw.replace(/^@/, '')}`;
                          Linking.openURL(url).catch(() => {});
                        }}
                        style={({ pressed }) => [
                          styles.socialBtn,
                          {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.background.secondary,
                            borderColor: colors.border.default,
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}
                        accessibilityLabel="Facebook"
                      >
                        <Ionicons name="logo-facebook" size={18} color={colors.primary.default} />
                      </Pressable>
                    )}
                    {Boolean(companyInfo.instagram?.trim()) && (
                      <Pressable
                        onPress={() => {
                          const raw = companyInfo.instagram!.trim();
                          const url = raw.startsWith('http')
                            ? raw
                            : `https://instagram.com/${raw.replace(/^@/, '')}`;
                          Linking.openURL(url).catch(() => {});
                        }}
                        style={({ pressed }) => [
                          styles.socialBtn,
                          {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.background.secondary,
                            borderColor: colors.border.default,
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}
                        accessibilityLabel="Instagram"
                      >
                        <Ionicons name="logo-instagram" size={18} color={colors.primary.default} />
                      </Pressable>
                    )}
                    {Boolean(companyInfo.tiktok?.trim()) && (
                      <Pressable
                        onPress={() => {
                          const raw = companyInfo.tiktok!.trim();
                          const url = raw.startsWith('http')
                            ? raw
                            : `https://tiktok.com/@${raw.replace(/^@/, '')}`;
                          Linking.openURL(url).catch(() => {});
                        }}
                        style={({ pressed }) => [
                          styles.socialBtn,
                          {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.background.secondary,
                            borderColor: colors.border.default,
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}
                        accessibilityLabel="TikTok"
                      >
                        <Ionicons name="logo-tiktok" size={18} color={colors.primary.default} />
                      </Pressable>
                    )}
                    {Boolean(companyInfo.telegram?.trim()) && (
                      <Pressable
                        onPress={() => {
                          const raw = companyInfo.telegram!.trim();
                          const url = raw.startsWith('http')
                            ? raw
                            : `https://t.me/${raw.replace(/^@/, '')}`;
                          Linking.openURL(url).catch(() => {});
                        }}
                        style={({ pressed }) => [
                          styles.socialBtn,
                          {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.background.secondary,
                            borderColor: colors.border.default,
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}
                        accessibilityLabel="Telegram"
                      >
                        <Ionicons name="paper-plane-outline" size={18} color={colors.primary.default} />
                      </Pressable>
                    )}
                    {Boolean(companyInfo.email?.trim()) && (
                      <Pressable
                        onPress={() => {
                          Linking.openURL(`mailto:${companyInfo.email!.trim()}`).catch(() => {});
                        }}
                        style={({ pressed }) => [
                          styles.socialBtn,
                          {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.background.secondary,
                            borderColor: colors.border.default,
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}
                        accessibilityLabel="Email"
                      >
                        <Ionicons name="mail-outline" size={18} color={colors.primary.default} />
                      </Pressable>
                    )}
                    {Boolean(companyInfo.website?.trim()) && (
                      <Pressable
                        onPress={() => {
                          const url = companyInfo.website?.startsWith('http')
                            ? companyInfo.website
                            : `https://${companyInfo.website}`;
                          Linking.openURL(url).catch(() => {});
                        }}
                        style={({ pressed }) => [
                          styles.socialBtn,
                          {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.background.secondary,
                            borderColor: colors.border.default,
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}
                        accessibilityLabel="Website"
                      >
                        <Ionicons name="globe-outline" size={18} color={colors.primary.default} />
                      </Pressable>
                    )}
                  </View>
                </View>
              )}

            {/* Dynamic Server URL Indicator & Config */}
            <Pressable
              onPress={() => setShowServerModal(true)}
              style={({ pressed }) => [
                styles.serverConfigRow,
                { opacity: pressed ? 0.6 : 1 },
              ]}
              accessibilityLabel="Change Server URL"
            >
              <Ionicons name="cloud-outline" size={13} color={colors.text.muted} />
              <Text
                style={[
                  styles.serverConfigText,
                  { color: colors.text.muted, fontFamily: typography.fontFamily.regular },
                ]}
                numberOfLines={1}
              >
                Server: {activeServerUrl.replace(/^https?:\/\//, '')}
              </Text>
              <Ionicons name="pencil" size={11} color={colors.primary.default} />
            </Pressable>

            <View style={styles.bottomSpacer} />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Server URL Configuration Modal */}
      <Modal
        visible={showServerModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowServerModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: isDark ? colors.background.card : colors.background.primary,
                borderColor: colors.border.default,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="server" size={20} color={colors.primary.default} />
                <Text
                  style={{
                    fontSize: 17,
                    color: colors.text.primary,
                    fontFamily: typography.fontFamily.bold,
                  }}
                >
                  Backend Server URL
                </Text>
              </View>
              <Pressable
                onPress={() => setShowServerModal(false)}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={colors.text.muted} />
              </Pressable>
            </View>

            <Text
              style={{
                fontSize: 13,
                color: colors.text.secondary,
                marginBottom: 16,
                lineHeight: 18,
                fontFamily: typography.fontFamily.regular,
              }}
            >
              Enter your public tunnel or cloud backend URL so devices in different places can connect.
            </Text>

            <View
              style={[
                styles.inputWrap,
                {
                  backgroundColor: colors.input.background,
                  borderColor: colors.border.default,
                  borderWidth: 1,
                  marginBottom: 14,
                },
              ]}
            >
              <Ionicons
                name="link-outline"
                size={18}
                color={colors.text.muted}
                style={{ marginRight: 8 }}
              />
              <RNTextInput
                style={[
                  styles.input,
                  {
                    color: colors.text.primary,
                    fontSize: 14,
                    fontFamily: typography.fontFamily.regular,
                  },
                ]}
                value={serverUrlInput}
                onChangeText={setServerUrlInput}
                placeholder="https://..."
                placeholderTextColor={colors.input.placeholder}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={{ gap: 10, marginTop: 4 }}>
              <Pressable
                onPress={() => handleSaveServerUrl()}
                style={({ pressed }) => [
                  styles.modalSaveBtn,
                  { backgroundColor: colors.primary.default, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Text
                  style={{
                    color: '#ffffff',
                    fontSize: 15,
                    fontFamily: typography.fontFamily.semiBold,
                  }}
                >
                  Save & Connect
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleSaveServerUrl(DEFAULT_PUBLIC_TUNNEL_URL)}
                style={({ pressed }) => [
                  styles.modalResetBtn,
                  {
                    borderColor: colors.border.default,
                    backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : colors.background.secondary,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={{
                    color: colors.primary.default,
                    fontSize: 12,
                    fontFamily: typography.fontFamily.medium,
                  }}
                >
                  Reset to Current Tunnel (salty-planets-thank.loca.lt)
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root:           { flex: 1 },
  safe:           { flex: 1 },
  kav:            { flex: 1 },
  scroll:         { flexGrow: 1, justifyContent: 'center', paddingTop: 32, paddingBottom: 16 },
  glow:           { position: 'absolute', width: 340, height: 340, borderRadius: 170, top: -120, alignSelf: 'center', opacity: 0.12 },
  brand:          { alignItems: 'center', marginBottom: 36, gap: 10 },
  logoRing:       { width: 80, height: 80, borderRadius: 40, borderWidth: 1.5, justifyContent: 'center', alignItems: 'center', marginBottom: 4 },
  logoDot:        { width: 60, height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center' },
  appName:        { fontSize: 26, letterSpacing: 0.5 },
  tagline:        { fontSize: 13, textAlign: 'center' },
  card:           { borderWidth: 1, padding: 28 },
  cardTitle:      { textAlign: 'center', marginBottom: 4 },
  cardSub:        { textAlign: 'center' },
  inputWrap:      { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14 },
  input:          { flex: 1 },
  fieldErrorRow:  { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5, paddingHorizontal: 4 },
  fieldErrorText: { fontSize: 12 },
  serverErrorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 16, paddingVertical: 12, paddingHorizontal: 14, borderWidth: 1, borderRadius: 12 },
  serverErrorText:{ flex: 1, fontSize: 13, lineHeight: 18 },
  signInBtn:      { height: 52, borderRadius: 999, justifyContent: 'center', alignItems: 'center' },
  signInLabel:    { color: themeColors.white, fontSize: 16, letterSpacing: 0.3 },
  rememberMeRow:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, alignSelf: 'flex-start', paddingVertical: 4 },
  checkbox:       { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  rememberMeText: { fontSize: 13 },
  hint:           { textAlign: 'center', marginTop: 20, lineHeight: 18 },
  supportCard:    { borderWidth: 1, padding: 18, marginTop: 20, alignItems: 'center', gap: 12 },
  supportTitle:   { letterSpacing: 0.8 },
  hoursRow:       { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 4 },
  hoursText:      { fontSize: 12 },
  hotlineRow:     { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
  hotlineIconBadge:{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  hotlineText:    { letterSpacing: 0.3 },
  socialRow:      { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 10 },
  socialBtn:      { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  serverConfigRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 18, paddingVertical: 6, paddingHorizontal: 12, alignSelf: 'center', borderRadius: 999 },
  serverConfigText:{ fontSize: 12, letterSpacing: 0.2 },
  modalBackdrop:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard:      { width: '100%', maxWidth: 420, borderRadius: 20, borderWidth: 1, padding: 24, elevation: 8 },
  modalHeader:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  modalSaveBtn:   { height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  modalResetBtn:  { height: 42, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bottomSpacer:   { height: 16 },
});
