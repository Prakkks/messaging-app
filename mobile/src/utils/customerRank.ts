/**
 * customerRank.ts — Re-exports centralized customer point brackets & helpers from constants/points.ts.
 */

export {
  type CustomerPointBracketKey,
  type CustomerTier,
  type CustomerPointFilterKey,
  type CustomerPointBracketConfig,
  type CustomerRankInfo,
  CUSTOMER_POINT_BRACKETS,
  CUSTOMER_POINT_FILTERS,
  getCustomerRank,
  matchesCustomerPointFilter,
} from '../constants/points';
