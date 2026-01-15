import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Pressable,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { palette, cardShadow } from "../lib/theme";
import {
  Bead,
  BeadPriority,
  BeadStatus,
  ToolchainId,
  PRIORITY_COLORS,
  STATUS_COLORS,
  TOOLCHAIN_COLORS,
  TOOLCHAIN_LABELS,
  SIZE_LABELS,
} from "../lib/kernelTypes";
import { useBeadStore } from "../state/beadStore";
import { AppStackParamList } from "../navigation/types";
import StatusBadge from "../components/StatusBadge";
import ActionSheet from "../components/ActionSheet";

type Props = NativeStackScreenProps<AppStackParamList, "BeadDetail">;

const STATUS_SHEET_OPTIONS = [
  { value: "open" as BeadStatus, label: "Open", icon: "radio-button-off" as const, color: STATUS_COLORS.open },
  { value: "in_progress" as BeadStatus, label: "In Progress", icon: "play-circle" as const, color: STATUS_COLORS.in_progress },
  { value: "blocked" as BeadStatus, label: "Blocked", icon: "hand-left" as const, color: STATUS_COLORS.blocked },
  { value: "done" as BeadStatus, label: "Done", icon: "checkmark-circle" as const, color: STATUS_COLORS.done },
];

const PRIORITY_SHEET_OPTIONS = [
  { value: "critical" as BeadPriority, label: "Critical", icon: "alert-circle" as const, color: PRIORITY_COLORS.critical },
  { value: "high" as BeadPriority, label: "High", icon: "arrow-up-circle" as const, color: PRIORITY_COLORS.high },
  { value: "medium" as BeadPriority, label: "Medium", icon: "remove-circle" as const, color: PRIORITY_COLORS.medium },
  { value: "low" as BeadPriority, label: "Low", icon: "arrow-down-circle" as const, color: PRIORITY_COLORS.low },
];

const TOOLCHAIN_SHEET_OPTIONS = [
  { value: "claude" as ToolchainId, label: "Claude", icon: "flash" as const, color: TOOLCHAIN_COLORS.claude, description: "Best for complex reasoning" },
  { value: "codex" as ToolchainId, label: "Codex", icon: "code-slash" as const, color: TOOLCHAIN_COLORS.codex, description: "Fast code generation" },
  { value: "opencode" as ToolchainId, label: "OpenCode", icon: "globe" as const, color: TOOLCHAIN_COLORS.opencode, description: "Open-source toolchain" },
  { value: "crush" as ToolchainId, label: "Crush", icon: "rocket" as const, color: TOOLCHAIN_COLORS.crush, description: "Experimental" },
];

function formatDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function MetaRow({ icon, label, value, color, onPress }: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  color?: string;
  onPress?: () => void;
}) {
  const content = (
    <View style={styles.metaRow}>
      <View style={styles.metaLabel}>
        <Ionicons name={icon} size={16} color={palette.muted} />
        <Text style={styles.metaLabelText}>{label}</Text>
      </View>
      <View style={styles.metaValue}>
        {color && <View style={[styles.metaDot, { backgroundColor: color }]} />}
        <Text style={[styles.metaValueText, color && { color }]}>{value}</Text>
        {onPress && <Ionicons name="chevron-forward" size={16} color={palette.muted} />}
      </View>
    </View>
  );

  if (onPress) {
    return <Pressable onPress={onPress}>{content}</Pressable>;
  }
  return content;
}

export default function BeadDetailScreen({ route, navigation }: Props) {
  const { beadId } = route.params;
  const {
    getBeadById,
    fetchBeadDetail,
    updateBeadStatus,
    updateBeadPriority,
    updateBeadToolchain,
    archiveBead,
  } = useBeadStore();

  const [bead, setBead] = useState<Bead | null>(getBeadById(beadId) ?? null);
  const [loading, setLoading] = useState(!bead);
  const [statusSheetVisible, setStatusSheetVisible] = useState(false);
  const [prioritySheetVisible, setPrioritySheetVisible] = useState(false);
  const [toolchainSheetVisible, setToolchainSheetVisible] = useState(false);

  useEffect(() => {
    const load = async () => {
      const detail = await fetchBeadDetail(beadId);
      if (detail) setBead(detail);
      setLoading(false);
    };
    load();
  }, [beadId, fetchBeadDetail]);

  // Sync with store updates
  useEffect(() => {
    const updated = getBeadById(beadId);
    if (updated) setBead(updated);
  }, [beadId, getBeadById]);

  const handleArchive = async () => {
    await archiveBead(beadId);
    navigation.goBack();
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator color={palette.accent} size="large" />
      </View>
    );
  }

  if (!bead) {
    return (
      <View style={styles.errorContainer}>
        <Ionicons name="alert-circle-outline" size={48} color={palette.muted} />
        <Text style={styles.errorText}>Bead not found</Text>
      </View>
    );
  }

  const statusVariant =
    bead.status === "open" ? "info" :
    bead.status === "in_progress" ? "warning" :
    bead.status === "blocked" ? "error" :
    "success";

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.priorityStripe, { backgroundColor: PRIORITY_COLORS[bead.priority] }]} />
        <Text style={styles.title}>{bead.title}</Text>
        <View style={styles.headerMeta}>
          <StatusBadge label={bead.status.replace("_", " ")} variant={statusVariant} />
          {bead.size && (
            <View style={styles.sizeBadge}>
              <Text style={styles.sizeText}>{SIZE_LABELS[bead.size]}</Text>
            </View>
          )}
        </View>
      </View>

      {/* Body */}
      {bead.body && (
        <View style={[styles.section, cardShadow]}>
          <Text style={styles.sectionTitle}>Description</Text>
          <Text style={styles.bodyText}>{bead.body}</Text>
        </View>
      )}

      {/* Metadata */}
      <View style={[styles.section, cardShadow]}>
        <Text style={styles.sectionTitle}>Details</Text>

        <MetaRow
          icon="flag"
          label="Priority"
          value={bead.priority.charAt(0).toUpperCase() + bead.priority.slice(1)}
          color={PRIORITY_COLORS[bead.priority]}
          onPress={() => setPrioritySheetVisible(true)}
        />

        <MetaRow
          icon="radio-button-on"
          label="Status"
          value={bead.status.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}
          color={STATUS_COLORS[bead.status]}
          onPress={() => setStatusSheetVisible(true)}
        />

        <MetaRow
          icon="hardware-chip"
          label="Toolchain"
          value={bead.toolchainHint ? TOOLCHAIN_LABELS[bead.toolchainHint] : "Unassigned"}
          color={bead.toolchainHint ? TOOLCHAIN_COLORS[bead.toolchainHint] : undefined}
          onPress={() => setToolchainSheetVisible(true)}
        />

        {bead.risk && (
          <MetaRow
            icon="warning"
            label="Risk"
            value={bead.risk.charAt(0).toUpperCase() + bead.risk.slice(1)}
          />
        )}

        <MetaRow
          icon="calendar"
          label="Created"
          value={formatDate(bead.createdAt)}
        />

        <MetaRow
          icon="time"
          label="Updated"
          value={formatDate(bead.updatedAt)}
        />
      </View>

      {/* Tags */}
      {bead.tags.length > 0 && (
        <View style={[styles.section, cardShadow]}>
          <Text style={styles.sectionTitle}>Tags</Text>
          <View style={styles.tagsContainer}>
            {bead.tags.map((tag) => (
              <View key={tag} style={styles.tag}>
                <Text style={styles.tagText}>{tag}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Labels */}
      {bead.labels.length > 0 && (
        <View style={[styles.section, cardShadow]}>
          <Text style={styles.sectionTitle}>Labels</Text>
          <View style={styles.tagsContainer}>
            {bead.labels.map((label) => (
              <View key={label} style={styles.label}>
                <Text style={styles.labelText}>{label}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Run History */}
      <View style={[styles.section, cardShadow]}>
        <Text style={styles.sectionTitle}>Run History</Text>
        {bead.runCount === 0 ? (
          <Text style={styles.emptyText}>No runs yet</Text>
        ) : (
          <View style={styles.runInfo}>
            <View style={styles.runStat}>
              <Text style={styles.runStatValue}>{bead.runCount}</Text>
              <Text style={styles.runStatLabel}>Total runs</Text>
            </View>
            {bead.lastRunStatus && (
              <View style={styles.runStat}>
                <Ionicons
                  name={bead.lastRunStatus === "success" ? "checkmark-circle" : "close-circle"}
                  size={24}
                  color={bead.lastRunStatus === "success" ? "#10b981" : "#ef4444"}
                />
                <Text style={styles.runStatLabel}>Last run</Text>
              </View>
            )}
            {bead.assignedWorkcell && (
              <View style={styles.runStat}>
                <Text style={styles.runStatValue}>{bead.assignedWorkcell}</Text>
                <Text style={styles.runStatLabel}>Workcell</Text>
              </View>
            )}
          </View>
        )}
      </View>

      {/* Actions */}
      <View style={styles.actions}>
        <Pressable
          style={[styles.actionButton, styles.archiveButton]}
          onPress={handleArchive}
        >
          <Ionicons name="archive-outline" size={20} color="#f87171" />
          <Text style={styles.archiveButtonText}>Archive</Text>
        </Pressable>
      </View>

      {/* Action Sheets */}
      <ActionSheet
        visible={statusSheetVisible}
        title="Set Status"
        options={STATUS_SHEET_OPTIONS}
        selected={bead.status}
        onSelect={(status) => updateBeadStatus(beadId, status)}
        onClose={() => setStatusSheetVisible(false)}
      />

      <ActionSheet
        visible={prioritySheetVisible}
        title="Set Priority"
        options={PRIORITY_SHEET_OPTIONS}
        selected={bead.priority}
        onSelect={(priority) => updateBeadPriority(beadId, priority)}
        onClose={() => setPrioritySheetVisible(false)}
      />

      <ActionSheet
        visible={toolchainSheetVisible}
        title="Assign Toolchain"
        options={TOOLCHAIN_SHEET_OPTIONS}
        selected={bead.toolchainHint}
        onSelect={(tc) => updateBeadToolchain(beadId, tc)}
        onClose={() => setToolchainSheetVisible(false)}
        allowClear
        clearLabel="Remove assignment"
      />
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
    paddingBottom: 48,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.background,
  },
  errorContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.background,
    gap: 12,
  },
  errorText: {
    color: palette.muted,
    fontSize: 16,
  },
  header: {
    marginBottom: 20,
  },
  priorityStripe: {
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
  },
  title: {
    color: palette.text,
    fontSize: 22,
    fontWeight: "700",
    lineHeight: 28,
    marginBottom: 12,
  },
  headerMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  sizeBadge: {
    backgroundColor: palette.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: palette.border,
  },
  sizeText: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: "700",
  },
  section: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  bodyText: {
    color: palette.text,
    fontSize: 15,
    lineHeight: 22,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  metaLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  metaLabelText: {
    color: palette.muted,
    fontSize: 14,
  },
  metaValue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  metaDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  metaValueText: {
    color: palette.text,
    fontSize: 14,
    fontWeight: "500",
  },
  tagsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tag: {
    backgroundColor: "rgba(93, 228, 199, 0.15)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  tagText: {
    color: palette.accent,
    fontSize: 13,
    fontWeight: "500",
  },
  label: {
    backgroundColor: palette.background,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: palette.border,
  },
  labelText: {
    color: palette.muted,
    fontSize: 12,
    fontFamily: "monospace",
  },
  emptyText: {
    color: palette.muted,
    fontSize: 14,
  },
  runInfo: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  runStat: {
    alignItems: "center",
    gap: 4,
  },
  runStatValue: {
    color: palette.text,
    fontSize: 18,
    fontWeight: "700",
  },
  runStatLabel: {
    color: palette.muted,
    fontSize: 11,
    textTransform: "uppercase",
  },
  actions: {
    marginTop: 8,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
    borderRadius: 10,
    gap: 8,
  },
  archiveButton: {
    backgroundColor: "rgba(239, 68, 68, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.3)",
  },
  archiveButtonText: {
    color: "#f87171",
    fontSize: 15,
    fontWeight: "600",
  },
});
