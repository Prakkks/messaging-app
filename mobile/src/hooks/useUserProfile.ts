/**
 * useUserProfile.ts — Hook for managing authenticated user profile and password operations.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  fetchOwnProfileApi,
  updateOwnProfileApi,
  uploadOwnAvatarApi,
  deleteOwnAvatarApi,
  changeOwnPasswordApi,
  type UpdateProfilePayload,
} from '../api/user.api';
import { useAuthStore } from '../store/auth.store';
import type { UserProfile } from '../types/index';

export function useUserProfile() {
  const storeUser = useAuthStore((s) => s.user);
  const updateUserStore = useAuthStore((s) => s.updateUser);
  const [profile, setProfile] = useState<UserProfile | null>(storeUser);
  const [loading, setLoading] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOwnProfileApi();
      setProfile(data);
      updateUserStore(data);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, [updateUserStore]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const updateProfile = async (payload: UpdateProfilePayload) => {
    const updated = await updateOwnProfileApi(payload);
    setProfile(updated);
    updateUserStore(updated);
    return updated;
  };

  const uploadAvatar = async (avatarData: string) => {
    setAvatarLoading(true);
    try {
      const updated = await uploadOwnAvatarApi(avatarData);
      setProfile(updated);
      updateUserStore(updated);
      return updated;
    } finally {
      setAvatarLoading(false);
    }
  };

  const deleteAvatar = async () => {
    setAvatarLoading(true);
    try {
      const updated = await deleteOwnAvatarApi();
      setProfile(updated);
      updateUserStore({ avatarKey: undefined });
      return updated;
    } finally {
      setAvatarLoading(false);
    }
  };

  const changePassword = async (oldPass: string, newPass: string) => {
    await changeOwnPasswordApi(oldPass, newPass);
  };

  return {
    profile: profile ?? storeUser,
    loading,
    avatarLoading,
    error,
    refreshProfile: loadProfile,
    updateProfile,
    uploadAvatar,
    deleteAvatar,
    changePassword,
  };
}

