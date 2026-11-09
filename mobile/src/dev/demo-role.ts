/**
 * dev/demo-role.ts — Decommissioned for production authentication.
 */
import type { UserProfile, UserRole } from '../types/index';

export const DEMO_ROLES: UserRole[] = ['CUSTOMER', 'ADMIN', 'SUPER_ADMIN'];

export const useDevRoleStore = () => ({
  devRole: 'CUSTOMER' as UserRole,
  cycleRole: () => {},
  setDevRole: () => {},
  getDemoProfile: () => null as unknown as UserProfile,
});
