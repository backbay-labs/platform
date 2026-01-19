import { StyleProp, ViewStyle } from "react-native";

export const palette = {
  background: "#0f1116",
  surface: "#161922",
  border: "#1e2230",
  accent: "#5de4c7",
  text: "#f4f6fb",
  muted: "#8c95aa",
  danger: "#ff7b7b"
};

export const cardShadow: StyleProp<ViewStyle> = {
  shadowColor: "#000",
  shadowOpacity: 0.2,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3
};
