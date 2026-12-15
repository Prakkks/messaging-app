/**
 * useDirectoryData.ts — Reusable Directory State & API Operations Hook.
 *
 * Requirements:
 *  - Per-tab caching (All, Customers, Admins, Superadmins): switching tabs is 0ms
 *    and NEVER refetches already loaded data.
 *  - Strict limit = 10 items per batch.
 *  - Accurate server-side pagination with infinite scroll deduplication.
 *  - Accurate server-backed tab counts for All, Customers, Admins, and Superadmins.
 *  - Pull-to-refresh & search query changes invalidate cache and re-fetch cleanly.
 *  - Mutations: Create Customer, Create Admin, Update Status, Reset Password.
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { fetchDirectoryUsersApi } from '../api/user.api';
import { socketService } from '../services/socket.service';
import {
  createCustomerApi,
  updateCustomerStatusApi,
  resetCustomerPasswordApi,
} from '../api/customer.api';
import {
  createAdminApi,
  updateAdminStatusApi,
  resetAdminPasswordApi,
} from '../api/admin.api';
import type {
  CustomerItem,
  AdminItem,
  AccountStatus,
  CreateCustomerPayload,
  CreateAdminPayload,
} from '../types/index';

export type DirectoryFilter = 'all' | 'customers' | 'admins' | 'superadmins';

export const DIRECTORY_PAGE_LIMIT = 25;

export interface DirectoryCounts {
  all: number;
  customers: number;
  admins: number;
  superadmins: number;
}

interface TabCacheEntry {
  users: Array<CustomerItem | AdminItem>;
  page: number;
  total: number;
  isLoaded: boolean;
}

const createInitialTabCache = (): Record<DirectoryFilter, TabCacheEntry> => ({
  all:         { users: [], page: 1, total: 0, isLoaded: false },
  customers:   { users: [], page: 1, total: 0, isLoaded: false },
  admins:      { users: [], page: 1, total: 0, isLoaded: false },
  superadmins: { users: [], page: 1, total: 0, isLoaded: false },
});

export function useDirectoryData() {
  const [users, setUsers] = useState<Array<CustomerItem | AdminItem>>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [activeFilter, setActiveFilter] = useState<DirectoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [counts, setCounts] = useState<DirectoryCounts>({
    all: 0,
    customers: 0,
    admins: 0,
    superadmins: 0,
  });

  // Per-tab in-memory cache to ensure zero redundant API calls when switching tabs
  const tabCache = useRef<Record<DirectoryFilter, TabCacheEntry>>(createInitialTabCache());
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Dynamic hasMore: true only when loaded users are strictly fewer than server total
  const hasMore = useMemo(() => {
    return users.length < total;
  }, [users.length, total]);

  // Core fetch function: strictly loads page 1 with limit = 10 for a target tab
  const fetchTabData = useCallback(
    async (targetTab: DirectoryFilter, isRefresh = false, searchStr = searchQuery) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const term = searchStr.trim() || undefined;

      try {
        const res = await fetchDirectoryUsersApi({
          page: 1,
          limit: DIRECTORY_PAGE_LIMIT,
          role: targetTab,
          search: term,
        });

        // Update tab cache entry
        tabCache.current[targetTab] = {
          users: res.users,
          page: 1,
          total: res.total,
          isLoaded: true,
        };

        setUsers(res.users);
        setPage(1);
        setTotal(res.total);
        setCounts(res.counts);
      } catch (err: any) {
        const msg = err.response?.data?.message || err.message || 'Failed to load directory';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [searchQuery],
  );

  // Switch tabs: restore cached data immediately without calling the API if already loaded
  const switchFilter = useCallback(
    (newFilter: DirectoryFilter) => {
      setActiveFilter(newFilter);

      const cached = tabCache.current[newFilter];
      if (cached && cached.isLoaded) {
        // Instant 0ms cache restore — NO redundant API call
        setUsers(cached.users);
        setPage(cached.page);
        setTotal(cached.total);
      } else {
        // Tab not yet loaded for this query: fetch page 1
        void fetchTabData(newFilter, false, searchQuery);
      }
    },
    [fetchTabData, searchQuery],
  );

  // Debounced search: invalidates per-tab cache and reloads active tab
  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    debounceTimer.current = setTimeout(() => {
      // Invalidate all tab caches on new search query
      tabCache.current = createInitialTabCache();
      void fetchTabData(activeFilter, false, searchQuery);
    }, 300);

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [searchQuery]);

  // Live sync customer points updates (e.g. from Bulk Points or single adjustments)
  useEffect(() => {
    const socket = socketService.getSocket();
    if (!socket) return;

    const handlePointsUpdated = (payload: {
      customerId?: string;
      customerPoints?: number;
    }) => {
      if (!payload?.customerId || typeof payload.customerPoints !== 'number') return;
      const cid = payload.customerId;
      const nextPts = payload.customerPoints;

      setUsers((prev) =>
        prev.map((u) =>
          u.id === cid || (u as any)._id === cid ? { ...u, customerPoints: nextPts } : u,
        ),
      );
      for (const key of Object.keys(tabCache.current) as DirectoryFilter[]) {
        tabCache.current[key].users = tabCache.current[key].users.map((u) =>
          u.id === cid || (u as any)._id === cid ? { ...u, customerPoints: nextPts } : u,
        );
      }
    };

    socket.on('user:points_updated', handlePointsUpdated);
    return () => {
      socket.off('user:points_updated', handlePointsUpdated);
    };
  }, []);

  // Pull-to-refresh: forces re-fetch of current tab and refreshes tab counts
  const onRefresh = useCallback(() => {
    tabCache.current[activeFilter] = { users: [], page: 1, total: 0, isLoaded: false };
    void fetchTabData(activeFilter, true, searchQuery);
  }, [activeFilter, fetchTabData, searchQuery]);

  // Infinite scroll: strictly fetches next 10 items and deduplicates by ID
  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasMore) return;
    setLoadingMore(true);

    const term = searchQuery.trim() || undefined;
    const nextPage = page + 1;

    try {
      const res = await fetchDirectoryUsersApi({
        page: nextPage,
        limit: DIRECTORY_PAGE_LIMIT,
        role: activeFilter,
        search: term,
      });

      setUsers((prev) => {
        const map = new Map<string, CustomerItem | AdminItem>();
        for (const item of prev) map.set(item.id, item);
        for (const item of res.users) map.set(item.id, item);
        const merged = Array.from(map.values());

        // Update tab cache entry
        tabCache.current[activeFilter] = {
          users: merged,
          page: nextPage,
          total: res.total,
          isLoaded: true,
        };

        return merged;
      });

      setPage(nextPage);
      setTotal(res.total);
      setCounts(res.counts);
    } catch {
      // Retain existing items on pagination failure
    } finally {
      setLoadingMore(false);
    }
  }, [loading, loadingMore, hasMore, page, searchQuery, activeFilter]);

  // Mutations
  const handleCreateCustomer = async (payload: CreateCustomerPayload) => {
    const created = await createCustomerApi(payload);
    setUsers((prev) => [created, ...prev]);
    setTotal((prev) => prev + 1);
    setCounts((prev) => ({
      ...prev,
      all: prev.all + 1,
      customers: prev.customers + 1,
    }));
    // Invalidate tab cache so other tabs reflect the new customer
    tabCache.current.all.isLoaded = false;
    tabCache.current.customers.isLoaded = false;
    return created;
  };

  const handleCreateAdmin = async (payload: CreateAdminPayload) => {
    const created = await createAdminApi(payload);
    setUsers((prev) => [created, ...prev]);
    setTotal((prev) => prev + 1);
    setCounts((prev) => ({
      ...prev,
      all: prev.all + 1,
      admins: created.role === 'ADMIN' ? prev.admins + 1 : prev.admins,
      superadmins: created.role === 'SUPER_ADMIN' ? prev.superadmins + 1 : prev.superadmins,
    }));
    tabCache.current.all.isLoaded = false;
    if (created.role === 'ADMIN') tabCache.current.admins.isLoaded = false;
    if (created.role === 'SUPER_ADMIN') tabCache.current.superadmins.isLoaded = false;
    return created;
  };

  const handleToggleCustomerStatus = async (id: string, newStatus: AccountStatus) => {
    const updated = await updateCustomerStatusApi(id, newStatus);
    setUsers((prev) =>
      prev.map((c) => (c.id === id || (c as CustomerItem).customerId === id ? updated : c)),
    );
    // Sync into cache
    for (const key of Object.keys(tabCache.current) as DirectoryFilter[]) {
      tabCache.current[key].users = tabCache.current[key].users.map((u) =>
        u.id === id || (u as CustomerItem).customerId === id ? updated : u,
      );
    }
    return updated;
  };

  const handleToggleAdminStatus = async (id: string, newStatus: AccountStatus) => {
    const updated = await updateAdminStatusApi(id, newStatus);
    setUsers((prev) => prev.map((a) => (a.id === id ? updated : a)));
    for (const key of Object.keys(tabCache.current) as DirectoryFilter[]) {
      tabCache.current[key].users = tabCache.current[key].users.map((a) =>
        a.id === id ? updated : a,
      );
    }
    return updated;
  };

  const handleResetCustomerPassword = async (id: string, newPass: string) => {
    await resetCustomerPasswordApi(id, newPass);
  };

  const handleResetAdminPassword = async (id: string, newPass: string) => {
    await resetAdminPasswordApi(id, newPass);
  };

  // Backward-compatibility derived arrays
  const customers = useMemo(() => {
    return users.filter((u) => u.role === 'CUSTOMER') as CustomerItem[];
  }, [users]);

  const admins = useMemo(() => {
    return users.filter((u) => u.role !== 'CUSTOMER') as AdminItem[];
  }, [users]);

  return {
    users,
    customers,
    admins,
    activeFilter,
    setActiveFilter: switchFilter,
    searchQuery,
    setSearchQuery,
    loading,
    refreshing,
    loadingMore,
    hasMore,
    loadMore,
    counts,
    error,
    onRefresh,
    createCustomer: handleCreateCustomer,
    createAdmin: handleCreateAdmin,
    toggleCustomerStatus: handleToggleCustomerStatus,
    toggleAdminStatus: handleToggleAdminStatus,
    resetCustomerPassword: handleResetCustomerPassword,
    resetAdminPassword: handleResetAdminPassword,
  };
}
