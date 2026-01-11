import React, { useRef } from "react";
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  View,
  Dimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../lib/theme";
import { Bead } from "../lib/kernelTypes";
import BeadCard from "./BeadCard";

const SCREEN_WIDTH = Dimensions.get("window").width;
const SWIPE_THRESHOLD = 80;
const SWIPE_OUT_DURATION = 200;

interface SwipeableBeadCardProps {
  bead: Bead;
  onPress?: () => void;
  onPriorityPress?: () => void;
  onToolchainPress?: () => void;
  onArchive?: () => void;
  onBoost?: () => void;
}

export default function SwipeableBeadCard({
  bead,
  onPress,
  onPriorityPress,
  onToolchainPress,
  onArchive,
  onBoost,
}: SwipeableBeadCardProps) {
  const pan = useRef(new Animated.ValueXY()).current;
  const opacity = useRef(new Animated.Value(1)).current;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) => {
        // Only respond to horizontal swipes
        return Math.abs(gesture.dx) > 10 && Math.abs(gesture.dy) < 20;
      },
      onPanResponderMove: (_, gesture) => {
        pan.setValue({ x: gesture.dx, y: 0 });
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx < -SWIPE_THRESHOLD && onArchive) {
          // Swipe left - Archive
          Animated.parallel([
            Animated.timing(pan, {
              toValue: { x: -SCREEN_WIDTH, y: 0 },
              duration: SWIPE_OUT_DURATION,
              useNativeDriver: true,
            }),
            Animated.timing(opacity, {
              toValue: 0,
              duration: SWIPE_OUT_DURATION,
              useNativeDriver: true,
            }),
          ]).start(() => {
            onArchive();
          });
        } else if (gesture.dx > SWIPE_THRESHOLD && onBoost) {
          // Swipe right - Boost priority
          Animated.sequence([
            Animated.timing(pan, {
              toValue: { x: SWIPE_THRESHOLD + 20, y: 0 },
              duration: 100,
              useNativeDriver: true,
            }),
            Animated.spring(pan, {
              toValue: { x: 0, y: 0 },
              useNativeDriver: true,
              friction: 5,
            }),
          ]).start(() => {
            onBoost();
          });
        } else {
          // Snap back
          Animated.spring(pan, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
            friction: 5,
          }).start();
        }
      },
    })
  ).current;

  // Calculate background action visibility
  const leftActionOpacity = pan.x.interpolate({
    inputRange: [0, SWIPE_THRESHOLD],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });

  const rightActionOpacity = pan.x.interpolate({
    inputRange: [-SWIPE_THRESHOLD, 0],
    outputRange: [1, 0],
    extrapolate: "clamp",
  });

  const leftActionScale = pan.x.interpolate({
    inputRange: [0, SWIPE_THRESHOLD],
    outputRange: [0.5, 1],
    extrapolate: "clamp",
  });

  const rightActionScale = pan.x.interpolate({
    inputRange: [-SWIPE_THRESHOLD, 0],
    outputRange: [1, 0.5],
    extrapolate: "clamp",
  });

  return (
    <View style={styles.container}>
      {/* Background actions */}
      <View style={styles.actionsContainer}>
        {/* Left action - Boost */}
        <Animated.View
          style={[
            styles.action,
            styles.leftAction,
            {
              opacity: leftActionOpacity,
              transform: [{ scale: leftActionScale }],
            },
          ]}
        >
          <Ionicons name="arrow-up-circle" size={28} color="#fff" />
          <Text style={styles.actionText}>Boost</Text>
        </Animated.View>

        {/* Right action - Archive */}
        <Animated.View
          style={[
            styles.action,
            styles.rightAction,
            {
              opacity: rightActionOpacity,
              transform: [{ scale: rightActionScale }],
            },
          ]}
        >
          <Ionicons name="archive" size={28} color="#fff" />
          <Text style={styles.actionText}>Archive</Text>
        </Animated.View>
      </View>

      {/* Card */}
      <Animated.View
        style={[
          styles.cardWrapper,
          {
            opacity,
            transform: [{ translateX: pan.x }],
          },
        ]}
        {...panResponder.panHandlers}
      >
        <BeadCard
          bead={bead}
          onPress={onPress}
          onPriorityPress={onPriorityPress}
          onToolchainPress={onToolchainPress}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "relative",
  },
  actionsContainer: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  action: {
    alignItems: "center",
    gap: 4,
  },
  leftAction: {
    // Boost - green
  },
  rightAction: {
    // Archive - red
  },
  actionText: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  cardWrapper: {
    backgroundColor: palette.background,
  },
});
