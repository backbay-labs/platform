import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../lib/theme";
import {
  KernelRun,
  ToolchainId,
  TOOLCHAIN_COLORS,
  TOOLCHAIN_LABELS,
} from "../lib/kernelTypes";
import { useKernelStore } from "../state/kernelStore";
import { AppStackParamList } from "../navigation/types";
import StatusBadge from "../components/StatusBadge";
import FilterChips from "../components/FilterChips";

type DateRange = "all" | "today" | "week" | "month";
type StatusFilter = "all" | "success" | "failed";
type ToolchainFilter = "all" | ToolchainId;

const DATE_RANGE_OPTIONS = [
  { value: "all" as const, label: "All Time" },
  { value: "today" as const, label: "Today" },
  { value: "week" as const, label: "This Week" },
  { value: "month" as const, label: "This Month" },
];

const STATUS_OPTIONS = [
  { value: "all" as const, label: "All" },
  { value: "success" as const, label: "Passed", color: "#10b981" },
  { value: "failed" as const, label: "Failed", color: "#ef4444" },
];

const TOOLCHAIN_OPTIONS = [
  { value: "all" as const, label: "All" },
  { value: "claude" as const, label: "Claude", color: TOOLCHAIN_COLORS.claude },
  { value: "codex" as const, label: "Codex", color: TOOLCHAIN_COLORS.codex },
  { value: "opencode" as const, label: "OpenCode", color: TOOLCHAIN_COLORS.opencode },
  { value: "crush" as const, label: "Crush", color: TOOLCHAIN_COLORS.crush },
];

function isToday(date: Date): boolean {
  const today = new Date();
  return (
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear()
  );
}

function isYesterday(date: Date): boolean {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return (
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear()
  );
}

function isThisWeek(date: Date): boolean {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  return date >= weekAgo;
}

function isThisMonth(date: Date): boolean {
  const now = new Date();
  return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
}

function getDateSection(dateStr: string): string {
  const date = new Date(dateStr);
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  if (isThisWeek(date)) return "This Week";
  if (isThisMonth(date)) return "This Month";
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function formatRunTime(startedAt: string, endedAt?: string): string {
  const start = new Date(startedAt);
  const timeStr = start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

  if (!endedAt) return timeStr;

  const end = new Date(endedAt);
  const durationMs = end.getTime() - start.getTime();
  const durationMins = Math.round(durationMs / 60000);

  if (durationMins < 1) return `${timeStr} • <1m`;
  if (durationMins < 60) return `${timeStr} • ${durationMins}m`;
  const hours = Math.floor(durationMins / 60);
  const mins = durationMins % 60;
  return `${timeStr} • ${hours}h ${mins}m`;
}

interface SummaryStatsProps {
  runs: KernelRun[];
  dateRange: DateRange;
}

function SummaryStats({ runs, dateRange }: SummaryStatsProps) {
  const stats = useMemo(() => {
    const total = runs.length;
    const successful = runs.filter((r) => r.status === "success").length;
    const failed = runs.filter((r) => r.status === "failed").length;
    const rate = total > 0 ? Math.round((successful / total) * 100) : 0;

    // Calculate total duration
    let totalDurationMs = 0;
    runs.forEach((run) => {
      if (run.endedAt) {
        totalDurationMs += new Date(run.endedAt).getTime() - new Date(run.startedAt).getTime();
      }
    });
    const totalMins = Math.round(totalDurationMs / 60000);
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const durationStr = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

    return { total, successful, failed, rate, durationStr };
  }, [runs]);

  const rangeLabel = dateRange === "all" ? "All time" :
    dateRange === "today" ? "Today" :
    dateRange === "week" ? "This week" : "This month";

  return (
    <View style={styles.summaryContainer}>
      <Text style={styles.summaryTitle}>{rangeLabel} Summary</Text>
      <View style={styles.summaryGrid}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{stats.total}</Text>
          <Text style={styles.summaryLabel}>Total Runs</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={[styles.summaryValue, { color: "#10b981" }]}>{stats.successful}</Text>
          <Text style={styles.summaryLabel}>Passed</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={[styles.summaryValue, { color: "#ef4444" }]}>{stats.failed}</Text>
          <Text style={styles.summaryLabel}>Failed</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={[styles.summaryValue, { color: palette.accent }]}>{stats.rate}%</Text>
          <Text style={styles.summaryLabel}>Success</Text>
        </View>
      </View>
      <View style={styles.durationRow}>
        <Ionicons name="time-outline" size={14} color={palette.muted} />
        <Text style={styles.durationText}>Total compute time: {stats.durationStr}</Text>
      </View>
    </View>
  );
}

interface RunHistoryCardProps {
  run: KernelRun;
  onPress?: () => void;
  isExpanded: boolean;
}

function RunHistoryCard({ run, onPress, isExpanded }: RunHistoryCardProps) {
  const statusVariant = run.status === "success" ? "success" : run.status === "failed" ? "error" : "info";
  const toolchainColor = TOOLCHAIN_COLORS[run.toolchain];

  const passedGates = run.gates.filter((g) => g.status === "passed").length;
  const failedGates = run.gates.filter((g) => g.status === "failed").length;
  const totalGates = run.gates.length;

  return (
    <Pressable style={styles.runCard} onPress={onPress}>
      <View style={styles.runCardHeader}>
        <View style={styles.runCardLeft}>
          <View style={[styles.toolchainBadge, { backgroundColor: toolchainColor }]}>
            <Text style={styles.toolchainText}>{TOOLCHAIN_LABELS[run.toolchain]}</Text>
          </View>
          <StatusBadge label={run.status} variant={statusVariant} />
        </View>
        <Text style={styles.runTime}>{formatRunTime(run.startedAt, run.endedAt)}</Text>
      </View>

      <Text style={styles.runTitle} numberOfLines={isExpanded ? undefined : 1}>
        {run.beadTitle}
      </Text>

      {/* Gate summary */}
      <View style={styles.gatesRow}>
        <View style={styles.gatePips}>
          {run.gates.map((gate, i) => (
            <View
              key={i}
              style={[
                styles.gatePip,
                gate.status === "passed" && styles.gatePipPassed,
                gate.status === "failed" && styles.gatePipFailed,
                gate.status === "skipped" && styles.gatePipSkipped,
              ]}
            />
          ))}
        </View>
        <Text style={styles.gatesSummary}>
          {passedGates}/{totalGates} gates
          {failedGates > 0 && ` • ${failedGates} failed`}
        </Text>
        <Ionicons
          name={isExpanded ? "chevron-up" : "chevron-down"}
          size={16}
          color={palette.muted}
        />
      </View>

      {/* Expanded gate details */}
      {isExpanded && (
        <View style={styles.gateDetails}>
          {run.gates.map((gate, i) => (
            <View key={i} style={styles.gateDetailRow}>
              <Ionicons
                name={
                  gate.status === "passed"
                    ? "checkmark-circle"
                    : gate.status === "failed"
                    ? "close-circle"
                    : "remove-circle"
                }
                size={16}
                color={
                  gate.status === "passed"
                    ? "#10b981"
                    : gate.status === "failed"
                    ? "#ef4444"
                    : palette.muted
                }
              />
              <Text style={styles.gateName}>{gate.name}</Text>
              {gate.message && (
                <Text style={styles.gateMessage} numberOfLines={1}>
                  {gate.message}
                </Text>
              )}
            </View>
          ))}
        </View>
      )}
    </Pressable>
  );
}

interface RunSection {
  title: string;
  data: KernelRun[];
}

export default function HistoryScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { recentRuns, refresh, isLoading, isOffline } = useKernelStore();
  const [refreshing, setRefreshing] = useState(false);

  const [dateRange, setDateRange] = useState<DateRange>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [toolchainFilter, setToolchainFilter] = useState<ToolchainFilter>("all");
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  // Filter runs
  const filteredRuns = useMemo(() => {
    return recentRuns.filter((run) => {
      // Date range filter
      const runDate = new Date(run.startedAt);
      if (dateRange === "today" && !isToday(runDate)) return false;
      if (dateRange === "week" && !isThisWeek(runDate)) return false;
      if (dateRange === "month" && !isThisMonth(runDate)) return false;

      // Status filter
      if (statusFilter !== "all" && run.status !== statusFilter) return false;

      // Toolchain filter
      if (toolchainFilter !== "all" && run.toolchain !== toolchainFilter) return false;

      return true;
    });
  }, [recentRuns, dateRange, statusFilter, toolchainFilter]);

  // Group runs by date section
  const sections = useMemo((): RunSection[] => {
    const groups: Record<string, KernelRun[]> = {};

    filteredRuns.forEach((run) => {
      const section = getDateSection(run.startedAt);
      if (!groups[section]) {
        groups[section] = [];
      }
      groups[section].push(run);
    });

    // Sort sections by recency
    const sectionOrder = ["Today", "Yesterday", "This Week", "This Month"];
    const sortedSections: RunSection[] = [];

    sectionOrder.forEach((title) => {
      if (groups[title]) {
        sortedSections.push({ title, data: groups[title] });
        delete groups[title];
      }
    });

    // Add remaining sections (older months)
    Object.keys(groups)
      .sort((a, b) => {
        // Parse month/year and sort descending
        const dateA = new Date(a);
        const dateB = new Date(b);
        return dateB.getTime() - dateA.getTime();
      })
      .forEach((title) => {
        sortedSections.push({ title, data: groups[title] });
      });

    return sortedSections;
  }, [filteredRuns]);

  const handleRunPress = (runId: string) => {
    setExpandedRunId(expandedRunId === runId ? null : runId);
  };

  const hasActiveFilters = dateRange !== "all" || statusFilter !== "all" || toolchainFilter !== "all";

  const clearFilters = () => {
    setDateRange("all");
    setStatusFilter("all");
    setToolchainFilter("all");
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>History</Text>
          {isOffline && (
            <View style={styles.offlineBadge}>
              <Ionicons name="cloud-offline-outline" size={14} color={palette.muted} />
              <Text style={styles.offlineText}>Offline</Text>
            </View>
          )}
        </View>
        <Text style={styles.subtitle}>Kernel run history</Text>
      </View>

      {/* Filters */}
      <View style={styles.filtersContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersScroll}
        >
          <FilterChips
            options={DATE_RANGE_OPTIONS}
            selected={dateRange}
            onChange={(v) => setDateRange(v as DateRange)}
          />
        </ScrollView>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersScroll}
        >
          <FilterChips
            options={STATUS_OPTIONS}
            selected={statusFilter}
            onChange={(v) => setStatusFilter(v as StatusFilter)}
          />
          <View style={styles.filterSpacer} />
          <FilterChips
            options={TOOLCHAIN_OPTIONS}
            selected={toolchainFilter}
            onChange={(v) => setToolchainFilter(v as ToolchainFilter)}
          />
        </ScrollView>
        {hasActiveFilters && (
          <Pressable style={styles.clearFiltersButton} onPress={clearFilters}>
            <Ionicons name="close-circle" size={14} color={palette.accent} />
            <Text style={styles.clearFiltersText}>Clear filters</Text>
          </Pressable>
        )}
      </View>

      {/* Summary */}
      <SummaryStats runs={filteredRuns} dateRange={dateRange} />

      {/* Run List */}
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <RunHistoryCard
            run={item}
            onPress={() => handleRunPress(item.id)}
            isExpanded={expandedRunId === item.id}
          />
        )}
        renderSectionHeader={({ section: { title } }) => (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{title}</Text>
          </View>
        )}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={palette.accent}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="document-text-outline" size={48} color={palette.muted} />
            <Text style={styles.emptyText}>No runs found</Text>
            <Text style={styles.emptySubtext}>
              {hasActiveFilters
                ? "Try adjusting your filters"
                : "Trigger a kernel run to see history"}
            </Text>
          </View>
        }
        stickySectionHeadersEnabled={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.background,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  title: {
    color: palette.text,
    fontSize: 28,
    fontWeight: "700",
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
  subtitle: {
    color: palette.muted,
    fontSize: 14,
    marginTop: 4,
  },
  filtersContainer: {
    paddingBottom: 12,
  },
  filtersScroll: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  filterSpacer: {
    width: 16,
  },
  clearFiltersButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginLeft: 16,
    paddingVertical: 4,
    gap: 4,
  },
  clearFiltersText: {
    color: palette.accent,
    fontSize: 12,
    fontWeight: "500",
  },
  summaryContainer: {
    marginHorizontal: 16,
    marginBottom: 16,
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 14,
  },
  summaryTitle: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  summaryGrid: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
  },
  summaryItem: {
    alignItems: "center",
  },
  summaryValue: {
    color: palette.text,
    fontSize: 20,
    fontWeight: "700",
  },
  summaryLabel: {
    color: palette.muted,
    fontSize: 10,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: 2,
  },
  summaryDivider: {
    width: 1,
    height: 32,
    backgroundColor: palette.border,
  },
  durationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: palette.border,
    gap: 6,
  },
  durationText: {
    color: palette.muted,
    fontSize: 12,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  sectionHeader: {
    paddingTop: 16,
    paddingBottom: 8,
    backgroundColor: palette.background,
  },
  sectionTitle: {
    color: palette.text,
    fontSize: 14,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  runCard: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 14,
    marginBottom: 10,
  },
  runCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  runCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  toolchainBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  toolchainText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  runTime: {
    color: palette.muted,
    fontSize: 12,
  },
  runTitle: {
    color: palette.text,
    fontSize: 15,
    fontWeight: "500",
    marginBottom: 10,
    lineHeight: 20,
  },
  gatesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  gatePips: {
    flexDirection: "row",
    gap: 4,
  },
  gatePip: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.muted,
  },
  gatePipPassed: {
    backgroundColor: "#10b981",
  },
  gatePipFailed: {
    backgroundColor: "#ef4444",
  },
  gatePipSkipped: {
    backgroundColor: palette.border,
  },
  gatesSummary: {
    flex: 1,
    color: palette.muted,
    fontSize: 12,
  },
  gateDetails: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: palette.border,
    gap: 8,
  },
  gateDetailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  gateName: {
    color: palette.text,
    fontSize: 13,
    fontWeight: "500",
  },
  gateMessage: {
    flex: 1,
    color: palette.muted,
    fontSize: 12,
    textAlign: "right",
  },
  emptyState: {
    alignItems: "center",
    padding: 48,
  },
  emptyText: {
    color: palette.text,
    fontSize: 16,
    fontWeight: "600",
    marginTop: 16,
  },
  emptySubtext: {
    color: palette.muted,
    fontSize: 13,
    marginTop: 4,
    textAlign: "center",
  },
});
