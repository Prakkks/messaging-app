/**
 * VoiceNoteBubble.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Audio Player Bubble for Voice Messages using expo-audio.
 * Supports play/pause, duration tracking, audio wave visualization, and clean unmount.
 */

import React from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useTheme } from '../../theme/index';

interface VoiceNoteBubbleProps {
  url: string;
  isMe: boolean;
  onLongPress?: () => void;
}

export function VoiceNoteBubble({ url, isMe, onLongPress }: VoiceNoteBubbleProps) {
  const { colors, typography, radius } = useTheme();

  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);

  const handleTogglePlayback = () => {
    try {
      if (status.playing) {
        player.pause();
      } else {
        if (status.duration > 0 && status.currentTime >= status.duration) {
          player.seekTo(0);
        }
        player.play();
      }
    } catch (err: any) {
      console.warn('[VoiceNoteBubble] Playback error:', err?.message);
    }
  };

  const formatTime = (seconds: number) => {
    const totalSecs = Math.floor(seconds || 0);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const currentTime = status.currentTime || 0;
  const duration = status.duration || 0;
  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const isPlaying = status.playing;
  const isBuffering = status.isBuffering;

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
        {isBuffering ? (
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
          {formatTime(currentTime || duration)}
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
