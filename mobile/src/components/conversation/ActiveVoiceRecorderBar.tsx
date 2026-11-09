import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, colors as themeColors } from '../../theme/index';

export interface ActiveVoiceRecorderBarProps {
  durationSeconds: number;
  onCancel: () => void;
  onSend: () => void;
}

export function ActiveVoiceRecorderBar({
  durationSeconds,
  onCancel,
  onSend,
}: ActiveVoiceRecorderBarProps) {
  const { colors, typography, radius } = useTheme();

  // Pulsing recording dot animation
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0.4)).current;

  // Soundwave bars animations
  const wave1 = useRef(new Animated.Value(6)).current;
  const wave2 = useRef(new Animated.Value(14)).current;
  const wave3 = useRef(new Animated.Value(22)).current;
  const wave4 = useRef(new Animated.Value(10)).current;
  const wave5 = useRef(new Animated.Value(18)).current;
  const wave6 = useRef(new Animated.Value(8)).current;

  useEffect(() => {
    // 1. Red dot pulsing aura
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.25,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 0.85,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(glowAnim, {
          toValue: 0.25,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    // 2. Dynamic soundwave bars dance
    const createWaveLoop = (anim: Animated.Value, minH: number, maxH: number, dur: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: maxH,
            duration: dur,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: false,
          }),
          Animated.timing(anim, {
            toValue: minH,
            duration: dur,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: false,
          }),
        ])
      );
    };

    const w1 = createWaveLoop(wave1, 4, 18, 320);
    const w2 = createWaveLoop(wave2, 6, 24, 400);
    const w3 = createWaveLoop(wave3, 8, 26, 280);
    const w4 = createWaveLoop(wave4, 5, 20, 360);
    const w5 = createWaveLoop(wave5, 7, 24, 310);
    const w6 = createWaveLoop(wave6, 4, 16, 420);

    pulseLoop.start();
    glowLoop.start();
    w1.start();
    w2.start();
    w3.start();
    w4.start();
    w5.start();
    w6.start();

    return () => {
      pulseLoop.stop();
      glowLoop.stop();
      w1.stop();
      w2.stop();
      w3.stop();
      w4.stop();
      w5.stop();
      w6.stop();
    };
  }, []);

  const formatSeconds = (sec: number) => {
    const totalSecs = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background.card,
          borderTopColor: colors.border.default,
        },
      ]}
    >
      {/* Cancel / Trash Button */}
      <Pressable
        onPress={onCancel}
        hitSlop={8}
        style={({ pressed }) => [
          styles.actionBtn,
          {
            backgroundColor: pressed ? 'rgba(239, 68, 68, 0.25)' : 'rgba(239, 68, 68, 0.12)',
            borderColor: 'rgba(239, 68, 68, 0.3)',
          },
        ]}
        accessibilityLabel="Cancel recording"
      >
        <Ionicons name="trash-outline" size={19} color={themeColors.red[500]} />
      </Pressable>

      {/* Center live recording status: pulsating mic + timer + soundwave */}
      <View style={styles.centerSection}>
        {/* Pulsing Red Dot */}
        <View style={styles.micPulseContainer}>
          <Animated.View
            style={[
              styles.micGlow,
              {
                opacity: glowAnim,
                transform: [{ scale: pulseAnim }],
              },
            ]}
          />
          <View style={styles.recordingDot} />
        </View>

        {/* Stopwatch Counter */}
        <Text
          style={[
            styles.timerText,
            {
              color: colors.text.primary,
              fontFamily: typography.fontFamily.bold,
            },
          ]}
        >
          {formatSeconds(durationSeconds)}
        </Text>

        {/* Live Equalizer Soundwaves */}
        <View style={styles.waveContainer}>
          {[wave1, wave2, wave3, wave4, wave5, wave6].map((waveAnim, idx) => (
            <Animated.View
              key={idx}
              style={[
                styles.waveBar,
                {
                  height: waveAnim,
                  backgroundColor: colors.primary.default,
                },
              ]}
            />
          ))}
        </View>
      </View>

      {/* Send Voice Note Button */}
      <Pressable
        onPress={onSend}
        style={({ pressed }) => [
          styles.sendBtn,
          {
            backgroundColor: colors.primary.default,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          },
        ]}
        accessibilityLabel="Send voice message"
      >
        <Ionicons name="arrow-up" size={20} color={themeColors.white} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    minHeight: 62,
  },
  actionBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  centerSection: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 10,
  },
  micPulseContainer: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micGlow: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: themeColors.red[500],
  },
  recordingDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: themeColors.red[600],
  },
  timerText: {
    fontSize: 16,
    letterSpacing: 0.5,
    minWidth: 44,
  },
  waveContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
    height: 26,
    paddingHorizontal: 4,
  },
  waveBar: {
    width: 3.5,
    borderRadius: 2,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: themeColors.blue[600],
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 3,
  },
});

