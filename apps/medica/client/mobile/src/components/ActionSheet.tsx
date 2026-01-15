import React from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../lib/theme";

interface ActionSheetOption<T> {
  value: T;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  color?: string;
  description?: string;
}

interface ActionSheetProps<T> {
  visible: boolean;
  title: string;
  options: ActionSheetOption<T>[];
  selected?: T;
  onSelect: (value: T) => void;
  onClose: () => void;
  allowClear?: boolean;
  clearLabel?: string;
}

export default function ActionSheet<T extends string | undefined>({
  visible,
  title,
  options,
  selected,
  onSelect,
  onClose,
  allowClear = false,
  clearLabel = "Clear",
}: ActionSheetProps<T>) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>

          <ScrollView style={styles.options} bounces={false}>
            {options.map((option) => {
              const isSelected = selected === option.value;
              return (
                <Pressable
                  key={String(option.value)}
                  style={[styles.option, isSelected && styles.optionSelected]}
                  onPress={() => {
                    onSelect(option.value);
                    onClose();
                  }}
                >
                  {option.icon && (
                    <View
                      style={[
                        styles.iconContainer,
                        option.color && { backgroundColor: `${option.color}20` },
                      ]}
                    >
                      <Ionicons
                        name={option.icon}
                        size={20}
                        color={option.color || palette.text}
                      />
                    </View>
                  )}
                  <View style={styles.optionText}>
                    <Text
                      style={[
                        styles.optionLabel,
                        option.color && { color: option.color },
                      ]}
                    >
                      {option.label}
                    </Text>
                    {option.description && (
                      <Text style={styles.optionDescription}>
                        {option.description}
                      </Text>
                    )}
                  </View>
                  {isSelected && (
                    <Ionicons
                      name="checkmark-circle"
                      size={22}
                      color={palette.accent}
                    />
                  )}
                </Pressable>
              );
            })}

            {allowClear && selected !== undefined && (
              <Pressable
                style={[styles.option, styles.clearOption]}
                onPress={() => {
                  onSelect(undefined as T);
                  onClose();
                }}
              >
                <Ionicons name="close-circle-outline" size={20} color={palette.muted} />
                <Text style={styles.clearText}>{clearLabel}</Text>
              </Pressable>
            )}
          </ScrollView>

          <Pressable style={styles.cancelButton} onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 32,
    maxHeight: "70%",
  },
  handle: {
    width: 36,
    height: 4,
    backgroundColor: palette.border,
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 16,
  },
  title: {
    color: palette.text,
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  options: {
    paddingHorizontal: 16,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    marginBottom: 6,
    backgroundColor: palette.background,
    gap: 12,
  },
  optionSelected: {
    backgroundColor: `${palette.accent}10`,
    borderWidth: 1,
    borderColor: `${palette.accent}30`,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.surface,
  },
  optionText: {
    flex: 1,
  },
  optionLabel: {
    color: palette.text,
    fontSize: 15,
    fontWeight: "600",
  },
  optionDescription: {
    color: palette.muted,
    fontSize: 12,
    marginTop: 2,
  },
  clearOption: {
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: palette.border,
    borderRadius: 0,
    backgroundColor: "transparent",
  },
  clearText: {
    color: palette.muted,
    fontSize: 15,
  },
  cancelButton: {
    marginTop: 8,
    marginHorizontal: 16,
    padding: 16,
    borderRadius: 12,
    backgroundColor: palette.background,
    alignItems: "center",
  },
  cancelText: {
    color: palette.text,
    fontSize: 16,
    fontWeight: "600",
  },
});
