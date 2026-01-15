import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";
import PrimaryButton from "../components/PrimaryButton";
import TextField from "../components/TextField";
import RealmBadge, { realmOptions } from "../components/RealmBadge";
import { palette } from "../lib/theme";
import { scheduleRunEndNotification, requestNotificationPermissions } from "../lib/time";
import { AppStackParamList } from "../navigation/types";
import { useRunStore } from "../state/runStore";
import { useUIStore } from "../state/uiStore";

const durationOptions = [15, 25, 50];

export default function NewRunScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const createRun = useRunStore((state) => state.createRun);
  const hasAskedForNotifications = useUIStore(
    (state) => state.hasAskedForNotifications
  );
  const setHasAskedForNotifications = useUIStore(
    (state) => state.setHasAskedForNotifications
  );

  const [title, setTitle] = useState("Focus sprint");
  const [durationMinutes, setDurationMinutes] = useState<number>(25);
  const [realmId, setRealmId] = useState<string | null>(realmOptions[0].id);

  const handleStart = async () => {
    const run = createRun({
      title: title.trim() || "Focus sprint",
      durationMinutes,
      realmId
    });

    if (!hasAskedForNotifications) {
      const permitted = await requestNotificationPermissions();
      setHasAskedForNotifications(true);
      if (permitted) {
        await scheduleRunEndNotification(run);
      }
    } else {
      await scheduleRunEndNotification(run);
    }

    navigation.navigate("ActiveRun", { runId: run.id });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Start a new run</Text>

      <TextField
        label="Title"
        value={title}
        onChangeText={setTitle}
        placeholder="Deep work block"
      />

      <View style={styles.section}>
        <Text style={styles.label}>Duration</Text>
        <View style={styles.row}>
          {durationOptions.map((minutes) => {
            const active = minutes === durationMinutes;
            return (
              <Pressable
                key={minutes}
                onPress={() => setDurationMinutes(minutes)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipLabel, active && styles.chipLabelActive]}>
                  {minutes} min
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Realm</Text>
        <View style={styles.row}>
          {realmOptions.map((realm) => {
            const active = realm.id === realmId;
            return (
              <Pressable
                key={realm.id}
                onPress={() => setRealmId(realm.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <RealmBadge realmId={realm.id} />
              </Pressable>
            );
          })}
        </View>
      </View>

      <PrimaryButton title="Start Run" onPress={handleStart} />
      <PrimaryButton
        title="Cancel"
        variant="ghost"
        onPress={() => navigation.goBack()}
      />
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
    fontWeight: "700",
    marginBottom: 12
  },
  section: {
    marginVertical: 12
  },
  label: {
    color: palette.muted,
    marginBottom: 8
  },
  row: {
    flexDirection: "row",
    gap: 10,
    flexWrap: "wrap"
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border
  },
  chipActive: {
    borderColor: palette.accent,
    backgroundColor: "rgba(93, 228, 199, 0.08)"
  },
  chipLabel: {
    color: palette.text,
    fontWeight: "600"
  },
  chipLabelActive: {
    color: palette.accent
  }
});
