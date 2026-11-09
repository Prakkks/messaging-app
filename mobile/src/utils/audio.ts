/**
 * audio.ts — Safe, Defensive Audio Helper for expo-av
 * ─────────────────────────────────────────────────────────────────────────────
 * Prevents top-level crashes in Expo Go where ExponentAV native binary is absent.
 * Gracefully reports availability and wraps audio recording & playback.
 */

import { Alert } from 'react-native';

let NativeAudio: any = null;
let isAudioAvailable = false;

try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const av = require('expo-av');
  if (av && av.Audio) {
    NativeAudio = av.Audio;
    isAudioAvailable = Boolean(av.Audio.Recording && av.Audio.Sound);
  }
} catch (err: any) {
  console.warn('[Audio] expo-av is not supported in this runtime environment (e.g. Expo Go):', err?.message);
}

export const AudioHelper = {
  isAvailable(): boolean {
    return isAudioAvailable && NativeAudio !== null;
  },

  async requestPermissionsAsync(): Promise<{ status: string; granted: boolean; canAskAgain: boolean }> {
    if (!NativeAudio) {
      return { status: 'denied', granted: false, canAskAgain: false };
    }
    try {
      return await NativeAudio.requestPermissionsAsync();
    } catch (e: any) {
      console.warn('[AudioHelper] requestPermissionsAsync failed:', e?.message);
      return { status: 'denied', granted: false, canAskAgain: false };
    }
  },

  async setAudioModeAsync(mode: Record<string, any>): Promise<void> {
    if (!NativeAudio) return;
    try {
      await NativeAudio.setAudioModeAsync(mode);
    } catch (e: any) {
      console.warn('[AudioHelper] setAudioModeAsync warning:', e?.message);
    }
  },

  async createRecordingAsync(): Promise<{ recording: any }> {
    if (!NativeAudio?.Recording) {
      throw new Error('Audio recording is not supported in Expo Go. Please use a development build.');
    }
    const presets = NativeAudio.RecordingOptionsPresets?.HIGH_QUALITY ?? {};
    return NativeAudio.Recording.createAsync(presets);
  },

  async createSoundAsync(
    source: { uri: string },
    initialStatus: Record<string, any>,
    onPlaybackStatusUpdate?: (status: any) => void
  ): Promise<{ sound: any; status: any }> {
    if (!NativeAudio?.Sound) {
      throw new Error('Audio playback is not supported in Expo Go. Please use a development build.');
    }
    return NativeAudio.Sound.createAsync(source, initialStatus, onPlaybackStatusUpdate);
  },

  get NativeAudio() {
    return NativeAudio;
  },
};

