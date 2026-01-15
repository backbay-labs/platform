import React from "react";
import { StyleSheet, Text, View, Pressable } from "react-native";
import { palette, cardShadow } from "../lib/theme";
import { KernelRun, TOOLCHAIN_LABELS, TOOLCHAIN_COLORS, GateResult } from "../lib/kernelTypes";

interface RunHistoryCardProps {
  run: KernelRun;
  onPress?: () => void;
}

function formatTimeAgo(isoDate: string): string {
  const diff = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);

  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function GatePip({ gate }: { gate: GateResult }) {
  const color =
    gate.status === "passed"
      ? "#10b981"
      : gate.status === "failed"
      ? "#ef4444"
      : palette.muted;

  return (
    <View style={styles.gatePipContainer}>
      <View style={[styles.gatePip, { backgroundColor: color }]} />
      <Text style={styles.gateName}>{gate.name}</Text>
    </View>
  );
}

export default function RunHistoryCard({ run, onPress }: RunHistoryCardProps) {
  const toolchainColor = TOOLCHAIN_COLORS[run.toolchain];
  const statusColor = run.status === "success" ? "#10b981" : "#ef4444";

  return (
    <Pressable
      style={({ pressed }) => [
        styles.card,
        cardShadow,
        pressed && styles.cardPressed,
      ]}
      onPress={onPress}
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
          <Text style={styles.title} numberOfLines={1}>
            {run.beadTitle}
          </Text>
        </View>
        <Text style={styles.timeAgo}>{formatTimeAgo(run.startedAt)}</Text>
      </View>

      <View style={styles.row}>
        <View style={[styles.toolchainPill, { borderColor: toolchainColor }]}>
          <Text style={[styles.toolchainText, { color: toolchainColor }]}>
            {TOOLCHAIN_LABELS[run.toolchain]}
          </Text>
        </View>

        <View style={styles.gates}>
          {run.gates.map((gate) => (
            <GatePip key={gate.name} gate={gate} />
          ))}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 12,
    marginBottom: 8,
  },
  cardPressed: {
    opacity: 0.8,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  title: {
    color: palette.text,
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
  },
  timeAgo: {
    color: palette.muted,
    fontSize: 12,
    marginLeft: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  toolchainPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  toolchainText: {
    fontSize: 10,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  gates: {
    flexDirection: "row",
    gap: 12,
  },
  gatePipContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  gatePip: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  gateName: {
    color: palette.muted,
    fontSize: 10,
    textTransform: "lowercase",
  },
});
