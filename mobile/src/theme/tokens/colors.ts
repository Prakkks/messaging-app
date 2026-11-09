/**
 * Primitive color palette.
 * These are the ONLY places hex values live in the entire app.
 * Never import this directly in components — use semantic theme colors instead.
 */
export const colors = {
  // ── Brand blue (iMessage / modern messaging feel) ────────────────────────
  blue: {
    950: '#03071E',
    900: '#0D1B2A',
    800: '#1B2838',
    700: '#243447',
    600: '#2563EB',
    500: '#3B82F6',
    400: '#60A5FA',
    300: '#93C5FD',
    200: '#BFDBFE',
    100: '#DBEAFE',
    50:  '#EFF6FF',
  },

  // ── Indigo / deep purple accent ───────────────────────────────────────────
  indigo: {
    700: '#3730A3',
    600: '#4F46E5',
    500: '#6366F1',
    400: '#818CF8',
    100: '#E0E7FF',
  },

  // ── Teal / messaging green (WhatsApp-inspired) ────────────────────────────
  teal: {
    600: '#0D9488',
    500: '#14B8A6',
    400: '#2DD4BF',
    100: '#CCFBF1',
  },

  // ── Amber (warm accent / notifications) ───────────────────────────────────
  amber: {
    600: '#D97706',
    500: '#F59E0B',
    400: '#FCD34D',
    100: '#FEF3C7',
  },

  // ── Purple / Violet (SuperAdmin accent / media) ───────────────────────────
  purple: {
    800: '#5B21B6',
    700: '#6D28D9',
    600: '#7C3AED',
    500: '#8B5CF6',
    400: '#A78BFA',
    100: '#EDE9FE',
  },

  // ── Pink / Rose (Media / video accent) ────────────────────────────────────
  pink: {
    600: '#DB2777',
    500: '#EC4899',
    400: '#F472B6',
    100: '#FCE7F3',
  },

  // ── Cyan / Sky (Accent & highlight) ───────────────────────────────────────
  cyan: {
    600: '#0891B2',
    500: '#06B6D4',
    400: '#22D3EE',
    300: '#67E8F9',
    100: '#CFFAFE',
  },

  sky: {
    700: '#0369A1',
    600: '#0284C7',
    500: '#0EA5E9',
    400: '#38BDF8',
    100: '#E0F2FE',
  },

  // ── Brand & Gradient stops ────────────────────────────────────────────────
  brand: {
    darkBg: '#0A0F1E',
    darkCard: '#0D1B3E',
    superAdminDark: '#130D2E',
    adminDark: '#1E3A5F',
  },

  // ── Semantic status ────────────────────────────────────────────────────────
  green: {
    whatsapp: '#25D366',
    600: '#16A34A',
    500: '#22C55E',
    400: '#4ADE80',
    100: '#DCFCE7',
  },

  red: {
    600: '#DC2626',
    500: '#EF4444',
    400: '#F87171',
    100: '#FEE2E2',
  },

  // ── Neutral / slate ────────────────────────────────────────────────────────
  slate: {
    950: '#020617',
    900: '#0F172A',
    800: '#1E293B',
    700: '#334155',
    600: '#475569',
    500: '#64748B',
    400: '#94A3B8',
    300: '#CBD5E1',
    200: '#E2E8F0',
    100: '#F1F5F9',
    50:  '#F8FAFC',
  },

  // ── Absolute ───────────────────────────────────────────────────────────────
  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
} as const;

export type ColorPalette = typeof colors;
