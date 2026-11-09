/**
 * VoiceNoteBubble.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Audio Player Bubble for Voice Messages using expo-audio.
 * Supports play/pause, duration tracking, audio wave visualization, and clean unmount.
 * Fully guarded against undefined / loading states.
 */

import React, { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useTheme } from '../../theme/index';

interface VoiceNoteBubbleProps {
  url?: string | null;
  isMe: boolean;
  onLongPress?: () => void;
}

export function VoiceNoteBubble({ url, isMe, onLongPress }: VoiceNoteBubbleProps) {
  const { colors, typography, radius } = useTheme();

  // Safely extract string URL or null to prevent native player instantiation with empty string
  const cleanUrl = useMemo(() => {
    if (typeof url === 'string' && url.trim().length > 0) {
      return url.trim();
    }
    return null;
  }, [url]);

  const player = useAudioPlayer(cleanUrl);
  const status = useAudioPlayerStatus(player);

  const currentTime = status?.currentTime ?? 0;
  const duration = status?.duration ?? 0;
  const isPlaying = Boolean(status?.playing);
  const isBuffering = Boolean(status?.isBuffering);
  const isLoaded = Boolean(status?.isLoaded);

  const progressPercent = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  const handleTogglePlayback = () => {
    try {
      if (!player || !cleanUrl) return;
      if (isPlaying) {
        player.pause();
      } else {
        if (duration > 0 && currentTime >= duration) {
          player.seekTo(0);
        }
        player.play();
      }
    } catch (err: any) {
      console.warn('[VoiceNoteBubble] Playback error:', err?.message);
    }
  };

  const handleSeekTo = (pct: number) => {
    try {
      if (!player || duration <= 0) return;
      const targetSec = (pct / 100) * duration;
      player.seekTo(targetSec);
    } catch (err: any) {
      console.warn('[VoiceNoteBubble] Seek error:', err?.message);
    }
  };

  const formatTime = (secs: number) => {
    if (!secs || isNaN(secs) || !isFinite(secs)) return '0:00';
    const totalSecs = Math.floor(secs);
    const mins = Math.floor(totalSecs / 60);
    const remainderSecs = totalSecs % 60;
    return `${mins}:${remainderSecs < 10 ? '0' : ''}${remainderSecs}`;
  };

  if (!cleanUrl) {
    return (
      <View style={[styles.container, { opacity: 0.6 }]}>
        <Text style={[styles.timeText, { color: isMe ? 'rgba(255,255,255,0.7)' : colors.text.muted }]}>
          Audio unavailable
        </Text>
      </View>
    );
  }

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
        {isBuffering || (!isLoaded && cleanUrl) ? (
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
        {/* Waveform visual bars — interactive seek */}
        <View style={styles.barsRow}>
          {[40, 70, 30, 90, 50, 80, 60, 100, 45, 85, 35, 75, 55, 65].map((h, i) => {
            const barProgress = (i / 14) * 100;
            const isPlayed = barProgress <= progressPercent;
            return (
              <Pressable
                key={i}
                onPress={() => handleSeekTo(barProgress)}
                hitSlop={5}
                style={[
                  styles.waveBar,
                  {
                    height: (h / 100) * 22 + 4,
                    backgroundColor: isMe
                      ? isPlayed
                        ? colors.text.inverse
                        : 'rgba(255,255,255,0.45)'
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
          {formatTime(currentTime > 0 ? currentTime : duration)}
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
    minWidth: 175,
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
