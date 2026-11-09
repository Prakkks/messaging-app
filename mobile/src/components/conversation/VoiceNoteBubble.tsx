/**
 * VoiceNoteBubble.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Audio Player Bubble for Voice Messages using expo-av.
 * Supports play/pause, duration tracking, audio wave visualization, and clean unmount.
 */

import React, { useState, useEffect, useRef } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AudioHelper } from '../../utils/audio';
import { useTheme } from '../../theme/index';

interface VoiceNoteBubbleProps {
  url: string;
  isMe: boolean;
  onLongPress?: () => void;
}

export function VoiceNoteBubble({ url, isMe, onLongPress }: VoiceNoteBubbleProps) {
  const { colors, typography, radius } = useTheme();

  const [sound, setSound] = useState<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [positionMillis, setPositionMillis] = useState(0);
  const [durationMillis, setDurationMillis] = useState(0);

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (sound) {
        sound.unloadAsync().catch(() => {});
      }
    };
  }, [sound]);

  const handleTogglePlayback = async () => {
    try {
      if (!AudioHelper.isAvailable()) {
        Alert.alert(
          'Playback Unavailable',
          'Voice playback requires a development or standalone build (not supported in Expo Go).'
        );
        return;
      }

      if (sound) {
        if (isPlaying) {
          await sound.pauseAsync();
          if (isMountedRef.current) setIsPlaying(false);
        } else {
          // If finished, replay from start
          if (positionMillis >= durationMillis && durationMillis > 0) {
            await sound.replayAsync();
          } else {
            await sound.playAsync();
          }
          if (isMountedRef.current) setIsPlaying(true);
        }
      } else {
        setIsLoading(true);
        await AudioHelper.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
        });

        const { sound: newSound, status } = await AudioHelper.createSoundAsync(
          { uri: url },
          { shouldPlay: true },
          (playbackStatus: any) => {
            if (!playbackStatus.isLoaded) return;
            if (isMountedRef.current) {
              setPositionMillis(playbackStatus.positionMillis || 0);
              setDurationMillis(playbackStatus.durationMillis || 0);
              setIsPlaying(playbackStatus.isPlaying);

              if (playbackStatus.didJustFinish) {
                setIsPlaying(false);
                setPositionMillis(0);
              }
            }
          },
        );

        if (isMountedRef.current) {
          setSound(newSound);
          setIsPlaying(true);
          if (status.isLoaded) {
            setDurationMillis(status.durationMillis || 0);
          }
        }
      }
    } catch (err: any) {
      console.warn('[VoiceNoteBubble] Playback error:', err?.message);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  };

  const formatTime = (millis: number) => {
    const totalSeconds = Math.floor(millis / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const progressPercent = durationMillis > 0 ? (positionMillis / durationMillis) * 100 : 0;

  return (
    <View style={styles.container}>
      <Pressable
        onPress={handleTogglePlayback}
        onLongPress={onLongPress}
        delayLongPress={240}
        style={[
          styles.playBtn,
          {
            backgroundColor: isMe ? 'rgba(255,255,255,0.25)' : colors.primary.subtle,
            borderRadius: radius.full,
          },
        ]}
      >
        {isLoading ? (
          <ActivityIndicator size="small" color={isMe ? colors.text.inverse : colors.primary.default} />
        ) : (
          <Ionicons
            name={isPlaying ? 'pause' : 'play'}
            size={18}
            color={isMe ? colors.text.inverse : colors.primary.default}
          />
        )}
      </Pressable>

      <View style={styles.waveWrap}>
        {/* Waveform visual bars */}
        <View style={styles.barsRow}>
          {[40, 70, 30, 90, 50, 80, 60, 100, 45, 85, 35, 75, 55, 65].map((h, i) => {
            const barProgress = (i / 14) * 100;
            const isPlayed = barProgress <= progressPercent;
            return (
              <View
                key={i}
                style={[
                  styles.waveBar,
                  {
                    height: (h / 100) * 22 + 4,
                    backgroundColor: isMe
                      ? isPlayed
                        ? colors.text.inverse
                        : 'rgba(255,255,255,0.4)'
                      : isPlayed
                      ? colors.primary.default
                      : colors.border.default,
                  },
                ]}
              />
            );
          })}
        </View>

        <Text
          style={[
            styles.timeText,
            {
              color: isMe ? 'rgba(255,255,255,0.85)' : colors.text.muted,
              fontFamily: typography.fontFamily.medium,
            },
          ]}
        >
          {formatTime(positionMillis || durationMillis)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    minWidth: 170,
    maxWidth: 240,
    gap: 10,
  },
  playBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 26,
    marginBottom: 2,
  },
  waveBar: {
    width: 3,
    borderRadius: 2,
  },
  timeText: {
    fontSize: 11,
  },
});

