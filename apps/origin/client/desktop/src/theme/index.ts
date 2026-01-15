/**
 * Theme System
 *
 * Exports theme context, hooks, and components.
 */

export { ThemeProvider, useTheme, useThemeColors, useThemeMotion, useThemeAmbient } from "./ThemeContext";
export { ThemeSwitcher } from "./ThemeSwitcher";
export {
  type Theme,
  type ThemeId,
  type ThemeMode,
  type ThemeColors,
  type ThemeMotion,
  type ThemeAmbient,
  type ModeModifiers,
  getTheme,
  getModeModifiers,
  themes,
  industrialTheme,
  nebulaTheme,
  solarpunkTheme,
} from "./themes";
