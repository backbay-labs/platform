import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../lib/theme";
import {
  BeadPriority,
  ToolchainId,
  PRIORITY_COLORS,
  STATUS_COLORS,
  TOOLCHAIN_COLORS,
} from "../lib/kernelTypes";
import { useBeadStore } from "../state/beadStore";
import { AppStackParamList } from "../navigation/types";
import SwipeableBeadCard from "../components/SwipeableBeadCard";
import FilterChips from "../components/FilterChips";
import ActionSheet from "../components/ActionSheet";
import CreateBeadFAB from "../components/CreateBeadFAB";

const STATUS_OPTIONS = [
  { value: "all" as const, label: "All" },
  { value: "open" as const, label: "Open", color: STATUS_COLORS.open },
  { value: "in_progress" as const, label: "In Progress", color: STATUS_COLORS.in_progress },
  { value: "blocked" as const, label: "Blocked", color: STATUS_COLORS.blocked },
  { value: "done" as const, label: "Done", color: STATUS_COLORS.done },
];

const PRIORITY_OPTIONS = [
  { value: "all" as const, label: "All" },
  { value: "critical" as const, label: "Critical", color: PRIORITY_COLORS.critical },
  { value: "high" as const, label: "High", color: PRIORITY_COLORS.high },
  { value: "medium" as const, label: "Medium", color: PRIORITY_COLORS.medium },
  { value: "low" as const, label: "Low", color: PRIORITY_COLORS.low },
];

const PRIORITY_SHEET_OPTIONS = [
  { value: "critical" as BeadPriority, label: "Critical", icon: "alert-circle" as const, color: PRIORITY_COLORS.critical, description: "Immediate attention required" },
  { value: "high" as BeadPriority, label: "High", icon: "arrow-up-circle" as const, color: PRIORITY_COLORS.high, description: "Important, address soon" },
  { value: "medium" as BeadPriority, label: "Medium", icon: "remove-circle" as const, color: PRIORITY_COLORS.medium, description: "Normal priority" },
  { value: "low" as BeadPriority, label: "Low", icon: "arrow-down-circle" as const, color: PRIORITY_COLORS.low, description: "Can wait" },
];

const TOOLCHAIN_SHEET_OPTIONS = [
  { value: "claude" as ToolchainId, label: "Claude", icon: "flash" as const, color: TOOLCHAIN_COLORS.claude, description: "Best for complex reasoning" },
  { value: "codex" as ToolchainId, label: "Codex", icon: "code-slash" as const, color: TOOLCHAIN_COLORS.codex, description: "Fast code generation" },
  { value: "opencode" as ToolchainId, label: "OpenCode", icon: "globe" as const, color: TOOLCHAIN_COLORS.opencode, description: "Open-source toolchain" },
  { value: "crush" as ToolchainId, label: "Crush", icon: "rocket" as const, color: TOOLCHAIN_COLORS.crush, description: "Experimental, high risk" },
];

function SummaryBar() {
  const beads = useBeadStore((s) => s.beads);

  const counts = useMemo(() => {
    const open = beads.filter((b) => b.status === "open").length;
    const inProgress = beads.filter((b) => b.status === "in_progress").length;
    const blocked = beads.filter((b) => b.status === "blocked").length;
    const critical = beads.filter((b) => b.priority === "critical" && b.status !== "done").length;
    return { open, inProgress, blocked, critical };
  }, [beads]);

  return (
    <View style={styles.summaryBar}>
      <View style={styles.summaryItem}>
        <Text style={styles.summaryValue}>{counts.open}</Text>
        <Text style={styles.summaryLabel}>Open</Text>
      </View>
      <View style={styles.summaryDivider} />
      <View style={styles.summaryItem}>
        <Text style={styles.summaryValue}>{counts.inProgress}</Text>
        <Text style={styles.summaryLabel}>Active</Text>
      </View>
      <View style={styles.summaryDivider} />
      <View style={styles.summaryItem}>
        <Text style={[styles.summaryValue, counts.blocked > 0 && { color: "#ef4444" }]}>
          {counts.blocked}
        </Text>
        <Text style={styles.summaryLabel}>Blocked</Text>
      </View>
      <View style={styles.summaryDivider} />
      <View style={styles.summaryItem}>
        <Text style={[styles.summaryValue, counts.critical > 0 && { color: "#ef4444" }]}>
          {counts.critical}
        </Text>
        <Text style={styles.summaryLabel}>Critical</Text>
      </View>
    </View>
  );
}

export default function BeadsTriageScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();

  const {
    filters,
    setFilter,
    filteredBeads,
    isLoading,
    isOffline,
    error,
    refresh,
    updateBeadPriority,
    updateBeadToolchain,
    archiveBead,
    boostBeadPriority,
  } = useBeadStore();

  const [searchFocused, setSearchFocused] = useState(false);
  const [prioritySheetVisible, setPrioritySheetVisible] = useState(false);
  const [toolchainSheetVisible, setToolchainSheetVisible] = useState(false);
  const [selectedBeadId, setSelectedBeadId] = useState<string | null>(null);

  const beads = filteredBeads();
  const selectedBead = beads.find((b) => b.id === selectedBeadId);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const onRefresh = useCallback(() => {
    refresh();
  }, [refresh]);

  const handlePriorityPress = (beadId: string) => {
    setSelectedBeadId(beadId);
    setPrioritySheetVisible(true);
  };

  const handleToolchainPress = (beadId: string) => {
    setSelectedBeadId(beadId);
    setToolchainSheetVisible(true);
  };

  const handlePrioritySelect = (priority: BeadPriority) => {
    if (selectedBeadId) {
      updateBeadPriority(selectedBeadId, priority);
    }
  };

  const handleToolchainSelect = (toolchain: ToolchainId | undefined) => {
    if (selectedBeadId) {
      updateBeadToolchain(selectedBeadId, toolchain);
    }
  };

  const handleBeadPress = (beadId: string) => {
    navigation.navigate("BeadDetail", { beadId });
  };

  const handleCreatePress = () => {
    navigation.navigate("CreateBead");
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Beads</Text>
          {isOffline && (
            <View style={styles.offlineBadge}>
              <Ionicons name="cloud-offline-outline" size={14} color={palette.muted} />
              <Text style={styles.offlineText}>Offline</Text>
            </View>
          )}
        </View>
        <Text style={styles.subtitle}>Triage and prioritize work</Text>
      </View>

      <SummaryBar />

      {/* Search */}
      <View style={[styles.searchContainer, searchFocused && styles.searchFocused]}>
        <Ionicons name="search" size={18} color={palette.muted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search beads..."
          placeholderTextColor={palette.muted}
          value={filters.search}
          onChangeText={(text) => setFilter("search", text)}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
        />
        {filters.search.length > 0 && (
          <Ionicons
            name="close-circle"
            size={18}
            color={palette.muted}
            onPress={() => setFilter("search", "")}
          />
        )}
      </View>

      {/* Filters */}
      <View style={styles.filters}>
        <FilterChips
          options={STATUS_OPTIONS}
          selected={filters.status}
          onChange={(v) => setFilter("status", v)}
        />
        <FilterChips
          options={PRIORITY_OPTIONS}
          selected={filters.priority}
          onChange={(v) => setFilter("priority", v)}
        />
      </View>

      {/* Swipe hint */}
      <View style={styles.swipeHint}>
        <Text style={styles.swipeHintText}>
          ← swipe to archive • swipe to boost →
        </Text>
      </View>

      {/* Error banner */}
      {error && (
        <View style={styles.errorBanner}>
          <Ionicons name="warning-outline" size={16} color="#f87171" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {/* Bead list */}
      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={onRefresh}
            tintColor={palette.accent}
          />
        }
      >
        {isLoading && beads.length === 0 ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator color={palette.accent} />
          </View>
        ) : beads.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="checkmark-done-circle-outline" size={48} color={palette.muted} />
            <Text style={styles.emptyText}>No beads match filters</Text>
            <Text style={styles.emptySubtext}>Try adjusting your filters</Text>
          </View>
        ) : (
          <>
            <Text style={styles.resultCount}>
              {beads.length} bead{beads.length !== 1 ? "s" : ""}
            </Text>
            {beads.map((bead) => (
              <SwipeableBeadCard
                key={bead.id}
                bead={bead}
                onPress={() => handleBeadPress(bead.id)}
                onPriorityPress={() => handlePriorityPress(bead.id)}
                onToolchainPress={() => handleToolchainPress(bead.id)}
                onArchive={() => archiveBead(bead.id)}
                onBoost={() => boostBeadPriority(bead.id)}
              />
            ))}
          </>
        )}
      </ScrollView>

      {/* FAB */}
      <CreateBeadFAB onPress={handleCreatePress} />

      {/* Priority action sheet */}
      <ActionSheet
        visible={prioritySheetVisible}
        title="Set Priority"
        options={PRIORITY_SHEET_OPTIONS}
        selected={selectedBead?.priority}
        onSelect={handlePrioritySelect}
        onClose={() => setPrioritySheetVisible(false)}
      />

      {/* Toolchain action sheet */}
      <ActionSheet
        visible={toolchainSheetVisible}
        title="Assign Toolchain"
        options={TOOLCHAIN_SHEET_OPTIONS}
        selected={selectedBead?.toolchainHint}
        onSelect={handleToolchainSelect}
        onClose={() => setToolchainSheetVisible(false)}
        allowClear
        clearLabel="Remove assignment"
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
  summaryBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: palette.surface,
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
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
    height: 28,
    backgroundColor: palette.border,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    gap: 8,
  },
  searchFocused: {
    borderColor: palette.accent,
  },
  searchInput: {
    flex: 1,
    color: palette.text,
    fontSize: 15,
    padding: 0,
  },
  filters: {
    paddingHorizontal: 16,
  },
  swipeHint: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  swipeHintText: {
    color: palette.muted,
    fontSize: 11,
    textAlign: "center",
    fontStyle: "italic",
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 100, // Extra space for FAB
  },
  resultCount: {
    color: palette.muted,
    fontSize: 12,
    marginBottom: 12,
  },
  loadingContainer: {
    padding: 48,
    alignItems: "center",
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
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(239, 68, 68, 0.1)",
    marginHorizontal: 16,
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    gap: 8,
  },
  errorText: {
    color: "#f87171",
    fontSize: 13,
    flex: 1,
  },
});
