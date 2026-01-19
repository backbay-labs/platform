import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../lib/theme";
import {
  TOOLCHAIN_COLORS,
  TOOLCHAIN_LABELS,
  PRIORITY_COLORS,
} from "../lib/kernelTypes";
import { AppStackParamList } from "../navigation/types";
import { useKernelStore } from "../state/kernelStore";
import { useBeadStore } from "../state/beadStore";
import StatusBadge from "../components/StatusBadge";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatDate(): string {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function isToday(dateString: string): boolean {
  const date = new Date(dateString);
  const today = new Date();
  return (
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear()
  );
}

interface StatCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: number | string;
  color?: string;
  onPress?: () => void;
}

function StatCard({ icon, label, value, color = palette.accent, onPress }: StatCardProps) {
  const content = (
    <View style={styles.statCard}>
      <View style={[styles.statIconContainer, { backgroundColor: `${color}20` }]}>
        <Ionicons name={icon} size={20} color={color} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );

  if (onPress) {
    return (
      <Pressable style={styles.statCardPressable} onPress={onPress}>
        {content}
      </Pressable>
    );
  }
  return content;
}

interface ActiveWorkcellPillProps {
  toolchain: string;
  title: string;
  elapsed: string;
  color: string;
}

function ActiveWorkcellPill({ toolchain, title, elapsed, color }: ActiveWorkcellPillProps) {
  return (
    <View style={styles.workcellPill}>
      <View style={[styles.workcellDot, { backgroundColor: color }]} />
      <Text style={styles.workcellToolchain}>{toolchain}</Text>
      <Text style={styles.workcellTitle} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.workcellElapsed}>{elapsed}</Text>
    </View>
  );
}

interface TodayRunCardProps {
  beadTitle: string;
  toolchain: string;
  toolchainColor: string;
  status: "success" | "failed" | "running";
  endedAt?: string;
  onPress?: () => void;
}

function TodayRunCard({
  beadTitle,
  toolchain,
  toolchainColor,
  status,
  endedAt,
  onPress,
}: TodayRunCardProps) {
  const statusVariant = status === "success" ? "success" : status === "failed" ? "error" : "info";
  const timeLabel = endedAt
    ? new Date(endedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    : "In progress";

  return (
    <Pressable style={styles.runCard} onPress={onPress}>
      <View style={styles.runCardLeft}>
        <View style={[styles.runToolchainBadge, { backgroundColor: toolchainColor }]}>
          <Text style={styles.runToolchainText}>{toolchain}</Text>
        </View>
        <Text style={styles.runTitle} numberOfLines={1}>
          {beadTitle}
        </Text>
      </View>
      <View style={styles.runCardRight}>
        <Text style={styles.runTime}>{timeLabel}</Text>
        <StatusBadge
          label={status}
          variant={statusVariant}
        />
      </View>
    </Pressable>
  );
}

interface TodayBeadCardProps {
  title: string;
  priority: string;
  priorityColor: string;
  status: string;
  onPress?: () => void;
}

function TodayBeadCard({ title, priority, priorityColor, status, onPress }: TodayBeadCardProps) {
  return (
    <Pressable style={styles.beadCard} onPress={onPress}>
      <View style={[styles.beadPriorityBar, { backgroundColor: priorityColor }]} />
      <View style={styles.beadContent}>
        <Text style={styles.beadTitle} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.beadMeta}>
          <Text style={[styles.beadPriority, { color: priorityColor }]}>{priority}</Text>
          <Text style={styles.beadStatus}>{status.replace("_", " ")}</Text>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color={palette.muted} />
    </Pressable>
  );
}

export default function TodayScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const [refreshing, setRefreshing] = useState(false);

  const {
    activeWorkcells,
    recentRuns,
    pendingBeadsCount,
    status: kernelStatus,
    isOffline,
    refresh: refreshKernel,
    triggerRun,
    isLoading: kernelLoading,
  } = useKernelStore();

  const {
    beads,
    refresh: refreshBeads,
    isLoading: beadsLoading,
  } = useBeadStore();

  // Refresh on mount
  useEffect(() => {
    refreshKernel();
    refreshBeads();
  }, [refreshKernel, refreshBeads]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refreshKernel(), refreshBeads()]);
    setRefreshing(false);
  }, [refreshKernel, refreshBeads]);

  // Today's runs
  const todayRuns = useMemo(() => {
    return recentRuns.filter((run) => isToday(run.startedAt));
  }, [recentRuns]);

  // Today's success rate
  const todayStats = useMemo(() => {
    const completed = todayRuns.filter((r) => r.status !== "running");
    const successful = completed.filter((r) => r.status === "success").length;
    const failed = completed.filter((r) => r.status === "failed").length;
    const rate = completed.length > 0 ? Math.round((successful / completed.length) * 100) : 0;
    return { completed: completed.length, successful, failed, rate };
  }, [todayRuns]);

  // Beads worked on today (updated today and not open)
  const todayBeads = useMemo(() => {
    return beads
      .filter((b) => isToday(b.updatedAt) && b.status !== "open")
      .slice(0, 5);
  }, [beads]);

  // Format elapsed time
  const formatElapsed = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const handleTriggerRun = async () => {
    await triggerRun();
  };

  const isLoading = kernelLoading || beadsLoading;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={palette.accent}
        />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.greeting}>{getGreeting()}</Text>
            <Text style={styles.date}>{formatDate()}</Text>
          </View>
          {isOffline && (
            <View style={styles.offlineBadge}>
              <Ionicons name="cloud-offline-outline" size={14} color={palette.muted} />
              <Text style={styles.offlineText}>Offline</Text>
            </View>
          )}
        </View>

        {/* Kernel status pill */}
        <View style={styles.kernelStatusPill}>
          <Ionicons
            name="hardware-chip-outline"
            size={18}
            color={kernelStatus === "running" ? palette.accent : palette.muted}
          />
          <Text style={styles.kernelStatusText}>
            Kernel {kernelStatus === "running" ? "running" : kernelStatus === "idle" ? "idle" : "offline"}
          </Text>
          {kernelStatus !== "offline" && (
            <View
              style={[
                styles.kernelDot,
                kernelStatus === "running" && styles.kernelDotActive,
              ]}
            />
          )}
        </View>
      </View>

      {/* Stats Grid */}
      <View style={styles.statsGrid}>
        <StatCard
          icon="flash-outline"
          label="Runs Today"
          value={todayRuns.length}
          color="#3b82f6"
        />
        <StatCard
          icon="checkmark-circle-outline"
          label="Success Rate"
          value={todayStats.completed > 0 ? `${todayStats.rate}%` : "—"}
          color="#10b981"
        />
        <StatCard
          icon="cube-outline"
          label="Active"
          value={activeWorkcells.length}
          color="#f59e0b"
          onPress={() => navigation.navigate("Tabs", { screen: "Kernel" })}
        />
        <StatCard
          icon="git-branch-outline"
          label="Pending"
          value={pendingBeadsCount}
          color="#8b5cf6"
          onPress={() => navigation.navigate("Tabs", { screen: "Beads" })}
        />
      </View>

      {/* Quick Action */}
      {kernelStatus !== "offline" && (
        <Pressable
          style={[styles.triggerButton, isLoading && styles.triggerButtonDisabled]}
          onPress={handleTriggerRun}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator color={palette.background} size="small" />
          ) : (
            <>
              <Ionicons name="play-circle" size={22} color={palette.background} />
              <Text style={styles.triggerButtonText}>Trigger Kernel Run</Text>
            </>
          )}
        </Pressable>
      )}

      {/* Active Workcells */}
      {activeWorkcells.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Active Workcells</Text>
            <View style={styles.liveBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          </View>
          <View style={styles.workcellsContainer}>
            {activeWorkcells.map((wc) => (
              <ActiveWorkcellPill
                key={wc.id}
                toolchain={TOOLCHAIN_LABELS[wc.toolchain]}
                title={wc.beadTitle}
                elapsed={formatElapsed(wc.elapsedSeconds)}
                color={TOOLCHAIN_COLORS[wc.toolchain]}
              />
            ))}
          </View>
          <Pressable
            style={styles.viewAllButton}
            onPress={() => navigation.navigate("Tabs", { screen: "Kernel" })}
          >
            <Text style={styles.viewAllText}>View in Kernel Dashboard</Text>
            <Ionicons name="arrow-forward" size={16} color={palette.accent} />
          </Pressable>
        </View>
      )}

      {/* Today's Runs */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Today's Runs</Text>
          {todayStats.completed > 0 && (
            <Text style={styles.sectionSubtitle}>
              {todayStats.successful} passed, {todayStats.failed} failed
            </Text>
          )}
        </View>

        {todayRuns.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="flash-outline" size={32} color={palette.muted} />
            <Text style={styles.emptyText}>No runs yet today</Text>
            <Text style={styles.emptySubtext}>Trigger a run to get started</Text>
          </View>
        ) : (
          todayRuns.slice(0, 5).map((run) => (
            <TodayRunCard
              key={run.id}
              beadTitle={run.beadTitle}
              toolchain={TOOLCHAIN_LABELS[run.toolchain]}
              toolchainColor={TOOLCHAIN_COLORS[run.toolchain]}
              status={run.status}
              endedAt={run.endedAt}
            />
          ))
        )}
      </View>

      {/* Beads Worked On */}
      {todayBeads.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Beads Worked On</Text>
            <Text style={styles.sectionSubtitle}>{todayBeads.length} today</Text>
          </View>

          {todayBeads.map((bead) => (
            <TodayBeadCard
              key={bead.id}
              title={bead.title}
              priority={bead.priority}
              priorityColor={PRIORITY_COLORS[bead.priority]}
              status={bead.status}
              onPress={() => navigation.navigate("BeadDetail", { beadId: bead.id })}
            />
          ))}

          <Pressable
            style={styles.viewAllButton}
            onPress={() => navigation.navigate("Tabs", { screen: "Beads" })}
          >
            <Text style={styles.viewAllText}>View All Beads</Text>
            <Ionicons name="arrow-forward" size={16} color={palette.accent} />
          </Pressable>
        </View>
      )}

      {/* Quick Tips - Show when idle */}
      {activeWorkcells.length === 0 && todayRuns.length === 0 && (
        <View style={styles.tipsSection}>
          <View style={styles.tipCard}>
            <Ionicons name="bulb-outline" size={24} color="#f59e0b" />
            <View style={styles.tipContent}>
              <Text style={styles.tipTitle}>Getting Started</Text>
              <Text style={styles.tipText}>
                Add beads to your work graph, then trigger a kernel run to let agents work on them autonomously.
              </Text>
            </View>
          </View>
        </View>
      )}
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
    marginBottom: 20,
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  greeting: {
    color: palette.text,
    fontSize: 28,
    fontWeight: "700",
  },
  date: {
    color: palette.muted,
    fontSize: 14,
    marginTop: 4,
  },
  offlineBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  offlineText: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: "600",
  },
  kernelStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    alignSelf: "flex-start",
    gap: 8,
    borderWidth: 1,
    borderColor: palette.border,
  },
  kernelStatusText: {
    color: palette.text,
    fontSize: 13,
    fontWeight: "500",
  },
  kernelDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.muted,
  },
  kernelDotActive: {
    backgroundColor: palette.accent,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    minWidth: "45%",
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 14,
  },
  statCardPressable: {
    flex: 1,
    minWidth: "45%",
  },
  statIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  statValue: {
    color: palette.text,
    fontSize: 24,
    fontWeight: "700",
  },
  statLabel: {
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
    marginBottom: 24,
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
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    color: palette.text,
    fontSize: 18,
    fontWeight: "700",
  },
  sectionSubtitle: {
    color: palette.muted,
    fontSize: 12,
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#ef4444",
  },
  liveText: {
    color: "#ef4444",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  workcellsContainer: {
    gap: 8,
    marginBottom: 12,
  },
  workcellPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    gap: 8,
  },
  workcellDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  workcellToolchain: {
    color: palette.text,
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  workcellTitle: {
    flex: 1,
    color: palette.muted,
    fontSize: 13,
  },
  workcellElapsed: {
    color: palette.accent,
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  viewAllButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    gap: 6,
  },
  viewAllText: {
    color: palette.accent,
    fontSize: 14,
    fontWeight: "600",
  },
  runCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: palette.surface,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: 8,
  },
  runCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 10,
  },
  runCardRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  runToolchainBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  runToolchainText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  runTitle: {
    color: palette.text,
    fontSize: 14,
    flex: 1,
  },
  runTime: {
    color: palette.muted,
    fontSize: 12,
  },
  beadCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: 8,
    overflow: "hidden",
  },
  beadPriorityBar: {
    width: 4,
    alignSelf: "stretch",
  },
  beadContent: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  beadTitle: {
    color: palette.text,
    fontSize: 14,
    fontWeight: "500",
    marginBottom: 4,
  },
  beadMeta: {
    flexDirection: "row",
    gap: 8,
  },
  beadPriority: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  beadStatus: {
    color: palette.muted,
    fontSize: 11,
    textTransform: "capitalize",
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
  tipsSection: {
    marginTop: 8,
  },
  tipCard: {
    flexDirection: "row",
    backgroundColor: "rgba(245, 158, 11, 0.1)",
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.2)",
    gap: 12,
  },
  tipContent: {
    flex: 1,
  },
  tipTitle: {
    color: "#f59e0b",
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 4,
  },
  tipText: {
    color: palette.muted,
    fontSize: 13,
    lineHeight: 18,
  },
});
