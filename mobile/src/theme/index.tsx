import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  useEffect,
  type ReactNode,
} from 'react';
import { useColorScheme, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { type Theme } from './types';
import { lightColors } from './light';
import { darkColors } from './dark';
import { spacing } from './tokens/spacing';
import { typography } from './tokens/typography';
import { radius } from './tokens/radius';
import { shadows } from './tokens/shadows';
import { animation } from './tokens/animation';
import { colors } from './tokens/colors';

// ── Persistent Theme Storage ───────────────────────────────────────────────

const THEME_STORAGE_KEY = 'theme.mode';

async function getSavedThemeMode(): Promise<'light' | 'dark' | null> {
  try {
    if (Platform.OS === 'web') {
      const val = typeof window !== 'undefined' ? window.localStorage?.getItem(THEME_STORAGE_KEY) : null;
      return val === 'light' || val === 'dark' ? val : null;
    }
    const val = await SecureStore.getItemAsync(THEME_STORAGE_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

async function saveThemeMode(mode: 'light' | 'dark'): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        window.localStorage?.setItem(THEME_STORAGE_KEY, mode);
      }
      return;
    }
    await SecureStore.setItemAsync(THEME_STORAGE_KEY, mode);
  } catch {
    // Non-blocking
  }
}

// ── Context ────────────────────────────────────────────────────────────────

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (mode: 'light' | 'dark') => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

// ── Theme builder ──────────────────────────────────────────────────────────

function buildTheme(mode: 'light' | 'dark'): Theme {
  return {
    mode,
    colors:     mode === 'dark' ? darkColors : lightColors,
    palette:    colors,
    spacing,
    typography,
    radius,
    shadows,
    animation,
  };
}

// ── Provider ───────────────────────────────────────────────────────────────

interface ThemeProviderProps {
  children: ReactNode;
  /** Override system theme preference with a specific mode */
  defaultMode?: 'light' | 'dark';
}

export function ThemeProvider({ children, defaultMode }: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const [override, setOverride] = useState<'light' | 'dark' | null>(
    defaultMode ?? null,
  );

  useEffect(() => {
    let isMounted = true;
    getSavedThemeMode().then((saved) => {
      if (isMounted && saved) {
        setOverride(saved);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const mode = override ?? systemScheme ?? 'dark';

  const theme = useMemo(() => buildTheme(mode), [mode]);

  const toggleTheme = () =>
    setOverride((prev) => {
      const current = prev ?? systemScheme ?? 'dark';
      const nextMode = current === 'dark' ? 'light' : 'dark';
      void saveThemeMode(nextMode);
      return nextMode;
    });

  const setTheme = (newMode: 'light' | 'dark') => {
    setOverride(newMode);
    void saveThemeMode(newMode);
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

// ── Hook ──────────────────────────────────────────────────────────────────

/**
 * Access the current theme in any component.
 *
 * @example
 * const { colors, spacing, typography } = useTheme();
 */
export function useTheme(): Theme {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within <ThemeProvider>');
  }
  return ctx.theme;
}

/**
 * Access theme controls (toggle / set mode).
 */
export function useThemeControls(): Omit<ThemeContextValue, 'theme'> {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useThemeControls must be used within <ThemeProvider>');
  }
  return { toggleTheme: ctx.toggleTheme, setTheme: ctx.setTheme };
}

// ── Re-exports ─────────────────────────────────────────────────────────────
export type { Theme, SemanticColors } from './types';
export { colors } from './tokens/colors';
