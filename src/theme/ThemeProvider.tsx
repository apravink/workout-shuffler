import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import { getTheme, type Theme, type ThemeMode } from './tokens';

export interface ThemeContextValue {
  readonly theme: Theme;
  readonly mode: ThemeMode;
  readonly setMode: (mode: ThemeMode) => void;
  readonly toggleMode: () => void;
}

export interface ThemeProviderProps {
  readonly initialMode?: ThemeMode;
  readonly mode?: ThemeMode;
  readonly onModeChange?: (mode: ThemeMode) => void;
  readonly children: ReactNode;
}

const noop = (): void => {
  // Intentional no-op when useTheme() is called outside ThemeProvider.
};

const FALLBACK_THEME_CONTEXT: ThemeContextValue = {
  theme: getTheme('dark'),
  mode: 'dark',
  setMode: noop,
  toggleMode: noop,
};

const ThemeContext = createContext<ThemeContextValue>(FALLBACK_THEME_CONTEXT);

/**
 * Provides the active DES-001 theme (`dark` default, `light` switchable) to descendant components.
 * Supports both uncontrolled (`initialMode`) and controlled (`mode` + `onModeChange`) usage.
 */
export function ThemeProvider({
  initialMode = 'dark',
  mode: controlledMode,
  onModeChange,
  children,
}: ThemeProviderProps): ReactNode {
  const [uncontrolledMode, setUncontrolledMode] = useState<ThemeMode>(initialMode);
  const activeMode: ThemeMode = controlledMode ?? uncontrolledMode;

  const setMode = useCallback(
    (nextMode: ThemeMode) => {
      if (controlledMode === undefined) {
        setUncontrolledMode(nextMode);
      }
      onModeChange?.(nextMode);
    },
    [controlledMode, onModeChange],
  );

  const toggleMode = useCallback(() => {
    setMode(activeMode === 'dark' ? 'light' : 'dark');
  }, [activeMode, setMode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: getTheme(activeMode),
      mode: activeMode,
      setMode,
      toggleMode,
    }),
    [activeMode, setMode, toggleMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Returns the active theme context value, falling back to `getTheme('dark')` outside a provider.
 */
export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
