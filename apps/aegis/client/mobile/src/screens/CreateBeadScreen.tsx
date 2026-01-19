import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../lib/theme";
import {
  BeadPriority,
  ToolchainId,
  PRIORITY_COLORS,
  TOOLCHAIN_COLORS,
  TOOLCHAIN_LABELS,
} from "../lib/kernelTypes";
import { useBeadStore } from "../state/beadStore";
import { AppStackParamList } from "../navigation/types";
import ActionSheet from "../components/ActionSheet";

type Props = NativeStackScreenProps<AppStackParamList, "CreateBead">;

const PRIORITY_OPTIONS: { value: BeadPriority; label: string; icon: keyof typeof Ionicons.glyphMap; color: string }[] = [
  { value: "low", label: "Low", icon: "arrow-down-circle", color: PRIORITY_COLORS.low },
  { value: "medium", label: "Medium", icon: "remove-circle", color: PRIORITY_COLORS.medium },
  { value: "high", label: "High", icon: "arrow-up-circle", color: PRIORITY_COLORS.high },
  { value: "critical", label: "Critical", icon: "alert-circle", color: PRIORITY_COLORS.critical },
];

const TOOLCHAIN_OPTIONS: { value: ToolchainId; label: string; icon: keyof typeof Ionicons.glyphMap; color: string; description: string }[] = [
  { value: "claude", label: "Claude", icon: "flash", color: TOOLCHAIN_COLORS.claude, description: "Best for complex reasoning" },
  { value: "codex", label: "Codex", icon: "code-slash", color: TOOLCHAIN_COLORS.codex, description: "Fast code generation" },
  { value: "opencode", label: "OpenCode", icon: "globe", color: TOOLCHAIN_COLORS.opencode, description: "Open-source toolchain" },
  { value: "crush", label: "Crush", icon: "rocket", color: TOOLCHAIN_COLORS.crush, description: "Experimental" },
];

function TagInput({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [input, setInput] = useState("");

  const addTag = () => {
    const trimmed = input.trim().toLowerCase();
    if (trimmed && !tags.includes(trimmed)) {
      onChange([...tags, trimmed]);
    }
    setInput("");
  };

  const removeTag = (tag: string) => {
    onChange(tags.filter((t) => t !== tag));
  };

  return (
    <View style={styles.tagInputContainer}>
      <View style={styles.tagsRow}>
        {tags.map((tag) => (
          <Pressable key={tag} style={styles.tag} onPress={() => removeTag(tag)}>
            <Text style={styles.tagText}>{tag}</Text>
            <Ionicons name="close" size={14} color={palette.accent} />
          </Pressable>
        ))}
      </View>
      <View style={styles.tagInputRow}>
        <TextInput
          style={styles.tagInput}
          placeholder="Add tag..."
          placeholderTextColor={palette.muted}
          value={input}
          onChangeText={setInput}
          onSubmitEditing={addTag}
          returnKeyType="done"
          autoCapitalize="none"
        />
        {input.trim() && (
          <Pressable onPress={addTag} style={styles.addTagButton}>
            <Ionicons name="add-circle" size={24} color={palette.accent} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export default function CreateBeadScreen({ navigation }: Props) {
  const { createBead } = useBeadStore();

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<BeadPriority>("medium");
  const [toolchain, setToolchain] = useState<ToolchainId | undefined>(undefined);
  const [tags, setTags] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [prioritySheetVisible, setPrioritySheetVisible] = useState(false);
  const [toolchainSheetVisible, setToolchainSheetVisible] = useState(false);

  const canSubmit = title.trim().length > 0;

  const handleSubmit = async () => {
    if (!canSubmit || isSubmitting) return;

    setIsSubmitting(true);
    const bead = await createBead({
      title: title.trim(),
      body: body.trim() || undefined,
      priority,
      toolchainHint: toolchain,
      tags,
    });

    setIsSubmitting(false);

    if (bead) {
      navigation.goBack();
    }
  };

  const selectedPriority = PRIORITY_OPTIONS.find((p) => p.value === priority);
  const selectedToolchain = toolchain ? TOOLCHAIN_OPTIONS.find((t) => t.value === toolchain) : null;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={100}
    >
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {/* Title */}
        <View style={styles.field}>
          <Text style={styles.label}>Title *</Text>
          <TextInput
            style={styles.titleInput}
            placeholder="What needs to be done?"
            placeholderTextColor={palette.muted}
            value={title}
            onChangeText={setTitle}
            autoFocus
            multiline
          />
        </View>

        {/* Body */}
        <View style={styles.field}>
          <Text style={styles.label}>Description</Text>
          <TextInput
            style={styles.bodyInput}
            placeholder="Add details, context, or acceptance criteria..."
            placeholderTextColor={palette.muted}
            value={body}
            onChangeText={setBody}
            multiline
            textAlignVertical="top"
          />
        </View>

        {/* Priority */}
        <View style={styles.field}>
          <Text style={styles.label}>Priority</Text>
          <Pressable
            style={styles.selectButton}
            onPress={() => setPrioritySheetVisible(true)}
          >
            <View style={styles.selectContent}>
              {selectedPriority && (
                <>
                  <View style={[styles.selectDot, { backgroundColor: selectedPriority.color }]} />
                  <Text style={[styles.selectText, { color: selectedPriority.color }]}>
                    {selectedPriority.label}
                  </Text>
                </>
              )}
            </View>
            <Ionicons name="chevron-down" size={20} color={palette.muted} />
          </Pressable>
        </View>

        {/* Toolchain */}
        <View style={styles.field}>
          <Text style={styles.label}>Toolchain Hint</Text>
          <Pressable
            style={styles.selectButton}
            onPress={() => setToolchainSheetVisible(true)}
          >
            <View style={styles.selectContent}>
              {selectedToolchain ? (
                <>
                  <View style={[styles.selectDot, { backgroundColor: selectedToolchain.color }]} />
                  <Text style={[styles.selectText, { color: selectedToolchain.color }]}>
                    {selectedToolchain.label}
                  </Text>
                </>
              ) : (
                <Text style={styles.selectPlaceholder}>Optional - let kernel decide</Text>
              )}
            </View>
            <Ionicons name="chevron-down" size={20} color={palette.muted} />
          </Pressable>
        </View>

        {/* Tags */}
        <View style={styles.field}>
          <Text style={styles.label}>Tags</Text>
          <TagInput tags={tags} onChange={setTags} />
        </View>
      </ScrollView>

      {/* Submit Button */}
      <View style={styles.footer}>
        <Pressable
          style={[styles.submitButton, !canSubmit && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={!canSubmit || isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator color={palette.background} />
          ) : (
            <>
              <Ionicons name="add-circle" size={22} color={palette.background} />
              <Text style={styles.submitButtonText}>Create Bead</Text>
            </>
          )}
        </Pressable>
      </View>

      {/* Action Sheets */}
      <ActionSheet
        visible={prioritySheetVisible}
        title="Set Priority"
        options={PRIORITY_OPTIONS}
        selected={priority}
        onSelect={setPriority}
        onClose={() => setPrioritySheetVisible(false)}
      />

      <ActionSheet
        visible={toolchainSheetVisible}
        title="Assign Toolchain"
        options={TOOLCHAIN_OPTIONS}
        selected={toolchain}
        onSelect={setToolchain}
        onClose={() => setToolchainSheetVisible(false)}
        allowClear
        clearLabel="Let kernel decide"
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  field: {
    marginBottom: 20,
  },
  label: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  titleInput: {
    backgroundColor: palette.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 14,
    color: palette.text,
    fontSize: 17,
    fontWeight: "600",
    minHeight: 56,
  },
  bodyInput: {
    backgroundColor: palette.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 14,
    color: palette.text,
    fontSize: 15,
    minHeight: 120,
  },
  selectButton: {
    backgroundColor: palette.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  selectText: {
    fontSize: 15,
    fontWeight: "600",
  },
  selectPlaceholder: {
    color: palette.muted,
    fontSize: 15,
  },
  tagInputContainer: {
    backgroundColor: palette.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 12,
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(93, 228, 199, 0.15)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    gap: 6,
  },
  tagText: {
    color: palette.accent,
    fontSize: 13,
    fontWeight: "500",
  },
  tagInputRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  tagInput: {
    flex: 1,
    color: palette.text,
    fontSize: 15,
    padding: 4,
  },
  addTagButton: {
    padding: 4,
  },
  footer: {
    padding: 16,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderTopColor: palette.border,
    backgroundColor: palette.background,
  },
  submitButton: {
    backgroundColor: palette.accent,
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitButtonText: {
    color: palette.background,
    fontSize: 16,
    fontWeight: "700",
  },
});
