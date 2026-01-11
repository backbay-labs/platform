/**
 * ThemeContext - Theme state management and CSS variable injection
 *
 * Provides:
 * - Theme selection (industrial, nebula, solarpunk)
 * - Mode selection (default, calm, focus)
 * - CSS variable injection
 * - Reduced motion preference detection
 * - LocalStorage persistence
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import {
  type Theme,
  type ThemeId,
  type ThemeMode,
  type ModeModifiers,
  getTheme,
  getModeModifiers,
} from "./themes";

// =============================================================================
// Constants
// =============================================================================

const STORAGE_KEY = "cyntra-theme";
const STORAGE_MODE_KEY = "cyntra-theme-mode";

// =============================================================================
// Types
// =============================================================================

interface ThemeContextValue {
  // Current state
  theme: Theme;
  themeId: ThemeId;
  mode: ThemeMode;
  modifiers: ModeModifiers;

  // System preferences
  prefersReducedMotion: boolean;

  // Actions
  setTheme: (id: ThemeId) => void;
  setMode: (mode: ThemeMode) => void;
  toggleCalmMode: () => void;
  toggleFocusMode: () => void;

  // Derived state
  isCalm: boolean;
  isFocus: boolean;
  shouldReduceMotion: boolean;
  shouldShowParticles: boolean;
  shouldShowRipples: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

// =============================================================================
// CSS Variable Injection
// =============================================================================

function applyThemeCssVariables(
  theme: Theme,
  modifiers: ModeModifiers,
  mode: ThemeMode,
  prefersReducedMotion: boolean
): void {
  const root = document.documentElement;
  const { colors, motion, ambient } = theme;

  // Apply saturation modifier
  const sat = modifiers.reducedSaturation;
  const applySat = (color: string) => {
    // For OKLCH colors, we can't easily modify saturation in JS
    // We'll use CSS filter on body instead for simplicity
    return color;
  };

  // Background colors
  root.style.setProperty("--theme-void", applySat(colors.void));
  root.style.setProperty("--theme-abyss", applySat(colors.abyss));
  root.style.setProperty("--theme-obsidian", applySat(colors.obsidian));
  root.style.setProperty("--theme-slate", applySat(colors.slate));

  // Text colors
  root.style.setProperty("--theme-text-primary", colors.textPrimary);
  root.style.setProperty("--theme-text-secondary", colors.textSecondary);
  root.style.setProperty("--theme-text-tertiary", colors.textTertiary);

  // Accent colors
  root.style.setProperty("--theme-accent-primary", applySat(colors.accentPrimary));
  root.style.setProperty("--theme-accent-glow", applySat(colors.accentGlow));
  root.style.setProperty("--theme-accent-subtle", applySat(colors.accentSubtle));

  // Signal colors
  root.style.setProperty("--theme-signal-active", applySat(colors.signalActive));
  root.style.setProperty("--theme-signal-success", applySat(colors.signalSuccess));
  root.style.setProperty("--theme-signal-warning", applySat(colors.signalWarning));
  root.style.setProperty("--theme-signal-error", applySat(colors.signalError));
  root.style.setProperty("--theme-signal-info", applySat(colors.signalInfo));

  // Motion
  const motionMultiplier = modifiers.reducedMotion || prefersReducedMotion ? 0 : 1;
  root.style.setProperty("--theme-motion-fast", motionMultiplier ? motion.fast : "0ms");
  root.style.setProperty("--theme-motion-normal", motionMultiplier ? motion.normal : "0ms");
  root.style.setProperty("--theme-motion-slow", motionMultiplier ? motion.slow : "0ms");
  root.style.setProperty("--theme-spring-damping", String(motion.springDamping));
  root.style.setProperty("--theme-spring-stiffness", String(motion.springStiffness));

  // Ambient
  root.style.setProperty("--theme-ripple-primary", ambient.ripplePrimary);
  root.style.setProperty("--theme-ripple-secondary", ambient.rippleSecondary);
  root.style.setProperty("--theme-glow-intensity", String(ambient.glowIntensity * modifiers.reducedGlow));
  root.style.setProperty("--theme-particle-density", String(ambient.particleDensity));
  root.style.setProperty("--theme-particle-speed", String(ambient.particleSpeed));

  // Set data attribute for CSS selectors
  root.setAttribute("data-theme", theme.id);
  root.setAttribute("data-theme-mode", mode);

  // Apply saturation filter if reduced
  if (sat < 1) {
    root.style.setProperty("--theme-saturation-filter", `saturate(${sat})`);
  } else {
    root.style.removeProperty("--theme-saturation-filter");
  }
}

// =============================================================================
// Provider
// =============================================================================

interface ThemeProviderProps {
  children: ReactNode;
  defaultTheme?: ThemeId;
  defaultMode?: ThemeMode;
}

export function ThemeProvider({
  children,
  defaultTheme = "industrial",
  defaultMode = "default",
}: ThemeProviderProps) {
  // Load from localStorage or use defaults
  const [themeId, setThemeId] = useState<ThemeId>(() => {
    if (typeof window === "undefined") return defaultTheme;
    const stored = localStorage.getItem(STORAGE_KEY);
    return (stored as ThemeId) || defaultTheme;
  });

  const [mode, setModeState] = useState<ThemeMode>(() => {
    if (typeof window === "undefined") return defaultMode;
    const stored = localStorage.getItem(STORAGE_MODE_KEY);
    return (stored as ThemeMode) || defaultMode;
  });

  // Detect system reduced motion preference
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);

    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Derived values
  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const modifiers = useMemo(() => getModeModifiers(mode), [mode]);

  // Apply CSS variables when theme or mode changes
  useEffect(() => {
    applyThemeCssVariables(theme, modifiers, mode, prefersReducedMotion);
  }, [theme, modifiers, mode, prefersReducedMotion]);

  // Persist to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, themeId);
  }, [themeId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_MODE_KEY, mode);
  }, [mode]);

  // Actions
  const setTheme = useCallback((id: ThemeId) => {
    setThemeId(id);
  }, []);

  const setMode = useCallback((newMode: ThemeMode) => {
    setModeState(newMode);
  }, []);

  const toggleCalmMode = useCallback(() => {
    setModeState((prev) => (prev === "calm" ? "default" : "calm"));
  }, []);

  const toggleFocusMode = useCallback(() => {
    setModeState((prev) => (prev === "focus" ? "default" : "focus"));
  }, []);

  // Derived state
  const isCalm = mode === "calm";
  const isFocus = mode === "focus";
  const shouldReduceMotion = modifiers.reducedMotion || prefersReducedMotion;
  const shouldShowParticles = !modifiers.disableParticles;
  const shouldShowRipples = !modifiers.disableRipples;

  const value: ThemeContextValue = {
    theme,
    themeId,
    mode,
    modifiers,
    prefersReducedMotion,
    setTheme,
    setMode,
    toggleCalmMode,
    toggleFocusMode,
    isCalm,
    isFocus,
    shouldReduceMotion,
    shouldShowParticles,
    shouldShowRipples,
  };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

// =============================================================================
// Hooks
// =============================================================================

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}

export function useThemeColors() {
  const { theme } = useTheme();
  return theme.colors;
}

export function useThemeMotion() {
  const { theme, shouldReduceMotion } = useTheme();
  return { ...theme.motion, shouldReduceMotion };
}

export function useThemeAmbient() {
  const { theme, shouldShowParticles, shouldShowRipples } = useTheme();
  return { ...theme.ambient, shouldShowParticles, shouldShowRipples };
}
