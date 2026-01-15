import React from "react";
import { StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";
import { palette } from "../lib/theme";

interface TextFieldProps extends TextInputProps {
  label?: string;
  helperText?: string;
}

export default function TextField({ label, helperText, ...props }: TextFieldProps) {
  return (
    <View style={styles.container}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={palette.muted}
        style={styles.input}
        {...props}
      />
      {helperText ? <Text style={styles.helper}>{helperText}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    marginBottom: 12
  },
  label: {
    color: palette.muted,
    marginBottom: 6,
    fontSize: 14
  },
  input: {
    width: "100%",
    backgroundColor: palette.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: palette.text,
    borderWidth: 1,
    borderColor: palette.border
  },
  helper: {
    marginTop: 6,
    color: palette.muted,
    fontSize: 12
  }
});
