import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import PrimaryButton from "../components/PrimaryButton";
import RealmBadge from "../components/RealmBadge";
import TimerDisplay from "../components/TimerDisplay";
import { palette } from "../lib/theme";
import { calculateRemainingSeconds } from "../lib/time";
import { Run } from "../lib/types";
import { AppStackParamList } from "../navigation/types";
import { useRunStore } from "../state/runStore";

export default function ActiveRunScreen({ route, navigation }: NativeStackScreenProps<AppStackParamList, "ActiveRun">) {
  const { runId } = route.params || {};
  const { runs, currentRun, events, updateRunStatus, logEvent, endRun } = useRunStore();
  const [noteVisible, setNoteVisible] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  const run: Run | null = useMemo(() => {
    if (runId) {
      return runs.find((item) => item.id === runId) ?? null;
    }
    return currentRun;
  }, [runId, runs, currentRun]);

  useEffect(() => {
    if (!run) return;
    setRemainingSeconds(calculateRemainingSeconds(run, events));
  }, [run, events]);

  useEffect(() => {
    if (!run || run.status !== "active") return;

    const interval = setInterval(() => {
      setRemainingSeconds(calculateRemainingSeconds(run, events));
    }, 1000);

    return () => clearInterval(interval);
  }, [run, events]);

  const handlePauseResume = () => {
    if (!run) return;
    if (run.status === "active") {
      updateRunStatus(run.id, "paused");
      logEvent({ runId: run.id, type: "run_paused" });
    } else {
      updateRunStatus(run.id, "active");
      logEvent({ runId: run.id, type: "run_resumed" });
    }
  };

  const handleDistraction = () => {
    if (!run) return;
    logEvent({
      runId: run.id,
      type: "distraction_logged",
      payload: { source: "mobile_button" }
    });
  };

  const handleSaveNote = () => {
    if (!run || !noteText.trim()) {
      setNoteVisible(false);
      return;
    }
    logEvent({ runId: run.id, type: "note_logged", payload: { text: noteText.trim() } });
    setNoteText("");
    setNoteVisible(false);
  };

  const handleEndRun = () => {
    if (!run) return;
    const finished = endRun(run.id);
    if (finished) {
      navigation.replace("Reflection", { runId: finished.id });
    }
  };

  if (!run) {
    return (
      <View style={styles.emptyState}>
        <Text style={styles.emptyText}>No active run.</Text>
        <PrimaryButton title="Back to Today" onPress={() => navigation.navigate("Tabs")}
        />
      </View>
    );
  }

  const statusLabel = run.status === "paused" ? "Paused" : "Active";

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{run.title}</Text>
      <Text style={styles.subtitle}>Stay present — distractions logged locally.</Text>

      <RealmBadge realmId={run.realmId} />
      <TimerDisplay remainingSeconds={remainingSeconds} statusLabel={statusLabel} />

      <PrimaryButton
        title={run.status === "active" ? "Pause" : "Resume"}
        onPress={handlePauseResume}
      />

      <View style={styles.row}>
        <PrimaryButton title="Log distraction" onPress={handleDistraction} />
        <PrimaryButton title="Add note" onPress={() => setNoteVisible(true)} />
      </View>

      <PrimaryButton
        title="End Run"
        variant="secondary"
        onPress={handleEndRun}
      />

      <Modal visible={noteVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add a note</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="What did you notice?"
              placeholderTextColor={palette.muted}
              value={noteText}
              onChangeText={setNoteText}
              multiline
            />
            <PrimaryButton title="Save note" onPress={handleSaveNote} />
            <PrimaryButton
              title="Cancel"
              variant="ghost"
              onPress={() => setNoteVisible(false)}
            />
          </View>
        </View>
      </Modal>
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
  row: {
    flexDirection: "column",
    gap: 8,
    marginVertical: 8
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    padding: 20
  },
  modalCard: {
    backgroundColor: palette.surface,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.border
  },
  modalTitle: {
    color: palette.text,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8
  },
  modalInput: {
    minHeight: 120,
    backgroundColor: palette.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 12,
    color: palette.text,
    marginBottom: 12
  },
  emptyState: {
    flex: 1,
    backgroundColor: palette.background,
    alignItems: "center",
    justifyContent: "center",
    padding: 16
  },
  emptyText: {
    color: palette.text,
    marginBottom: 12
  }
});
