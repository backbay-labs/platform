import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import PrimaryButton from "../components/PrimaryButton";
import { palette } from "../lib/theme";
import { AppStackParamList } from "../navigation/types";
import { useRunStore } from "../state/runStore";

export default function ReflectionScreen({
  route,
  navigation
}: NativeStackScreenProps<AppStackParamList, "Reflection">) {
  const { runId } = route.params;
  const { runs, addReflection } = useRunStore();
  const run = runs.find((item) => item.id === runId);

  const [focusScore, setFocusScore] = useState<number | undefined>(undefined);
  const [notes, setNotes] = useState("");

  const handleSave = () => {
    addReflection({ runId, focusScore, notes: notes.trim() || undefined });
    navigation.navigate("Tabs");
  };

  const handleSkip = () => {
    navigation.navigate("Tabs");
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Reflection</Text>
      <Text style={styles.subtitle}>
        {run ? `How was ${run.title}?` : "Quick check-in after your run."}
      </Text>

      <Text style={styles.label}>How focused did you feel?</Text>
      <View style={styles.scoreRow}>
        {[1, 2, 3, 4, 5].map((score) => {
          const active = focusScore === score;
          return (
            <PrimaryButton
              key={score}
              title={String(score)}
              onPress={() => setFocusScore(score)}
              variant={active ? "primary" : "secondary"}
              style={styles.scoreButton}
            />
          );
        })}
      </View>

      <Text style={styles.label}>Anything you noticed?</Text>
      <TextInput
        style={styles.textArea}
        placeholder="Distractions, energy, or insights."
        placeholderTextColor={palette.muted}
        multiline
        value={notes}
        onChangeText={setNotes}
      />

      <PrimaryButton title="Save reflection" onPress={handleSave} />
      <PrimaryButton title="Skip" variant="ghost" onPress={handleSkip} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.background
  },
  content: {
    padding: 16,
    paddingBottom: 32
  },
  title: {
    color: palette.text,
    fontSize: 24,
    fontWeight: "700"
  },
  subtitle: {
    color: palette.muted,
    marginBottom: 12
  },
  label: {
    color: palette.muted,
    marginTop: 14,
    marginBottom: 8
  },
  scoreRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  scoreButton: {
    width: 56
  },
  textArea: {
    minHeight: 120,
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 12,
    color: palette.text,
    textAlignVertical: "top",
    marginBottom: 16
  }
});
