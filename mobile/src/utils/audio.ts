/**
 * audio.ts — Modern Audio Helper using expo-audio (SDK 58)
 * ─────────────────────────────────────────────────────────────────────────────
 * Cross-platform audio management supporting recording, playback, and permissions.
 * Fully compatible with React Native New Architecture (Fabric / TurboModules).
 */

import {
  AudioModule,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  getRecordingPermissionsAsync,
  setAudioModeAsync,
  createAudioPlayer,
  type AudioPlayer,
  type AudioRecorder,
} from 'expo-audio';
import { createRecordingOptions } from 'expo-audio/build/utils/options';

export const AudioHelper = {
  isAvailable(): boolean {
    return Boolean(AudioModule);
  },

  async requestPermissionsAsync(): Promise<{ status: string; granted: boolean; canAskAgain: boolean }> {
    try {
      const res = await requestRecordingPermissionsAsync();
      return {
        status: res.status,
        granted: res.granted,
        canAskAgain: res.canAskAgain,
      };
    } catch (e: any) {
      console.warn('[AudioHelper] requestPermissionsAsync failed:', e?.message);
      return { status: 'denied', granted: false, canAskAgain: false };
    }
  },

  async getPermissionsAsync(): Promise<{ status: string; granted: boolean; canAskAgain: boolean }> {
    try {
      const res = await getRecordingPermissionsAsync();
      return {
        status: res.status,
        granted: res.granted,
        canAskAgain: res.canAskAgain,
      };
    } catch (e: any) {
      console.warn('[AudioHelper] getPermissionsAsync failed:', e?.message);
      return { status: 'denied', granted: false, canAskAgain: false };
    }
  },

  async setAudioModeAsync(options?: { allowsRecording?: boolean; playsInSilentMode?: boolean }): Promise<void> {
    try {
      await setAudioModeAsync({
        allowsRecording: options?.allowsRecording ?? false,
        playsInSilentMode: options?.playsInSilentMode ?? true,
      });
    } catch (e: any) {
      console.warn('[AudioHelper] setAudioModeAsync warning:', e?.message);
    }
  },

  async createRecordingAsync(): Promise<{ recording: AudioRecorder }> {
    const platformOptions = createRecordingOptions(RecordingPresets.HIGH_QUALITY);
    const recording = new AudioModule.AudioRecorder(platformOptions);
    await recording.prepareToRecordAsync();
    recording.record();
    return { recording };
  },

  createPlayer(source: string | { uri: string }): AudioPlayer {
    const uri = typeof source === 'string' ? source : source.uri;
    return createAudioPlayer(uri);
  },
};
