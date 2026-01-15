import React from "react";
import { Pressable, StyleSheet, Animated, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../lib/theme";

interface CreateBeadFABProps {
  onPress: () => void;
  visible?: boolean;
}

export default function CreateBeadFAB({ onPress, visible = true }: CreateBeadFABProps) {
  const scale = React.useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: 0.9,
      useNativeDriver: true,
      friction: 5,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      friction: 5,
    }).start();
  };

  if (!visible) return null;

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.fabWrapper, { transform: [{ scale }] }]}>
        <Pressable
          style={styles.fab}
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
        >
          <View style={styles.iconContainer}>
            <Ionicons name="add" size={28} color={palette.background} />
          </View>
        </Pressable>
      </Animated.View>

      {/* Glow effect */}
      <View style={styles.glow} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 24,
    right: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  fabWrapper: {
    zIndex: 2,
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: palette.accent,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: palette.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  iconContainer: {
    alignItems: "center",
    justifyContent: "center",
  },
  glow: {
    position: "absolute",
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: palette.accent,
    opacity: 0.15,
    zIndex: 1,
  },
});
