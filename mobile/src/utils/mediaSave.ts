/**
 * mediaSave.ts — Cross-Platform Photo Saving Utility
 * ─────────────────────────────────────────────────────────────────────────────
 * Downloads remote or local photos and persists them directly into the
 * user device's Camera Roll / Photo Gallery (iOS, Android, and Web).
 */

import { Platform } from 'react-native';

export async function savePhotoToDevice(
  imageUrl: string
): Promise<{ success: boolean; message: string }> {
  try {
    if (!imageUrl) {
      return { success: false, message: 'Invalid photo URL' };
    }

    // ── 1. Web Platform Download ─────────────────────────────────────────────
    if (Platform.OS === 'web') {
      try {
        const response = await fetch(imageUrl);
        const blob = await response.blob();
        const blobUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        const filename = imageUrl.split('/').pop()?.split('?')[0] || `photo_${Date.now()}.jpg`;
        link.download = filename.endsWith('.jpg') || filename.endsWith('.png') ? filename : `${filename}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(blobUrl);
        return { success: true, message: 'Photo downloaded successfully' };
      } catch (err: any) {
        return { success: false, message: err?.message || 'Download failed on web' };
      }
    }

    // ── 2. iOS and Android Native Gallery Persistence ────────────────────────
    let FileSystem: any = null;
    let MediaLibrary: any = null;

    try {
      FileSystem = require('expo-file-system/legacy');
      MediaLibrary = require('expo-media-library/legacy');
    } catch {
      try {
        FileSystem = require('expo-file-system');
        MediaLibrary = require('expo-media-library');
      } catch {}
    }

    if (!FileSystem || !MediaLibrary) {
      return {
        success: false,
        message: 'Media saving is not supported in this client environment (e.g. Expo Go without build).',
      };
    }

    // Request permissions
    const perm = await MediaLibrary.requestPermissionsAsync();
    if (perm.status !== 'granted') {
      return {
        success: false,
        message: 'Permission to access your photo library was denied. Please enable photos in device Settings.',
      };
    }

    const rawExt = imageUrl.split('/').pop()?.split('?')[0]?.split('.').pop()?.toLowerCase();
    const ext = rawExt && ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic'].includes(rawExt) ? rawExt : 'jpg';
    const filename = `photo_${Date.now()}.${ext}`;
    const targetUri = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${filename}`;

    const downloadResult = await FileSystem.downloadAsync(imageUrl, targetUri);
    if (downloadResult.status !== 200) {
      return {
        success: false,
        message: `Failed to download image (HTTP ${downloadResult.status})`,
      };
    }

    // Persist directly into Camera Roll / Gallery
    await MediaLibrary.saveToLibraryAsync(downloadResult.uri);

    return {
      success: true,
      message: 'Photo successfully saved to your device gallery!',
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Failed to save photo to device.',
    };
  }
}

