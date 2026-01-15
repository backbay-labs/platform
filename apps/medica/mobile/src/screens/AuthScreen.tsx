import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import TextField from "../components/TextField";
import PrimaryButton from "../components/PrimaryButton";
import { palette } from "../lib/theme";
import { useAuthStore } from "../state/authStore";

export default function AuthScreen() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const setToken = useAuthStore((state) => state.setToken);

  const handleContinue = async () => {
    if (!email) return;
    setIsSubmitting(true);
    await setToken(`demo-token-${email.toLowerCase()}`);
    setIsSubmitting(false);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.logo}>Out of Scope Mobile</Text>
      <Text style={styles.subtitle}>Pocket run companion for the realms.</Text>
      <TextField
        label="Email"
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <PrimaryButton
        title={isSubmitting ? "Signing in..." : "Continue"}
        onPress={handleContinue}
        disabled={!email || isSubmitting}
      />
      <Text style={styles.helper}>Fake auth for now — we store a local token.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.background,
    paddingHorizontal: 20,
    justifyContent: "center"
  },
  logo: {
    color: palette.text,
    fontSize: 26,
    fontWeight: "700",
    marginBottom: 6
  },
  subtitle: {
    color: palette.muted,
    fontSize: 16,
    marginBottom: 24
  },
  helper: {
    color: palette.muted,
    marginTop: 16
  }
});
