import React, { createContext, useContext, useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { usePathname } from 'expo-router';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import { playCasinoWelcomeSfx } from '../../utils/casinoSfx';

const CASINO_VIBES_SOURCE = require('../../../assets/audio/casino_vibes.wav');

interface CustomerLoungeAudioContextValue {
  isPlaying: boolean;
}

const CustomerLoungeAudioContext = createContext<CustomerLoungeAudioContextValue>({
  isPlaying: true,
});

export function useCustomerLoungeAudio() {
  return useContext(CustomerLoungeAudioContext);
}

/**
 * Automatically plays the calm GTA-style VIP casino lounge music by default
 * while the customer is on the Customer Dashboard. Pauses gracefully when
 * entering a voice/media conversation or backgrounding the app, and stops on logout.
 */
export function CustomerLoungeAudioProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isInConversation = Boolean(pathname && pathname.includes('conversation'));
  const appStateRef = useRef<AppStateStatus>((AppState.currentState as AppStateStatus) || 'active');
  const welcomePlayedRef = useRef(false);

  const player = useAudioPlayer(CASINO_VIBES_SOURCE);
  const status = useAudioPlayerStatus(player);

  // Configure audio session & start default lounge music immediately on Customer mount
  useEffect(() => {
    let active = true;

    const startDefaultLoungeAudio = async () => {
      try {
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
          interruptionMode: 'mixWithOthers',
        });
      } catch {
        // Non-blocking
      }

      if (!active) return;

      if (!welcomePlayedRef.current) {
        welcomePlayedRef.current = true;
        playCasinoWelcomeSfx();
      }

      if (appStateRef.current === 'active' && !isInConversation) {
        try {
          player.loop = true;
          player.volume = 0.38;
          player.play();
        } catch {}
      }
    };

    void startDefaultLoungeAudio();

    return () => {
      active = false;
      try {
        player.pause();
      } catch {}
    };
  }, [player]);

  // Keep loop & volume locked and auto-resume if loaded inside dashboard
  useEffect(() => {
    try {
      player.loop = true;
      player.volume = 0.38;
      if (
        status?.isLoaded &&
        !status?.playing &&
        appStateRef.current === 'active' &&
        !isInConversation
      ) {
        player.play();
      }
    } catch {}
  }, [player, status?.isLoaded, status?.playing, isInConversation]);

  // Pause when entering 1-on-1 conversation (so voice notes & media stay clear)
  useEffect(() => {
    try {
      if (isInConversation) {
        player.pause();
      } else if (appStateRef.current === 'active') {
        player.loop = true;
        player.volume = 0.38;
        player.play();
      }
    } catch {}
  }, [isInConversation, player]);

  // Pause when app is backgrounded/minimized and resume when returning
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      appStateRef.current = nextState;
      try {
        if (nextState === 'active' && !isInConversation) {
          player.loop = true;
          player.volume = 0.38;
          player.play();
        } else if (nextState !== 'active') {
          player.pause();
        }
      } catch {}
    });
    return () => {
      sub.remove();
    };
  }, [isInConversation, player]);

  return (
    <CustomerLoungeAudioContext.Provider value={{ isPlaying: Boolean(status?.playing) }}>
      {children}
    </CustomerLoungeAudioContext.Provider>
  );
}
