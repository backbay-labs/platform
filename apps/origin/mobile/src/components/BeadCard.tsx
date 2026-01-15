import React from "react";
import { StyleSheet, Text, View, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette, cardShadow } from "../lib/theme";
import {
  Bead,
  BeadPriority,
  PRIORITY_COLORS,
  STATUS_COLORS,
  TOOLCHAIN_LABELS,
  TOOLCHAIN_COLORS,
  SIZE_LABELS,
} from "../lib/kernelTypes";

interface BeadCardProps {
  bead: Bead;
  onPress?: () => void;
  onPriorityPress?: () => void;
  onToolchainPress?: () => void;
}

function PriorityIndicator({ priority }: { priority: BeadPriority }) {
  const color = PRIORITY_COLORS[priority];
  const icons: Record<BeadPriority, keyof typeof Ionicons.glyphMap> = {
    critical: "alert-circle",
    high: "arrow-up-circle",
    medium: "remove-circle",
    low: "arrow-down-circle",
  };

  return (
    <View style={[styles.priorityIndicator, { backgroundColor: color }]}>
      <Ionicons name={icons[priority]} size={12} color="#fff" />
    </View>
  );
}

function formatTimeAgo(isoDate: string): string {
  const diff = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (hours < 24) return `${hours}h`;
  return `${days}d`;
}

export default function BeadCard({
  bead,
  onPress,
  onPriorityPress,
  onToolchainPress,
}: BeadCardProps) {
  const statusColor = STATUS_COLORS[bead.status];

  return (
    <Pressable
      style={({ pressed }) => [
        styles.card,
        cardShadow,
        pressed && styles.cardPressed,
      ]}
      onPress={onPress}
    >
      {/* Priority stripe on left edge */}
      <View
        style={[
          styles.priorityStripe,
          { backgroundColor: PRIORITY_COLORS[bead.priority] },
        ]}
      />

      <View style={styles.content}>
        {/* Header row */}
        <View style={styles.header}>
          <Pressable
            onPress={onPriorityPress}
            hitSlop={8}
            style={styles.priorityButton}
          >
            <PriorityIndicator priority={bead.priority} />
          </Pressable>

          <View style={[styles.statusBadge, { backgroundColor: `${statusColor}20` }]}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.statusText, { color: statusColor }]}>
              {bead.status.replace("_", " ")}
            </Text>
          </View>

          <Text style={styles.timeAgo}>{formatTimeAgo(bead.updatedAt)}</Text>
        </View>

        {/* Title */}
        <Text style={styles.title} numberOfLines={2}>
          {bead.title}
        </Text>

        {/* Meta row */}
        <View style={styles.metaRow}>
          {/* Toolchain hint */}
          <Pressable onPress={onToolchainPress} hitSlop={8}>
            {bead.toolchainHint ? (
              <View
                style={[
                  styles.toolchainBadge,
                  { borderColor: TOOLCHAIN_COLORS[bead.toolchainHint] },
                ]}
              >
                <Text
                  style={[
                    styles.toolchainText,
                    { color: TOOLCHAIN_COLORS[bead.toolchainHint] },
                  ]}
                >
                  {TOOLCHAIN_LABELS[bead.toolchainHint]}
                </Text>
              </View>
            ) : (
              <View style={styles.noToolchain}>
                <Ionicons name="add-circle-outline" size={14} color={palette.muted} />
                <Text style={styles.noToolchainText}>Assign</Text>
              </View>
            )}
          </Pressable>

          {/* Size badge */}
          {bead.size && (
            <View style={styles.sizeBadge}>
              <Text style={styles.sizeText}>{SIZE_LABELS[bead.size]}</Text>
            </View>
          )}

          {/* Run count */}
          {bead.runCount > 0 && (
            <View style={styles.runInfo}>
              <Ionicons
                name={bead.lastRunStatus === "success" ? "checkmark-circle" : "close-circle"}
                size={14}
                color={bead.lastRunStatus === "success" ? "#10b981" : "#ef4444"}
              />
              <Text style={styles.runCount}>{bead.runCount}</Text>
            </View>
          )}

          {/* Tags */}
          <View style={styles.tags}>
            {bead.tags.slice(0, 2).map((tag) => (
              <View key={tag} style={styles.tag}>
                <Text style={styles.tagText}>{tag}</Text>
              </View>
            ))}
            {bead.tags.length > 2 && (
              <Text style={styles.moreTags}>+{bead.tags.length - 2}</Text>
            )}
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: 10,
    flexDirection: "row",
    overflow: "hidden",
  },
  cardPressed: {
    opacity: 0.85,
  },
  priorityStripe: {
    width: 4,
  },
  content: {
    flex: 1,
    padding: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    gap: 8,
  },
  priorityButton: {
    marginRight: 4,
  },
  priorityIndicator: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 4,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  timeAgo: {
    color: palette.muted,
    fontSize: 11,
    marginLeft: "auto",
  },
  title: {
    color: palette.text,
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
    marginBottom: 10,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  toolchainBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  toolchainText: {
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  noToolchain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  noToolchainText: {
    color: palette.muted,
    fontSize: 11,
  },
  sizeBadge: {
    backgroundColor: palette.background,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  sizeText: {
    color: palette.muted,
    fontSize: 10,
    fontWeight: "700",
  },
  runInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  runCount: {
    color: palette.muted,
    fontSize: 11,
  },
  tags: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginLeft: "auto",
  },
  tag: {
    backgroundColor: "rgba(93, 228, 199, 0.1)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  tagText: {
    color: palette.accent,
    fontSize: 10,
  },
  moreTags: {
    color: palette.muted,
    fontSize: 10,
  },
});
