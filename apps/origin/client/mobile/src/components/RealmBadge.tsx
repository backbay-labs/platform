import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { palette } from "../lib/theme";
import { RealmOption } from "../lib/types";

const realmOptions: RealmOption[] = [
  { id: "outora-library", label: "Outora Library" },
  { id: "astren-garden", label: "Astren Garden" },
  { id: "lunara-rooftop", label: "Lunara Rooftop" }
];

interface RealmBadgeProps {
  realmId?: string | null;
}

function getRealmLabel(realmId?: string | null): string {
  if (!realmId) return "Realm: Anywhere";
  return realmOptions.find((option) => option.id === realmId)?.label ?? realmId;
}

export default function RealmBadge({ realmId }: RealmBadgeProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>{getRealmLabel(realmId)}</Text>
    </View>
  );
}

export { realmOptions };

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(93, 228, 199, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(93, 228, 199, 0.4)",
    alignSelf: "flex-start"
  },
  text: {
    color: palette.accent,
    fontSize: 12,
    fontWeight: "600"
  }
});
