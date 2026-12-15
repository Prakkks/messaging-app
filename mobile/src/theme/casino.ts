/**
 * casino.ts — Luxury Casino / VIP Lounge Theme Tokens for Customer & Login Views.
 *
 * Keeps Admin & Super Admin UI untouched while giving Customer screens and Login
 * a rich velvet-obsidian, emerald felt, and champagne-gold VIP aesthetic.
 */

export interface CasinoPalette {
  bgGradient: [string, string, string];
  glowGold: string;
  glowEmerald: string;
  cardBg: string;
  cardSecondaryBg: string;
  cardBorder: string;
  cardGoldBorder: string;
  goldPrimary: string;
  goldLight: string;
  goldDark: string;
  goldGradient: [string, string, string];
  goldSoftBg: string;
  goldTextOnPrimary: string;
  emeraldAccent: string;
  emeraldSoftBg: string;
  emeraldBorder: string;
  headerGradient: [string, string];
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  inputBg: string;
  inputBorder: string;
  tabBarBg: string;
  tabBarBorder: string;
  tabBarActiveBg: string;
  tabBarActiveColor: string;
}

export function getCasinoPalette(isDark: boolean): CasinoPalette {
  if (isDark) {
    return {
      bgGradient: ['#06080D', '#0B1715', '#07090F'],
      glowGold: 'rgba(212, 175, 55, 0.16)',
      glowEmerald: 'rgba(16, 185, 129, 0.14)',
      cardBg: 'rgba(15, 20, 30, 0.92)',
      cardSecondaryBg: 'rgba(22, 29, 42, 0.85)',
      cardBorder: 'rgba(212, 175, 55, 0.24)',
      cardGoldBorder: 'rgba(245, 208, 97, 0.45)',
      goldPrimary: '#D4AF37',
      goldLight: '#F7DC79',
      goldDark: '#A67C1E',
      goldGradient: ['#F7DC79', '#D4AF37', '#B3871D'],
      goldSoftBg: 'rgba(212, 175, 55, 0.14)',
      goldTextOnPrimary: '#111318',
      emeraldAccent: '#10B981',
      emeraldSoftBg: 'rgba(16, 185, 129, 0.14)',
      emeraldBorder: 'rgba(16, 185, 129, 0.35)',
      headerGradient: ['#10241E', '#111827'],
      textPrimary: '#F8F5EC',
      textSecondary: '#D6CFC0',
      textMuted: '#9A9385',
      inputBg: 'rgba(255, 255, 255, 0.05)',
      inputBorder: 'rgba(212, 175, 55, 0.25)',
      tabBarBg: 'rgba(12, 16, 24, 0.92)',
      tabBarBorder: 'rgba(212, 175, 55, 0.36)',
      tabBarActiveBg: 'rgba(212, 175, 55, 0.18)',
      tabBarActiveColor: '#F7DC79',
    };
  }

  return {
    bgGradient: ['#FAF6EE', '#F1F7F4', '#F8F2E4'],
    glowGold: 'rgba(212, 175, 55, 0.18)',
    glowEmerald: 'rgba(16, 185, 129, 0.12)',
    cardBg: '#FFFDF8',
    cardSecondaryBg: '#F6F1E5',
    cardBorder: 'rgba(180, 134, 24, 0.25)',
    cardGoldBorder: 'rgba(180, 134, 24, 0.48)',
    goldPrimary: '#B8860B',
    goldLight: '#E5B946',
    goldDark: '#8F6506',
    goldGradient: ['#E8C252', '#C99822', '#A6780E'],
    goldSoftBg: 'rgba(184, 134, 11, 0.12)',
    goldTextOnPrimary: '#15120A',
    emeraldAccent: '#059669',
    emeraldSoftBg: 'rgba(5, 150, 105, 0.10)',
    emeraldBorder: 'rgba(5, 150, 105, 0.30)',
    headerGradient: ['#ECF6F1', '#FAF3E3'],
    textPrimary: '#1A1610',
    textSecondary: '#4A4336',
    textMuted: '#7A7162',
    inputBg: '#F8F4EA',
    inputBorder: 'rgba(180, 134, 24, 0.28)',
    tabBarBg: 'rgba(255, 252, 244, 0.94)',
    tabBarBorder: 'rgba(184, 134, 11, 0.35)',
    tabBarActiveBg: 'rgba(184, 134, 11, 0.14)',
    tabBarActiveColor: '#9E7006',
  };
}

