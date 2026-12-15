import { createAudioPlayer, preload, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

const CHIP_SFX_SOURCE = require('../../assets/audio/casino_chip.wav');
const WELCOME_SFX_SOURCE = require('../../assets/audio/casino_welcome.wav');

try {
  void preload(CHIP_SFX_SOURCE);
  void preload(WELCOME_SFX_SOURCE);
} catch {
  // Non-blocking preload fallback
}

let chipPlayer: AudioPlayer | null = null;
let welcomePlayer: AudioPlayer | null = null;
let audioModeReady = false;

async function ensureSfxAudioMode(): Promise<void> {
  if (audioModeReady) return;
  audioModeReady = true;
  try {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
    });
  } catch {
    audioModeReady = false;
  }
}

export function playCasinoChipSfx(): void {
  try {
    void ensureSfxAudioMode();
    if (!chipPlayer) {
      chipPlayer = createAudioPlayer(CHIP_SFX_SOURCE);
      chipPlayer.loop = false;
      chipPlayer.volume = 0.55;
    }
    void chipPlayer.seekTo(0).catch(() => {});
    chipPlayer.play();
  } catch {
    // Non-blocking SFX
  }
}

export function playCasinoWelcomeSfx(): void {
  try {
    void ensureSfxAudioMode();
    if (!welcomePlayer) {
      welcomePlayer = createAudioPlayer(WELCOME_SFX_SOURCE);
      welcomePlayer.loop = false;
      welcomePlayer.volume = 0.65;
    }
    void welcomePlayer.seekTo(0).catch(() => {});
    welcomePlayer.play();
  } catch {
    // Non-blocking SFX
  }
}

