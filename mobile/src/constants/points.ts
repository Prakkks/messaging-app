/**
 * points.ts — Centralized Customer Points Brackets, Labels & Filters (Single Source of Truth).
 *
 * Uses numeric point threshold labels (> 50, > 40, > 10, < 10) instead of medal/metal tiers.
 * Update thresholds or labels here to propagate across all inbox filters, headers, and cards.
 */

export type CustomerPointBracketKey = 'GT_50' | 'GT_40' | 'GT_10' | 'LT_10';
export type CustomerTier = CustomerPointBracketKey;

export type CustomerPointFilterKey = 'all' | 'gt_50' | 'gt_40' | 'gt_10' | 'lt_10';

export interface CustomerPointBracketConfig {
  key: CustomerPointBracketKey;
  filterKey: Exclude<CustomerPointFilterKey, 'all'>;
  /** Threshold label (e.g. '> 50', '> 40', '> 10', '< 10') */
  label: string;
  /** Filter pill label (e.g. '> 50 pts') */
  filterLabel: string;
  /** Minimum points (inclusive) for this bracket */
  minPoints: number;
  /** Maximum points (inclusive) if bounded */
  maxPoints?: number;
  light: {
    color: string;
    bgColor: string;
    borderColor: string;
  };
  dark: {
    color: string;
    bgColor: string;
    borderColor: string;
  };
}

/**
 * Single source of truth for point brackets (ordered highest to lowest).
 */
export const CUSTOMER_POINT_BRACKETS: ReadonlyArray<CustomerPointBracketConfig> = [
  {
    key: 'GT_50',
    filterKey: 'gt_50',
    label: '> 50 pts',
    filterLabel: '> 50 pts',
    minPoints: 51,
    light: {
      color: '#059669',
      bgColor: '#ECFDF5',
      borderColor: '#A7F3D0',
    },
    dark: {
      color: '#34D399',
      bgColor: 'rgba(16, 185, 129, 0.14)',
      borderColor: 'rgba(52, 211, 153, 0.35)',
    },
  },
  {
    key: 'GT_40',
    filterKey: 'gt_40',
    label: '40-50 pts',
    filterLabel: '40-50 pts',
    minPoints: 41,
    maxPoints: 50,
    light: {
      color: '#0284C7',
      bgColor: '#F0F9FF',
      borderColor: '#BAE6FD',
    },
    dark: {
      color: '#38BDF8',
      bgColor: 'rgba(14, 165, 233, 0.14)',
      borderColor: 'rgba(56, 189, 248, 0.35)',
    },
  },
  {
    key: 'GT_10',
    filterKey: 'gt_10',
    label: '10-40 pts',
    filterLabel: '10-40 pts',
    minPoints: 11,
    maxPoints: 40,
    light: {
      color: '#D97706',
      bgColor: '#FFFBEB',
      borderColor: '#FDE68A',
    },
    dark: {
      color: '#FBBF24',
      bgColor: 'rgba(245, 158, 11, 0.14)',
      borderColor: 'rgba(251, 191, 36, 0.35)',
    },
  },
  {
    key: 'LT_10',
    filterKey: 'lt_10',
    label: '0-10 pts',
    filterLabel: '0-10 pts',
    minPoints: 0,
    maxPoints: 10,
    light: {
      color: '#64748B',
      bgColor: '#F1F5F9',
      borderColor: '#CBD5E1',
    },
    dark: {
      color: '#94A3B8',
      bgColor: 'rgba(148, 163, 184, 0.12)',
      borderColor: 'rgba(148, 163, 184, 0.30)',
    },
  },
] as const;

/**
 * Filter pill options derived directly from CUSTOMER_POINT_BRACKETS.
 */
export const CUSTOMER_POINT_FILTERS: ReadonlyArray<{
  key: CustomerPointFilterKey;
  label: string;
}> = [
  { key: 'all', label: 'All Chats' },
  ...CUSTOMER_POINT_BRACKETS.map((b) => ({
    key: b.filterKey,
    label: b.label,
  })),
];

export interface CustomerRankInfo {
  tier: CustomerPointBracketKey;
  filterKey: Exclude<CustomerPointFilterKey, 'all'>;
  label: string;
  color: string;
  bgColor: string;
  borderColor: string;
  darkColor: string;
  darkBgColor: string;
  darkBorderColor: string;
  icon: string;
  minPoints: number;
  nextTier?: {
    label: string;
    pointsNeeded: number;
  };
}

/**
 * Resolves the point bracket metadata (> 50, > 40, > 10, < 10) for a given point balance.
 */
export function getCustomerRank(rawPoints?: number | null, isDark = false): CustomerRankInfo {
  const points = Math.max(0, Math.floor(rawPoints || 0));

  const matchedIndex = CUSTOMER_POINT_BRACKETS.findIndex((b) => points >= b.minPoints);
  const bracketIndex = matchedIndex >= 0 ? matchedIndex : CUSTOMER_POINT_BRACKETS.length - 1;
  const bracket = CUSTOMER_POINT_BRACKETS[bracketIndex];
  const prevHigherBracket = bracketIndex > 0 ? CUSTOMER_POINT_BRACKETS[bracketIndex - 1] : undefined;

  const currentTheme = isDark ? bracket.dark : bracket.light;

  return {
    tier: bracket.key,
    filterKey: bracket.filterKey,
    label: bracket.label,
    color: currentTheme.color,
    bgColor: currentTheme.bgColor,
    borderColor: currentTheme.borderColor,
    darkColor: bracket.dark.color,
    darkBgColor: bracket.dark.bgColor,
    darkBorderColor: bracket.dark.borderColor,
    icon: '',
    minPoints: bracket.minPoints,
    nextTier: prevHigherBracket
      ? {
          label: prevHigherBracket.label,
          pointsNeeded: Math.max(0, prevHigherBracket.minPoints - points),
        }
      : undefined,
  };
}

/**
 * Evaluates whether a customer's point score matches the selected point filter pill.
 */
export function matchesCustomerPointFilter(
  rawPoints: number | null | undefined,
  filterKey: CustomerPointFilterKey,
): boolean {
  if (filterKey === 'all') return true;
  const points = Math.max(0, Math.floor(rawPoints || 0));

  switch (filterKey) {
    case 'gt_50':
      return points > 50;
    case 'gt_40':
      return points > 40;
    case 'gt_10':
      return points > 10;
    case 'lt_10':
      return points <= 10;
    default:
      return true;
  }
}

