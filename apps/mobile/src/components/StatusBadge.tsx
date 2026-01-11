import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { palette } from "../lib/theme";

type BadgeVariant = "success" | "error" | "warning" | "info" | "neutral";

interface StatusBadgeProps {
  label: string;
  variant?: BadgeVariant;
  pulse?: boolean;
}

const variantColors: Record<BadgeVariant, { bg: string; text: string; dot: string }> = {
  success: {
    bg: "rgba(16, 185, 129, 0.15)",
    text: "#34d399",
    dot: "#10b981",
  },
  error: {
    bg: "rgba(239, 68, 68, 0.15)",
    text: "#f87171",
    dot: "#ef4444",
  },
  warning: {
    bg: "rgba(245, 158, 11, 0.15)",
    text: "#fbbf24",
    dot: "#f59e0b",
  },
  info: {
    bg: "rgba(59, 130, 246, 0.15)",
    text: "#60a5fa",
    dot: "#3b82f6",
  },
  neutral: {
    bg: "rgba(140, 149, 170, 0.15)",
    text: palette.muted,
    dot: palette.muted,
  },
};

export default function StatusBadge({ label, variant = "neutral", pulse = false }: StatusBadgeProps) {
  const colors = variantColors[variant];

  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }]}>
      <View style={[styles.dot, { backgroundColor: colors.dot }]} />
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
});
