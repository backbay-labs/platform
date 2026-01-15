import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { palette, cardShadow } from "../lib/theme";
import { formatDateTime, formatDurationMinutes } from "../lib/time";
import { Run } from "../lib/types";
import PrimaryButton from "./PrimaryButton";
import RealmBadge from "./RealmBadge";

interface RunCardProps {
  run: Run;
  onPress?: () => void;
  actionLabel?: string;
  onActionPress?: () => void;
  subtitle?: string;
}

export default function RunCard({ run, subtitle, onPress, actionLabel, onActionPress }: RunCardProps) {
  const statusLabel = run.status === "active" ? "Active" : run.status === "paused" ? "Paused" : "Completed";

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>{run.title}</Text>
          <Text style={styles.meta}>
            {statusLabel} • {formatDurationMinutes(run.durationMinutes)}
          </Text>
          <Text style={styles.meta}>{subtitle ?? formatDateTime(run.createdAt)}</Text>
        </View>
        <RealmBadge realmId={run.realmId} />
      </View>

      {onActionPress && actionLabel ? (
        <PrimaryButton
          title={actionLabel}
          onPress={onActionPress}
          variant="secondary"
          style={styles.actionButton}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    backgroundColor: palette.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: 12,
    ...cardShadow
  },
  pressed: {
    opacity: 0.92
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12
  },
  title: {
    color: palette.text,
    fontSize: 18,
    fontWeight: "700"
  },
  meta: {
    color: palette.muted,
    marginTop: 4,
    fontSize: 13
  },
  actionButton: {
    marginTop: 12
  }
});
