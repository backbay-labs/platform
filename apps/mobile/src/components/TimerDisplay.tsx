import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { palette } from "../lib/theme";
import { formatClockFromSeconds } from "../lib/time";

interface TimerDisplayProps {
  remainingSeconds: number;
  statusLabel?: string;
}

export default function TimerDisplay({ remainingSeconds, statusLabel }: TimerDisplayProps) {
  return (
    <View style={styles.container}>
      {statusLabel ? <Text style={styles.status}>{statusLabel}</Text> : null}
      <Text style={styles.time}>{formatClockFromSeconds(remainingSeconds)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    paddingVertical: 16
  },
  status: {
    color: palette.muted,
    marginBottom: 4,
    letterSpacing: 1
  },
  time: {
    fontSize: 56,
    fontWeight: "700",
    color: palette.text
  }
});
