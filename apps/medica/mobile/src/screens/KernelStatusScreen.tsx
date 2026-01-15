import React, { useCallback, useEffect } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../lib/theme";
import { useKernelStore } from "../state/kernelStore";
import StatusBadge from "../components/StatusBadge";
import WorkcellCard from "../components/WorkcellCard";
import RunHistoryCard from "../components/RunHistoryCard";

function KernelHeader() {
  const { status, version, lastPingAt, pendingBeadsCount, isOffline, isConnected, activeWorkcells } =
    useKernelStore();

  const statusVariant =
    status === "running"
      ? "success"
      : status === "idle"
      ? "info"
      : status === "error"
      ? "error"
      : "neutral";

  const statusLabel =
    status === "running"
      ? "Running"
      : status === "idle"
      ? "Idle"
      : status === "error"
      ? "Error"
      : "Offline";

  return (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        <View style={styles.kernelIcon}>
          <Ionicons
            name="hardware-chip-outline"
            size={28}
            color={status === "running" ? palette.accent : palette.muted}
          />
        </View>
        <View style={styles.headerText}>
          <View style={styles.headerTitleRow}>
            <Text style={styles.headerTitle}>Cyntra Kernel</Text>
            {isOffline && (
              <View style={styles.offlineBadge}>
                <Ionicons name="cloud-offline-outline" size={12} color={palette.muted} />
                <Text style={styles.offlineText}>Offline</Text>
              </View>
            )}
            {!isOffline && (
              <View style={[styles.connectionDot, isConnected && styles.connectionDotActive]} />
            )}
          </View>
          {version && <Text style={styles.version}>v{version}</Text>}
        </View>
        <StatusBadge label={statusLabel} variant={statusVariant} />
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{pendingBeadsCount}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{activeWorkcells.length}</Text>
          <Text style={styles.statLabel}>Active</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>
            {lastPingAt ? formatPingTime(lastPingAt) : "—"}
          </Text>
          <Text style={styles.statLabel}>Last ping</Text>
        </View>
      </View>
    </View>
  );
}

function formatPingTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const secs = Math.floor(diff / 1000);
  if (secs < 5) return "now";
  if (secs < 60) return `${secs}s`;
  return `${Math.floor(secs / 60)}m`;
}

export default function KernelStatusScreen() {
  const {
    activeWorkcells,
    recentRuns,
    isLoading,
    error,
    refresh,
    connect,
    disconnect,
    killWorkcell,
    triggerRun,
    status,
  } = useKernelStore();

  // Connect WebSocket on mount
  useEffect(() => {
    refresh();
    connect();

    return () => {
      disconnect();
    };
  }, [refresh, connect, disconnect]);

  // Auto-refresh every 10 seconds as fallback
  useEffect(() => {
    const interval = setInterval(() => {
      refresh();
    }, 10000);

    return () => clearInterval(interval);
  }, [refresh]);

  const onRefresh = useCallback(() => {
    refresh();
  }, [refresh]);

  const handleKillWorkcell = useCallback(
    (workcellId: string) => {
      killWorkcell(workcellId);
    },
    [killWorkcell]
  );

  const handleTriggerRun = useCallback(async () => {
    await triggerRun();
  }, [triggerRun]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={isLoading}
          onRefresh={onRefresh}
          tintColor={palette.accent}
          colors={[palette.accent]}
        />
      }
    >
      <KernelHeader />

      {error && (
        <View style={styles.errorBanner}>
          <Ionicons name="warning-outline" size={16} color="#f87171" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {/* Trigger Run Button */}
      {status !== "offline" && (
        <Pressable
          style={[styles.triggerButton, isLoading && styles.triggerButtonDisabled]}
          onPress={handleTriggerRun}
          disabled={isLoading}
        >
          <Ionicons name="play-circle" size={22} color={palette.background} />
          <Text style={styles.triggerButtonText}>Trigger Run</Text>
        </Pressable>
      )}

      {/* Active Workcells */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Active Workcells</Text>
          {activeWorkcells.length > 0 && (
            <View style={styles.countBadge}>
              <Text style={styles.countText}>{activeWorkcells.length}</Text>
            </View>
          )}
        </View>

        {isLoading && activeWorkcells.length === 0 ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator color={palette.accent} />
          </View>
        ) : activeWorkcells.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="cube-outline" size={32} color={palette.muted} />
            <Text style={styles.emptyText}>No active workcells</Text>
            <Text style={styles.emptySubtext}>
              Kernel is idle or not connected
            </Text>
          </View>
        ) : (
          activeWorkcells.map((wc) => (
            <WorkcellCard key={wc.id} workcell={wc} onKill={handleKillWorkcell} />
          ))
        )}
      </View>

      {/* Recent Runs */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Runs</Text>
        </View>

        {recentRuns.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="time-outline" size={32} color={palette.muted} />
            <Text style={styles.emptyText}>No recent runs</Text>
          </View>
        ) : (
          recentRuns.map((run) => <RunHistoryCard key={run.id} run={run} />)
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.background,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  header: {
    backgroundColor: palette.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 16,
    marginBottom: 20,
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  kernelIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "rgba(93, 228, 199, 0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  headerText: {
    flex: 1,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerTitle: {
    color: palette.text,
    fontSize: 18,
    fontWeight: "700",
  },
  offlineBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: palette.border,
    gap: 4,
  },
  offlineText: {
    color: palette.muted,
    fontSize: 10,
    fontWeight: "600",
  },
  connectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.muted,
  },
  connectionDotActive: {
    backgroundColor: palette.accent,
  },
  version: {
    color: palette.muted,
    fontSize: 12,
    marginTop: 2,
  },
  triggerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.accent,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    marginBottom: 20,
    gap: 8,
  },
  triggerButtonDisabled: {
    opacity: 0.5,
  },
  triggerButtonText: {
    color: palette.background,
    fontSize: 16,
    fontWeight: "700",
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  statItem: {
    alignItems: "center",
  },
  statValue: {
    color: palette.text,
    fontSize: 20,
    fontWeight: "700",
  },
  statLabel: {
    color: palette.muted,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: palette.border,
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    gap: 8,
  },
  sectionTitle: {
    color: palette.text,
    fontSize: 16,
    fontWeight: "700",
  },
  countBadge: {
    backgroundColor: palette.accent,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  countText: {
    color: palette.background,
    fontSize: 12,
    fontWeight: "700",
  },
  loadingContainer: {
    padding: 32,
    alignItems: "center",
  },
  emptyState: {
    alignItems: "center",
    padding: 32,
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    borderStyle: "dashed",
  },
  emptyText: {
    color: palette.text,
    fontSize: 14,
    fontWeight: "600",
    marginTop: 12,
  },
  emptySubtext: {
    color: palette.muted,
    fontSize: 12,
    marginTop: 4,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(239, 68, 68, 0.1)",
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    gap: 8,
  },
  errorText: {
    color: "#f87171",
    fontSize: 13,
    flex: 1,
  },
});
