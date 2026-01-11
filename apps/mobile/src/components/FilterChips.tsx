import React from "react";
import { ScrollView, StyleSheet, Text, Pressable, View } from "react-native";
import { palette } from "../lib/theme";

interface FilterOption<T extends string> {
  value: T;
  label: string;
  color?: string;
}

interface FilterChipsProps<T extends string> {
  options: FilterOption<T>[];
  selected: T;
  onChange: (value: T) => void;
  label?: string;
}

export default function FilterChips<T extends string>({
  options,
  selected,
  onChange,
  label,
}: FilterChipsProps<T>) {
  return (
    <View style={styles.container}>
      {label && <Text style={styles.label}>{label}</Text>}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {options.map((option) => {
          const isSelected = selected === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              style={[
                styles.chip,
                isSelected && styles.chipSelected,
                isSelected && option.color && { backgroundColor: `${option.color}20`, borderColor: option.color },
              ]}
            >
              {option.color && (
                <View
                  style={[
                    styles.colorDot,
                    { backgroundColor: isSelected ? option.color : palette.muted },
                  ]}
                />
              )}
              <Text
                style={[
                  styles.chipText,
                  isSelected && styles.chipTextSelected,
                  isSelected && option.color && { color: option.color },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  label: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
    marginLeft: 4,
  },
  scrollContent: {
    gap: 8,
    paddingHorizontal: 2,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    gap: 6,
  },
  chipSelected: {
    backgroundColor: `${palette.accent}15`,
    borderColor: palette.accent,
  },
  chipText: {
    color: palette.muted,
    fontSize: 13,
    fontWeight: "500",
  },
  chipTextSelected: {
    color: palette.accent,
    fontWeight: "600",
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
