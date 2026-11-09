/**
 * customer.types.ts — Customer Management Types (Single Source of Truth).
 */

import type { AccountStatus } from './user.types';

export interface CustomerItem {
  id:              string;
  customerId:      string;
  username:        string;
  displayName:     string;
  email?:          string;
  avatarKey?:      string;
  role:            'CUSTOMER';
  accountStatus:   AccountStatus;
  businessStatus?: string;
  adminNotes?:     string;
  customerPoints?: number;
  pointsHistory?:  Array<{
    action: 'ADD' | 'SUBTRACT';
    points: number;
    reason?: string;
    adjustedAt: string;
    balanceAfter: number;
  }>;
  conversationId?: string;
  createdAt:       string;
  updatedAt?:      string;
}

export interface CreateCustomerPayload {
  name:         string;
  customerId?:  string;
  password:     string;
  email?:       string;
  adminNotes?:  string;
}

export interface UpdateCustomerPayload {
  name?:           string;
  displayName?:    string;
  email?:          string;
  businessStatus?: string;
  adminNotes?:     string;
  accountStatus?:  AccountStatus;
}

export interface AdjustCustomerPointsPayload {
  action: 'ADD' | 'SUBTRACT';
  points: number;
  reason?: string;
}

export interface CustomerListResponse {
  customers:  CustomerItem[];
  total:      number;
  page:       number;
  limit:      number;
  totalPages: number;
}

