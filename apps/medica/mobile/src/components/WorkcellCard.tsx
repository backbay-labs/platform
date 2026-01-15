import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette, cardShadow } from "../lib/theme";
import { Workcell, TOOLCHAIN_LABELS, TOOLCHAIN_COLORS } from "../lib/kernelTypes";
import StatusBadge from "./StatusBadge";

interface WorkcellCardProps {
  workcell: Workcell;
  onKill?: (workcellId: string) => void;
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function WorkcellCard({ workcell, onKill }: WorkcellCardProps) {
  const [elapsed, setElapsed] = useState(workcell.elapsedSeconds);
  const [isKilling, setIsKilling] = useState(false);

  useEffect(() => {
    if (workcell.status !== "running") return;

    const interval = setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [workcell.status]);

  const handleKill = () => {
    if (onKill && !isKilling) {
      setIsKilling(true);
      onKill(workcell.id);
    }
  };

  const toolchainColor = TOOLCHAIN_COLORS[workcell.toolchain];
  const statusVariant =
    workcell.status === "running"
      ? "info"
      : workcell.status === "success"
      ? "success"
      : workcell.status === "failed"
      ? "error"
      : workcell.status === "killed"
      ? "neutral"
      : "neutral";

  const isKilled = workcell.status === "killed" || isKilling;

  return (
    <View style={[styles.card, cardShadow, isKilled && styles.cardKilled]}>
      <View style={styles.header}>
        <View style={[styles.toolchainBadge, { backgroundColor: toolchainColor }]}>
          <Text style={styles.toolchainText}>
            {TOOLCHAIN_LABELS[workcell.toolchain]}
          </Text>
        </View>
        <View style={styles.headerActions}>
          {onKill && workcell.status === "running" && !isKilled && (
            <Pressable
              style={styles.killButton}
              onPress={handleKill}
              hitSlop={8}
            >
              <Ionicons name="stop-circle-outline" size={20} color="#ef4444" />
            </Pressable>
          )}
          <StatusBadge
            label={isKilled ? "killed" : workcell.status}
            variant={isKilled ? "neutral" : statusVariant}
          />
        </View>
      </View>

      <Text style={[styles.title, isKilled && styles.textKilled]} numberOfLines={2}>
        {workcell.beadTitle}
      </Text>

      <View style={styles.meta}>
        <Text style={[styles.branch, isKilled && styles.textKilled]}>
          {workcell.branch}
        </Text>
        <Text style={[styles.elapsed, isKilled && styles.textKilled]}>
          {formatElapsed(elapsed)}
        </Text>
      </View>

      {workcell.currentStep && !isKilled && (
        <View style={styles.stepContainer}>
          <View style={styles.stepDot} />
          <Text style={styles.stepText} numberOfLines={1}>
            {workcell.currentStep}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 14,
    marginBottom: 12,
  },
  cardKilled: {
    opacity: 0.5,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  killButton: {
    padding: 4,
  },
  textKilled: {
    textDecorationLine: "line-through",
    color: palette.muted,
  },
  toolchainBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  toolchainText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  title: {
    color: palette.text,
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 8,
    lineHeight: 20,
  },
  meta: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  branch: {
    color: palette.muted,
    fontSize: 12,
    fontFamily: "monospace",
  },
  elapsed: {
    color: palette.accent,
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  stepContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: palette.border,
    gap: 8,
  },
  stepDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: palette.accent,
  },
  stepText: {
    color: palette.muted,
    fontSize: 12,
    flex: 1,
  },
});
