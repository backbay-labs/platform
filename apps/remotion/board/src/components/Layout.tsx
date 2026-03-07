import type React from "react";

export const colors = {
  bg: "#111114",
  surface: "#1a1a1f",
  border: "#2a2a30",
  text: "#f0ebe3",
  textMuted: "#8a8a8f",
  accent: "#c9a84c",
  accentDim: "#8b6d2e",
  danger: "#dc2626",
  success: "#16a34a",
};

export const buttonStyle: React.CSSProperties = {
  padding: "6px 14px",
  border: `1px solid ${colors.border}`,
  borderRadius: 6,
  background: colors.surface,
  color: colors.text,
  fontSize: 13,
  cursor: "pointer",
  transition: "border-color 0.15s, background 0.15s",
};

export const buttonAccentStyle: React.CSSProperties = {
  ...buttonStyle,
  borderColor: colors.accent,
  color: colors.accent,
};

export const buttonDangerStyle: React.CSSProperties = {
  ...buttonStyle,
  borderColor: colors.danger,
  color: colors.danger,
};

export const buttonSuccessStyle: React.CSSProperties = {
  ...buttonStyle,
  borderColor: colors.success,
  color: colors.success,
};

export const cardStyle: React.CSSProperties = {
  background: colors.surface,
  border: `1px solid ${colors.border}`,
  borderRadius: 10,
  overflow: "hidden",
};

export const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 10px",
  border: `1px solid ${colors.border}`,
  borderRadius: 6,
  background: colors.bg,
  color: colors.text,
  fontSize: 13,
  outline: "none",
  transition: "border-color 0.15s",
};

export const selectStyle: React.CSSProperties = {
  ...inputStyle,
  cursor: "pointer",
  appearance: "auto" as React.CSSProperties["appearance"],
};

export const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 12,
  color: colors.textMuted,
  marginBottom: 4,
};

export const badgeStyle: React.CSSProperties = {
  display: "inline-block",
  padding: "2px 8px",
  borderRadius: 4,
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: 0.5,
  textTransform: "uppercase" as React.CSSProperties["textTransform"],
};

export const overlayStyle: React.CSSProperties = {
  position: "fixed",
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  background: "rgba(0,0,0,0.6)",
  zIndex: 100,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
